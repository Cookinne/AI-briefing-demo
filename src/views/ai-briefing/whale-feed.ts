// 鲸鱼动向数据层：双源合并，供轮播条滚动播报。
// 源 A：Binance 合约全市场强平流（wss 实时推送，浏览器直连，走系统代理）；
// 源 B：Whale Alert 官方 Telegram 频道镜像（t.me/s/whale_alert_io，经 vite 代理轮询，
//       内容即 Whale Alert 官方告警原文，含链上主体归因）。
// 两条源统一只保留金额 >= $1,000,000 的大额事件；无数据不出假数据。

export interface WhaleEvent {
  /** 稳定去重 id */
  id: string;
  /** 事件类型 */
  kind: "liquidation" | "transfer" | "mint" | "burn";
  /** 事件时间（毫秒时间戳） */
  ts: number;
  /** USD 价值 */
  usd: number;
  /** 币种符号（大写，如 BTC / USDC） */
  symbol: string;
  /** 强平方向：long = 多单爆仓，short = 空单爆仓 */
  side?: "long" | "short";
  /** 主体路径描述（from → to / 爆仓方向 / 铸造销毁主体） */
  path: string;
  /** 下钻详情：告警原文（TG 镜像事件） */
  raw?: string;
  /** 下钻详情：来源链接（TG 消息页，可跳转核验原文） */
  url?: string;
  /** 下钻详情：强平成交均价 */
  price?: string;
  /** 下钻详情：强平成交数量（币本位字符串） */
  qty?: string;
}

/** 上屏门槛：仅播报大额事件，避免刷屏 */
const MIN_USD = 1_000_000;

// ---- 源 A：Binance 全市场强平流 ----

interface LiquidationOrder {
  /** 交易对，如 BTCUSDT */
  s: string;
  /** 方向：SELL = 强平多单，BUY = 强平空单 */
  S: string;
  /** 成交均价 */
  ap?: string;
  /** 委托价（未成交部分用） */
  p?: string;
  /** 已成交数量 */
  z?: string;
  /** 委托数量 */
  q?: string;
  /** 成交时间（毫秒） */
  T?: number;
}

interface LiquidationMessage {
  o?: LiquidationOrder;
  /** arr 聚合流可能一次推多笔 */
  forceOrders?: { o: LiquidationOrder }[];
}

/** 连接 Binance 强平流，返回停止函数；断线自动重连（指数退避，上限 15s） */
export function connectLiquidations(
  onEvent: (event: WhaleEvent) => void,
): () => void {
  let socket: WebSocket | null = null;
  let closed = false;
  let retryTimer = 0;
  let attempt = 0;

  const open = () => {
    if (closed) return;
    socket = new WebSocket("wss://fstream.binance.com/ws/!forceOrder@arr");
    socket.onopen = () => {
      attempt = 0;
    };
    socket.onmessage = (message: MessageEvent<string>) => {
      try {
        handleLiquidationMessage(message.data, onEvent);
      } catch {
        // 单条消息解析失败不影响连接
      }
    };
    socket.onclose = () => {
      socket = null;
      if (closed) return;
      attempt += 1;
      retryTimer = window.setTimeout(open, Math.min(1000 * 2 ** attempt, 15000));
    };
    socket.onerror = () => {
      socket?.close();
    };
  };
  open();

  return () => {
    closed = true;
    window.clearTimeout(retryTimer);
    socket?.close();
    socket = null;
  };
}

function handleLiquidationMessage(
  raw: string,
  onEvent: (event: WhaleEvent) => void,
) {
  const data = JSON.parse(raw) as LiquidationMessage;
  const orders = data.o
    ? [data.o]
    : (data.forceOrders ?? []).map((item) => item.o);
  for (const order of orders) {
    const price = Number(order.ap || order.p);
    const qty = Number(order.z || order.q);
    const usd = price * qty;
    if (!Number.isFinite(usd) || usd < MIN_USD) continue;
    // 空单爆仓（BUY）= 价格被推高，偏利多；多单爆仓（SELL）偏利空
    const side: "long" | "short" = order.S === "BUY" ? "short" : "long";
    onEvent({
      id: `liq-${order.T ?? Date.now()}-${order.s}-${qty}`,
      kind: "liquidation",
      ts: order.T ?? Date.now(),
      usd,
      symbol: order.s.replace(/USDT$/, ""),
      side,
      path: side === "short" ? "空头爆仓" : "多头爆仓",
      price: String(price),
      qty: String(qty),
    });
  }
}

