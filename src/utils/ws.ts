/**
 * WebSocket 长连接封装
 *
 * @description
 *  1. 断线自动重连（指数退避），收到服务端 ping 心跳时自动回复 pong
 *  2. 连接未就绪时发送的消息进入缓冲队列，连接就绪后自动发出
 *  3. 通过 subscribe 订阅的频道在断线重连成功后自动重新订阅
 *  4. 主动调用 close 后不再自动重连
 *  5. 收到的 gzip 压缩数据自动解压，JSON 字符串自动解析为对象
 */

/** 连接状态 */
export type WsStatus = "idle" | "connecting" | "open" | "closed";

/** 支持监听的事件名 */
export type WsEventName = "open" | "message" | "close" | "error" | "reconnect";

/** 重连配置 */
export interface WsReconnectOptions {
  /** 是否开启自动重连，默认 true */
  enabled?: boolean;
  /** 最大重试次数，超过后停止重连，默认 Infinity */
  maxRetries?: number;
  /** 首次重连延迟（毫秒），默认 1000，之后按指数退避递增 */
  delay?: number;
  /** 重连延迟上限（毫秒），默认 30000 */
  maxDelay?: number;
}

/** 连接配置 */
export interface WsOptions {
  /** 连接地址 */
  url: string;
  /** 子协议 */
  protocols?: string | string[];
  /** 是否响应服务端 ping 心跳，默认 true */
  heartbeat?: boolean;
  /** 重连配置，传 false 关闭重连 */
  reconnect?: boolean | WsReconnectOptions;
  /** 是否缓存连接就绪前发送的消息，默认 true */
  buffer?: boolean;
  /** 收到的二进制数据是否为 gzip 压缩内容，默认 true，解压失败时按原文处理 */
  gzip?: boolean;
}

/** 事件回调函数 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type WsListener<D = any> = (data: D) => void;

/** 可发送的消息类型 */
type WsSendData = string | ArrayBuffer | Blob;

/** 默认重连配置 */
const DEFAULT_RECONNECT: Required<WsReconnectOptions> = {
  enabled: true,
  maxRetries: Infinity,
  delay: 1000,
  maxDelay: 30000,
};

/**
 * 尝试将字符串解析为 JSON，解析结果为对象或数组时返回解析结果，否则原样返回
 *
 * @param raw 原始数据
 */
const parseData = (raw: unknown): unknown => {
  if (typeof raw !== "string") {
    return raw;
  }

  try {
    const data: unknown = JSON.parse(raw);

    return typeof data === "object" && data !== null ? data : raw;
  } catch {
    return raw;
  }
};

/**
 * 解压 gzip 二进制数据并解码为 UTF-8 文本，解压失败时返回 null
 *
 * @param buffer gzip 压缩的二进制数据
 */
const decompressGzip = async (buffer: ArrayBuffer): Promise<string | null> => {
  try {
    const stream = new Blob([buffer])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));

    return await new Response(stream).text();
  } catch {
    // 数据不是合法的 gzip 内容
    return null;
  }
};

/**
 * WebSocket 客户端
 *
 * @example
 * ```ts
 * import { ws } from '../api/http';
 *
 * const client = new WebSocketClient({ url: ws.market });
 *
 * client.on('message', data => console.log(data));
 * client.open();
 * client.send({ sub: 'market.overview1s' });
 * client.close();
 * ```
 */
export class WebSocketClient {
  private readonly url: string;

  private readonly protocols?: string | string[];

  private readonly heartbeat: boolean;

  private readonly reconnect: Required<WsReconnectOptions> | null;

  private readonly buffered: boolean;

  private readonly gzip: boolean;

  private ws: WebSocket | null = null;

  private _status: WsStatus = "idle";

  private _retries = 0;

  private manualClosed = false;

  private sendQueue: WsSendData[] = [];

  /** 已订阅消息缓存，重连成功后自动重新订阅 */
  private subQueue: string[] = [];

  private listeners = new Map<WsEventName, Set<WsListener>>();

  private reconnectTimer = 0;

  /** 消息串行处理队列，保证异步解压后消息仍按接收顺序派发 */
  private pending: Promise<void> = Promise.resolve();

  /**
   * @param options 连接配置
   */
  constructor(options: WsOptions) {
    this.url = options.url;
    this.protocols = options.protocols;
    this.buffered = options.buffer ?? true;
    this.gzip = options.gzip ?? true;
    this.heartbeat = options.heartbeat ?? true;
    this.reconnect =
      options.reconnect === false
        ? null
        : {
            ...DEFAULT_RECONNECT,
            ...(options.reconnect && typeof options.reconnect === "object"
              ? options.reconnect
              : {}),
          };
  }

