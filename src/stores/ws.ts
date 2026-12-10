import { ref } from "vue";
import { defineStore } from "pinia";
import { WebSocketClient } from "@/utils/ws";
import { logger } from "@/utils/logger";
import { cmp } from "@/utils/calc";

/** 行情公共 ws（无需登录）；独立 demo 固定连 dev 环境行情（与原项目 @/api/http 的 ws.market 一致）。
 *  走 vite 本地代理 /ws-market/（见 vite.config.ts）：浏览器直连 dev ws 会被本机系统代理
 *  或服务端来源校验拦住导致 tickers 恒为空，node 侧直连可达，由 dev server 统一升级转发 */
const MARKET_WS_URL = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws-market/ws?n=$ws`;

/** 现货页行情总览频道，公共 ws，无需鉴权 */
export const MARKET_OVERVIEW_SUB = { sub: "market.overview1s" };

/** market.overview1s 单交易对行情 */
export interface MarketTicker {
  symbol: string;
  open: string;
  high: string;
  low: string;
  close: string;
  /** 基础币成交量 */
  amount: string;
  /** 计价币成交额 */
  vol: string;
}

interface MarketOverviewMessage {
  ch?: string;
  data?: unknown;
}

/** market.<symbol>.trade.detail 单条全量成交 */
export interface TradeDetail {
  /** 成交时间（毫秒时间戳） */
  ts: string;
  price: string;
  /** 基础币成交量 */
  amount: string;
  /** 成交方向，未知时为空串 */
  direction: "buy" | "sell" | "";
}

/** trade.detail 订阅消息：{"req":"market.<symbol>.trade.detail","symbol":"<symbol>","size":<size>} */
export function tradeDetailReq(symbol: string, size: number) {
  return { req: `market.${symbol}.trade.detail`, symbol, size };
}

/** trade.detail 增量订阅消息：{"sub":"market.<symbol>.trade.detail","symbol":"<symbol>"} */
export function tradeDetailSub(symbol: string) {
  return { sub: `market.${symbol}.trade.detail`, symbol };
}

/** trade.detail 增量取消订阅消息：{"unsub":"market.<symbol>.trade.detail","symbol":"<symbol>"} */
export function tradeDetailUnsub(symbol: string) {
  return { unsub: `market.${symbol}.trade.detail`, symbol };
}

/** depth.step<N> 增量订阅消息：{"sub":"market.<symbol>.depth.step<N>","symbol":"<symbol>"} */
export function depthSub(symbol: string, step = 0) {
  return { sub: `market.${symbol}.depth.step${step}`, symbol };
}

/** depth.step<N> 增量取消订阅消息：{"unsub":"market.<symbol>.depth.step<N>","symbol":"<symbol>"} */
export function depthUnsub(symbol: string, step = 0) {
  return { unsub: `market.${symbol}.depth.step${step}`, symbol };
}

/** kline 全量请求消息：{"req":"market.<symbol>.kline.<period>","id":...,"symbol","period","from","to"} */
export function klineReq(symbol: string, period: string, from: number, to: number) {
  return { req: `market.${symbol}.kline.${period}`, id: `${Date.now()}.5.0`, symbol, period, from, to };
}

/** kline 增量订阅消息：{"sub":"market.<symbol>.kline.<period>","symbol":"<symbol>","period":"<period>"} */
export function klineSub(symbol: string, period: string) {
  return { sub: `market.${symbol}.kline.${period}`, symbol, period };
}

/** kline 增量取消订阅消息：{"unsub":"market.<symbol>.kline.<period>","symbol":"<symbol>","period":"<period>"} */
export function klineUnsub(symbol: string, period: string) {
  return { unsub: `market.${symbol}.kline.${period}`, symbol, period };
}

/** 单根 K 线 */
export interface KlineBar {
  /** 开盘时间（秒级时间戳） */
  id: string;
  open: string;
  high: string;
  low: string;
  close: string;
  /** 基础币成交量 */
  amount: string;
  /** 计价币成交额 */
  vol: string;
}

/** 订单簿单档：价格 + 基础币数量 */
export interface DepthLevel {
  price: string;
  amount: string;
}

/** 订单簿快照：卖盘价格升序，买盘价格降序 */
export interface MarketDepth {
  asks: DepthLevel[];
  bids: DepthLevel[];
}

/** 成交记录最大保留条数，超出后从末尾移除 */
export const TRADES_MAX_SIZE = 30;

function textOf(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "string" && value.trim()) return value.trim();
  return "";
}

function parseOverview(data: unknown): MarketTicker[] | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as MarketOverviewMessage;
  if (message.ch !== MARKET_OVERVIEW_SUB.sub || !Array.isArray(message.data)) return null;
  const ticks: MarketTicker[] = [];
  for (const item of message.data) {
    if (typeof item !== "object" || item === null) continue;
    const row = item as Record<string, unknown>;
    const symbol = textOf(row.symbol).toLowerCase();
    const close = textOf(row.close);
    if (!symbol || !close) continue;
    ticks.push({
      symbol,
      open: textOf(row.open),
      high: textOf(row.high),
      low: textOf(row.low),
      close,
      amount: textOf(row.amount),
      vol: textOf(row.vol),
    });
  }
  return ticks;
}

/** 解析单条成交记录，价格缺失时返回 null */
function parseTradeRow(item: unknown): TradeDetail | null {
  if (typeof item !== "object" || item === null) return null;
  const row = item as Record<string, unknown>;
  const price = textOf(row.price);
  if (!price) return null;
  const direction = textOf(row.direction).toLowerCase();
  return {
    ts: textOf(row.ts),
    price,
    amount: textOf(row.amount),
    direction: direction === "buy" ? "buy" : direction === "sell" ? "sell" : "",
  };
}

/**
 * 解析 market.<symbol>.trade.detail 全量成交消息，返回 [交易对, 成交列表]
 *
 * @description req 请求的应答频道字段为 rep（如 {"rep":"market.btcusdt.trade.detail"}）
 *
 * @param data ws 消息
 */
function parseTradeDetail(data: unknown): [string, TradeDetail[]] | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { ch?: unknown; rep?: unknown; data?: unknown };
  const channel =
    typeof message.ch === "string"
      ? message.ch
      : typeof message.rep === "string"
        ? message.rep
        : "";
  if (!channel.startsWith("market.") || !channel.endsWith(".trade.detail") || !Array.isArray(message.data)) {
    return null;
  }
  const symbol = channel.slice("market.".length, -".trade.detail".length);
  if (!symbol) return null;
  const rows: TradeDetail[] = [];
  for (const item of message.data) {
    const row = parseTradeRow(item);
    if (row) rows.push(row);
  }
  return [symbol, rows];
}

/**
 * 解析 market.<symbol>.trade.detail 增量成交推送，返回 [交易对, 成交列表]
 *
 * @description sub 订阅的推送频道字段为 ch，成交列表在 tick.data 中（每次一条）
 *
 * @param data ws 消息
 */
function parseTradeDetailIncrement(data: unknown): [string, TradeDetail[]] | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { ch?: unknown; tick?: unknown };
  if (typeof message.ch !== "string" || typeof message.tick !== "object" || message.tick === null) {
    return null;
  }
  const { ch } = message;
  if (!ch.startsWith("market.") || !ch.endsWith(".trade.detail")) return null;
  const symbol = ch.slice("market.".length, -".trade.detail".length);
  const rows = (message.tick as { data?: unknown }).data;
  if (!symbol || !Array.isArray(rows)) return null;
  const list: TradeDetail[] = [];
  for (const item of rows) {
    const row = parseTradeRow(item);
    if (row) list.push(row);
  }
  return list.length ? [symbol, list] : null;
}

/**
 * 解析 market.<symbol>.depth.step0 订单簿推送，返回 [交易对, 订单簿快照]
 *
 * @description 推送频道字段为 ch，档位在 tick.asks / tick.bids 中（[price, amount] 数组）；
 * 卖盘按价格升序、买盘按价格降序整理
 *
 * @param data ws 消息
 */
function parseDepthIncrement(data: unknown): [string, MarketDepth] | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { ch?: unknown; tick?: unknown };
  if (typeof message.ch !== "string" || typeof message.tick !== "object" || message.tick === null) {
    return null;
  }
  const { ch } = message;
  if (!ch.startsWith("market.") || !ch.includes(".depth.step")) return null;
  const symbol = ch.slice("market.".length, ch.indexOf(".depth.step"));
  if (!symbol) return null;

  const toLevel = (item: unknown): DepthLevel | null => {
    if (!Array.isArray(item) || item.length < 2) return null;
    const price = textOf(item[0]);
    if (!price) return null;
    return { price, amount: textOf(item[1]) };
  };
  const toSortedLevels = (rows: unknown[], ascending: boolean) => {
    const levels = rows.map(toLevel).filter((v): v is DepthLevel => v !== null);
    levels.sort((a, b) =>
      ascending ? cmp(a.price, b.price) : cmp(b.price, a.price),
    );
    return levels;
  };
  const tick = message.tick as { bids?: unknown; asks?: unknown };
  const asks = Array.isArray(tick.asks) ? toSortedLevels(tick.asks, true) : [];
  const bids = Array.isArray(tick.bids) ? toSortedLevels(tick.bids, false) : [];
  if (!asks.length && !bids.length) return null;
  return [symbol, { asks, bids }];
}

/** 转有限数值字符串，非法/非有限数值返回空串（防止 NaN/Infinity 流入排序与图表） */
function numTextOf(value: unknown) {
  const text = textOf(value);
  return text && Number.isFinite(Number(text)) ? text : "";
}

/** 解析单根 K 线，开盘时间或开/收价缺失、非法时返回 null */
function parseKlineRow(item: unknown): KlineBar | null {
  if (typeof item !== "object" || item === null) return null;
  const row = item as Record<string, unknown>;
  const id = numTextOf(row.id);
  const open = numTextOf(row.open);
  const close = numTextOf(row.close);
  if (!id || Number(id) <= 0 || !open || !close) return null;
  return {
    id,
    open,
    high: numTextOf(row.high) || close,
    low: numTextOf(row.low) || open,
    close,
    amount: numTextOf(row.amount),
    vol: numTextOf(row.vol),
  };
}

/**
 * kline 频道键（"<symbol>.<period>"）：market.<symbol>.kline.<period> → ethhkd.15min
 *
 * @param channel ws 消息频道字段（ch 或 rep）
 */
function klineChannelKey(channel: string): string {
  return channel.slice("market.".length).replace(".kline.", ".");
}

/**
 * 解析 kline 全量请求应答，返回 [频道键, 按开盘时间升序的 K 线列表]
 *
 * @description req 请求的应答频道字段为 rep（如 {"rep":"market.ethhkd.kline.15min"}）
 *
 * @param data ws 消息
 */
function parseKlineReq(data: unknown): [string, KlineBar[]] | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { rep?: unknown; data?: unknown };
  if (typeof message.rep !== "string" || !message.rep.includes(".kline.")) return null;
  if (!message.rep.startsWith("market.") || !Array.isArray(message.data)) return null;
  const bars = message.data
    .map(parseKlineRow)
    .filter((v): v is KlineBar => v !== null)
    .sort((a, b) => Number(a.id) - Number(b.id));
  return [klineChannelKey(message.rep), bars];
}

/**
 * 解析 kline 增量推送，返回 [频道键, 单根 K 线]
 *
 * @description sub 订阅的推送频道字段为 ch，K 线在 tick 中（当根未收盘时持续更新）
 *
 * @param data ws 消息
 */
function parseKlineIncrement(data: unknown): [string, KlineBar] | null {
  if (typeof data !== "object" || data === null) return null;
  const message = data as { ch?: unknown; tick?: unknown };
  if (
    typeof message.ch !== "string" ||
    !message.ch.startsWith("market.") ||
    !message.ch.includes(".kline.") ||
    typeof message.tick !== "object" ||
    message.tick === null
  ) {
    return null;
  }
  const bar = parseKlineRow(message.tick);
  return bar ? [klineChannelKey(message.ch), bar] : null;
}

/**
 * 行情 WebSocket store
 *
 * @description
 *  1. 负责行情公共 ws 的建立、订阅与销毁，不发送鉴权消息
 *  2. market.overview1s 按交易对存放在 tickers，多个组件可共享
 *  3. market.<symbol>.trade.detail 全量成交按交易对存放在 trades，整组替换；
 *     sub 订阅的增量推送插入首条，最大保留 TRADES_MAX_SIZE 条
 *  4. market.<symbol>.depth.step0 订单簿按交易对存放在 depths，整组替换
 *  5. market.<symbol>.kline.<period> K 线按 "<symbol>.<period>" 存放在 klines，
 *     req 应答按开盘时间与缓存去重合并（支持历史加载向前拼接），sub 增量推送更新末根或追加新根
 */
export const useMarketStore = defineStore("market", () => {
  /** 交易对小写键对应的最新行情 */
  const tickers = ref(new Map<string, MarketTicker>());

  /** 交易对小写键对应的全量成交记录 */
  const trades = ref(new Map<string, TradeDetail[]>());

  /** 交易对小写键对应的最新订单簿快照 */
  const depths = ref(new Map<string, MarketDepth>());

  /** "<symbol>.<period>" 键对应的 K 线列表（全量 + 增量合并），按开盘时间升序 */
  const klines = ref(new Map<string, KlineBar[]>());

  /** "<symbol>.<period>" 键最近一次 req 应答落地的时间戳，供组件区分历史应答与增量推送 */
  const klineReqReplies = ref(new Map<string, number>());

  /** 已接收过全量成交后首次增量的交易对，用于首次增量与全量末尾重复数据的去重判断 */
  const tradeIncrementSeen = new Set<string>();

  /** 当前是否已连接 */
  const connected = ref(false);

  /** WebSocket 实例，无需响应式，普通变量保存 */
  let client: WebSocketClient | null = null;

  /**
   * 创建行情 ws 客户端并注册事件监听
   */
  const createClient = () => {
    const instance = new WebSocketClient({ url: MARKET_WS_URL });

    instance.on("open", () => {
      connected.value = true;
    });

    instance.on("message", (data) => {
      const ticks = parseOverview(data);
      if (ticks) {
        const next = new Map(tickers.value);
        for (const tick of ticks) next.set(tick.symbol, tick);
        tickers.value = next;

        return;
      }

      const detail = parseTradeDetail(data);
      if (detail) {
        const next = new Map(trades.value);
        next.set(detail[0], detail[1]);
        trades.value = next;
        // 全量重新返回后，后端会再推一次与全量重复的增量，重新启用首次去重
        tradeIncrementSeen.delete(detail[0]);

        return;
      }

      // 订单簿推送：整组替换为最新快照
      const depth = parseDepthIncrement(data);
      if (depth) {
        const next = new Map(depths.value);
        next.set(depth[0], depth[1]);
        depths.value = next;

        return;
      }

      // 增量推送：全量数据已返回时才插入首条，超出上限从末尾移除；
      // 全量后的首次增量与全量首条数据重复，跳过插入，仅此一次
      const increment = parseTradeDetailIncrement(data);
      if (increment) {
        const [symbol, rows] = increment;
        const current = trades.value.get(symbol);
        if (current) {
          let merged = rows;
          if (!tradeIncrementSeen.has(symbol)) {
            tradeIncrementSeen.add(symbol);
            const head = current[0];
            if (head) {
              merged = rows.filter(
                (row) =>
                  row.ts !== head.ts ||
                  row.price !== head.price ||
                  row.amount !== head.amount ||
                  row.direction !== head.direction,
              );
            }
          }
          const next = new Map(trades.value);
          next.set(symbol, [...merged, ...current].slice(0, TRADES_MAX_SIZE));
          trades.value = next;
        }
      }

      // K 线 req 应答：按开盘时间与现缓存去重合并（首次为空缓存即整组写入，历史请求向前拼接），
      // 并记录落地时间戳（空应答也记录，供组件识别应答已到）
      const klineFull = parseKlineReq(data);
      if (klineFull) {
        const [key, incoming] = klineFull;
        const merged = new Map(
          (klines.value.get(key) ?? []).map((bar) => [bar.id, bar]),
        );
        for (const bar of incoming) merged.set(bar.id, bar);
        const next = new Map(klines.value);
        next.set(key, [...merged.values()].sort((a, b) => Number(a.id) - Number(b.id)));
        klines.value = next;

        const nextReplies = new Map(klineReqReplies.value);
        nextReplies.set(key, Date.now());
        klineReqReplies.value = nextReplies;

        return;
      }

      // K 线增量推送：末根同开盘时间替换，更新的新根追加；
      // id 小于末根的乱序/重推旧根直接忽略，维持按开盘时间升序
      const klineInc = parseKlineIncrement(data);
      if (klineInc) {
        const [key, bar] = klineInc;
        const current = klines.value.get(key);
        if (current) {
          const last = current[current.length - 1];
          let merged: KlineBar[] | null = null;
          if (!last || Number(last.id) < Number(bar.id)) merged = [...current, bar];
          else if (last.id === bar.id) merged = [...current.slice(0, -1), bar];
          if (merged) {
            const next = new Map(klines.value);
            next.set(key, merged);
            klines.value = next;
          }
        }
      }
    });

    instance.on("reconnect", () => {
      logger.log("ws 重连成功，订阅已自动恢复");
    });

    instance.on("close", (event) => {
      connected.value = false;

      const { code, reason } = event as CloseEvent;
      logger.warn("ws 连接关闭:", code, reason);
    });

    instance.on("error", (event) => {
      logger.error("ws 连接异常:", event);
    });

    return instance;
  };

  /**
   * 获取客户端实例，不存在时先创建
   */
  const ensureClient = () => {
    if (!client) {
      client = createClient();
    }

    return client;
  };

  /**
   * 建立行情 ws 连接，具体订阅内容由调用方通过 subscribe 发送
   */
  const connect = () => {
    ensureClient().open();
  };

   /**
    * 发送订阅消息，断线重连成功后自动重新订阅
    */
  const subscribe = (data: unknown) => {
    ensureClient().subscribe(data);
  };

  /**
    * 取消订阅：从缓存中移除并向服务端发送取消订阅消息
    */
  const unsub = (data: unknown) => {
    ensureClient().unsub(data);
  };

  /**
    * 仅从订阅缓存移除消息，不向服务端发送内容（清理一次性 req 请求的缓存）
    */
  const forget = (data: unknown) => {
    client?.forget(data);
  };

  /**
   * 断开连接，订阅缓存同时清空
   */
  const disconnect = () => {
    client?.close();
  };

  return {
    tickers,
    trades,
    depths,
    klines,
    klineReqReplies,
    connected,
    connect,
    subscribe,
    unsub,
    forget,
    disconnect,
  };
});