// ---- 源 B：Whale Alert 官方 Telegram 频道镜像 ----

/** vite 代理转发路由（见 vite.config.ts /api/whale-tg/） */
const TG_URL = "/api/whale-tg/whale_alert_io";
const TG_POLL_MS = 20_000;

interface TgMessage {
  post: string;
  text: string;
  ts: number;
}

/** 轮询 TG 频道镜像页，解析新增告警；失败静默降级，不干扰页面其他模块 */
export function startWhaleTransfers(
  onEvent: (event: WhaleEvent) => void,
): () => void {
  const seen = new Set<string>();
  let timer = 0;
  let stopped = false;

  const poll = async () => {
    if (stopped) return;
    try {
      const response = await fetch(TG_URL);
      if (response.ok) {
        const html = await response.text();
        const messages = parseTgPage(html, seen);
        // 页面消息按时间正序排列，倒序后最新在上逐条上报
        for (const message of messages.reverse()) {
          const event = parseTgText(message);
          if (event && event.usd >= MIN_USD) onEvent(event);
        }
      }
    } catch {
      // 镜像不可达（如 vite 代理未配置本地代理）时静默跳过本轮
    }
    if (!stopped) timer = window.setTimeout(poll, TG_POLL_MS);
  };
  void poll();

  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}

function parseTgPage(html: string, seen: Set<string>): TgMessage[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const result: TgMessage[] = [];
  for (const node of doc.querySelectorAll<HTMLElement>(".tgme_widget_message")) {
    const post = node.getAttribute("data-post") ?? "";
    const body = node.querySelector<HTMLElement>(".tgme_widget_message_text");
    const time = node.querySelector<HTMLTimeElement>("time[datetime]");
    if (!post || seen.has(post) || !body || !time) continue;
    seen.add(post);
    result.push({
      post,
      text: body.textContent ?? "",
      ts: new Date(time.dateTime).getTime(),
    });
  }
  return result;
}

const OWNER_ZH: Record<string, string> = {
  "unknown wallet": "未知钱包",
};

function translateOwner(owner: string): string {
  return OWNER_ZH[owner.toLowerCase().trim()] ?? owner;
}

/** 解析 Whale Alert 告警原文，如「20,006,425 USDC (20,008,425 USD) transferred from Binance to unknown wallet…」 */
function parseTgText(message: TgMessage): WhaleEvent | null {
  const cleaned = message.text
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    // 正文折叠按钮「Details」会混入 textContent 尾部，剥离
    .replace(/\s*Details\s*$/, "")
    .trim();
  const usdMatch = cleaned.match(/\(([\d,.]+)\s*USD\)/i);
  if (!usdMatch?.[1]) return null;
  const usd = Number(usdMatch[1].replaceAll(",", ""));
  if (!Number.isFinite(usd)) return null;
  // 币种符号兼容 BTC 与 $BTC 两种写法
  const qtyMatch = cleaned.match(/([\d,.]+)\s+\$?([A-Z][A-Z0-9]{1,11})/);
  const symbol = qtyMatch?.[2] ?? "";

  const lower = cleaned.toLowerCase();
  let kind: WhaleEvent["kind"] = "transfer";
  if (/minted|\bmint\b/.test(lower)) kind = "mint";
  else if (/burned|\bburn\b/.test(lower)) kind = "burn";

  let path: string;
  if (kind === "transfer") {
    const sleepAge = cleaned.match(/activated after\s+([\d.]+\s*years?)/i)?.[1];
    if (sleepAge) {
      // 沉睡地址激活：官方句式无 from/to 主体，按原意转译
      path = `沉睡地址激活（休眠 ${sleepAge}）`;
    } else {
      const fromTo = cleaned.match(/from\s+(.+?)\s+to\s+(.+?)(?:\s*…|\s*$)/i);
      path =
        fromTo?.[1] && fromTo[2]
          ? `${translateOwner(fromTo[1])} → ${translateOwner(fromTo[2])}`
          : cleaned.slice(0, 48);
    }
  } else {
    const owner =
      cleaned.match(/(?:at|by)\s+(.+?)(?:\s*…|\s*$)/i)?.[1] ?? "未知主体";
    path = `${symbol || "代币"} 于 ${translateOwner(owner)} ${kind === "mint" ? "铸造" : "销毁"}`;
  }

  return {
    id: `tg-${message.post}`,
    kind,
    ts: message.ts,
    usd,
    symbol,
    path,
    raw: cleaned,
    url: `https://t.me/${message.post}`,
  };
}