  /** 当前连接状态 */
  get status(): WsStatus {
    return this._status;
  }

  /** 当前是否已连接 */
  get isOpen(): boolean {
    return this._status === "open";
  }

  /** 当前已重连次数 */
  get retries(): number {
    return this._retries;
  }

  /**
   * 建立连接，连接中或已连接时忽略重复调用
   */
  open(): void {
    if (this.ws && (this._status === "connecting" || this._status === "open")) {
      return;
    }

    this.clearTimers();
    this.manualClosed = false;
    this._status = "connecting";

    const ws = this.protocols
      ? new WebSocket(this.url, this.protocols)
      : new WebSocket(this.url);

    this.ws = ws;
    ws.binaryType = "arraybuffer";
    ws.onopen = (event) => this.handleOpen(event);
    ws.onmessage = (event) => this.handleMessage(event);
    ws.onclose = (event) => this.handleClose(event);
    ws.onerror = (event) => this.emit("error", event);
  }

  /**
   * 发送消息，非 string / ArrayBuffer / Blob 的数据会自动 JSON 序列化
   *
   * @param data 消息内容
   * @returns 是否已直接发送，false 表示未连接（开启缓冲时已入队）
   */
  send(data: unknown): boolean {
    const message: WsSendData =
      typeof data === "string" ||
      data instanceof ArrayBuffer ||
      data instanceof Blob
        ? data
        : JSON.stringify(data);

    if (this.isOpen && this.ws) {
      this.ws.send(message);

      return true;
    }

    if (this.buffered) {
      this.sendQueue.push(message);
    }

    return false;
  }

  /**
   * 发送订阅消息并缓存，断线重连成功后自动重新订阅
   *
   * @param data 订阅消息内容，非 string 会自动 JSON 序列化
   * @returns 是否已直接发送，false 表示未连接（连接就绪或重连后自动发出）
   */
  subscribe(data: unknown): boolean {
    const message = typeof data === "string" ? data : JSON.stringify(data);

    if (!this.subQueue.includes(message)) {
      this.subQueue.push(message);
    }

    if (this.isOpen && this.ws) {
      this.ws.send(message);

      return true;
    }

    return false;
  }

  /**
   * 取消订阅：从缓存中移除并向服务端发送取消订阅消息
   *
   * @description 传入取消订阅消息（unsub 字段），内部还原为订阅消息（sub 字段）
   *               用于从缓存中匹配移除，同时向服务端发送取消订阅消息
   * @param data 取消订阅消息内容，非 string 会自动 JSON 序列化
   * @returns 是否已直接发送，false 表示未连接
   */
  unsub(data: unknown): boolean {
    const message = typeof data === "string" ? data : JSON.stringify(data);

    const parsed = parseData(message);
    let subMessage = message;

    if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      if ("unsub" in obj) {
        // 还原为订阅消息时 sub 键置于首位：与 sub 订阅消息（{sub, ...rest}）序列化键序一致，
        // 否则字符串匹配不上，缓存无法移除，断线重连后会重发已取消的订阅
        const copy: Record<string, unknown> = { sub: obj.unsub };
        for (const [key, value] of Object.entries(obj)) {
          if (key !== "unsub") copy[key] = value;
        }
        subMessage = JSON.stringify(copy);
      }
    }

    this.subQueue = this.subQueue.filter((item) => item !== subMessage);

    if (this.isOpen && this.ws) {
      this.ws.send(message);

      return true;
    }

    return false;
  }

  /**
   * 仅从订阅缓存中移除消息，不向服务端发送任何内容
   *
   * @description 用于清理残留在缓存中的一次性请求（req）：这类消息不需要取消订阅，
   *   但若不清理，断线重连后会被 resubscribe 重发
   * @param data 需从缓存移除的消息内容，非 string 会自动 JSON 序列化
   */
  forget(data: unknown): void {
    const message = typeof data === "string" ? data : JSON.stringify(data);

    this.subQueue = this.subQueue.filter((item) => item !== message);
  }

  /**
   * 主动关闭连接，关闭后不再自动重连
   *
   * @param code 关闭码，默认 1000
   * @param reason 关闭原因
   */
  close(code = 1000, reason?: string): void {
    this.manualClosed = true;
    this.clearTimers();
    this.sendQueue = [];
    this.subQueue = [];

    if (this.ws) {
      const ws = this.ws;

      this.ws = null;
      this.detachEvents(ws);
      ws.close(code, reason);
    }

    this._status = "closed";
  }

  /**
   * 注册事件监听
   *
   * @param name 事件名
   * @param listener 回调函数
   * @returns 取消监听的函数
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on<D = any>(name: WsEventName, listener: WsListener<D>): () => void {
    const set = this.listeners.get(name) || new Set();

    this.listeners.set(name, set);
    set.add(listener as WsListener);

    return () => this.off(name, listener);
  }

  /**
   * 移除事件监听
   *
   * @param name 事件名
   * @param listener 回调函数
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  off<D = any>(name: WsEventName, listener: WsListener<D>): void {
    this.listeners.get(name)?.delete(listener as WsListener);
  }

  /**
   * 连接成功回调，重连成功时先派发 reconnect 事件
   */
  private handleOpen(event: Event): void {
    const isReconnect = this._retries > 0;

    this._status = "open";
    this._retries = 0;

    if (isReconnect) {
      this.emit("reconnect", event);
    }

    this.emit("open", event);
    this.flushQueue();
    this.resubscribe();
  }

  /**
   * 收到消息回调，gzip 压缩数据先解压，JSON 字符串再解析为对象
   */
  private handleMessage(event: MessageEvent): void {
    // 串行处理，保证异步解压后消息按接收顺序派发；单条消息处理失败不影响后续消息
    this.pending = this.pending
      .then(async () => {
        const data = await this.resolveData(event.data);

        this.emit("message", data);
        this.replyHeartbeat(data);
      })
      .catch((error) => {
        console.error("[ws] 消息处理失败:", error);
      });
  }

  /**
   * 解析消息数据：gzip 压缩内容先解压为文本，JSON 字符串再解析为对象
   */
  private async resolveData(raw: unknown): Promise<unknown> {
    let data = raw;

    if (this.gzip && raw instanceof ArrayBuffer) {
      const text = await decompressGzip(raw);

      if (text !== null) {
        data = text;
      }
    }

    return parseData(data);
  }

  /**
   * 服务端 ping 心跳到达时回复 pong：
   * 行情 ws（{"ping": <time>}）回复 {"pong": <当前毫秒时间戳>}；
   * ws/v2（{"action":"ping","data":{"ts"}}）回复同一 ts 的 {"action":"pong","data":{"ts"}}
   */
  private replyHeartbeat(data: unknown): void {
    if (!this.heartbeat || typeof data !== "object" || data === null) {
      return;
    }

    if ("ping" in data) {
      this.send({ pong: Date.now() });

      return;
    }

    const { action, data: payload } = data as {
      action?: unknown;
      data?: { ts?: number } | null;
    };

    if (action === "ping") {
      this.send({ action: "pong", data: { ts: payload?.ts } });
    }
  }

  /**
   * 连接关闭回调，非主动关闭时进入重连流程
   */
  private handleClose(event: CloseEvent): void {
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = 0;
    this.ws = null;
    this._status = "closed";

    this.emit("close", event);

    if (!this.manualClosed) {
      this.scheduleReconnect();
    }
  }

  /**
   * 按指数退避调度下一次重连
   */
  private scheduleReconnect(): void {
    const config = this.reconnect;

    if (!config || !config.enabled || this._retries >= config.maxRetries) {
      return;
    }

    const delay = Math.min(config.delay * 2 ** this._retries, config.maxDelay);

    this._retries += 1;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = 0;
      this.open();
    }, delay);
  }

  /**
   * 发送缓冲队列中的消息
   */
  private flushQueue(): void {
    if (!this.ws) {
      return;
    }

    const queue = this.sendQueue;

    this.sendQueue = [];
    queue.forEach((message) => this.ws!.send(message));
  }

  /**
   * 连接就绪后重新发送全部订阅消息（含重连场景）
   */
  private resubscribe(): void {
    if (!this.ws) {
      return;
    }

    this.subQueue.forEach((message) => this.ws!.send(message));
  }

  /**
   * 派发事件
   */
  private emit(name: WsEventName, data?: unknown): void {
    this.listeners.get(name)?.forEach((listener) => listener(data));
  }

  /**
   * 清空所有定时器
   */
  private clearTimers(): void {
    window.clearTimeout(this.reconnectTimer);
    this.reconnectTimer = 0;
  }

  /**
   * 解绑原生事件，用于静默丢弃连接
   */
  private detachEvents(ws: WebSocket): void {
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
  }
}
