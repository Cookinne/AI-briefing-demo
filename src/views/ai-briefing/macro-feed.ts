/**
 * AI 摘要宏观数据层：美股指数与个股、全市场加密概况、主流币合约持仓与资金费率、
 * 财经新闻头条。全部为真实公开数据，浏览器直连或经 vite 本地代理（见 vite.config.ts）：
 * - Yahoo Finance chart 公开接口（query1.finance.yahoo.com，经 /api/yahoo/ 代理，UA 白名单）
 * - CoinGecko /global（浏览器直连）
 * - Binance 合约 premiumIndex / openInterest（浏览器直连）
 * - Google News RSS 中文（经 /api/gnews/ 代理）
 * 任一数据源失败由调用方降级（对应摘要小节省略），不出假数据。
 */

import { fetchJson, formatPct } from "./market-data";

/** 带超时的文本 GET（RSS/XML 用；fetchJson 只做 JSON 解析） */
async function fetchText(url: string, timeoutMs = 15000): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${response.status}（${url.split("?")[0] ?? url}）`);
    }
    return await response.text();
  } finally {
    clearTimeout(timer);
  }
}

// ====
// 美股指数与个股（Yahoo Finance）
// ====

export interface UsQuote {
  /** Yahoo symbol（如 ^GSPC / NVDA） */
  symbol: string;
  /** 展示名（Yahoo shortName，如 S&P 500 / NVIDIA） */
  label: string;
  /** 最新价（收盘时段为最近收盘价） */
  price: number;
  /** 较前收盘涨跌幅（小数，如 0.014 = +1.4%） */
  changePct: number;
  /** 涨跌幅展示串（如 "1.40%"，供摘要逐字引用，防校验误判） */
  changePctText: string;
}

export interface UsMarketSnapshot {
  indices: UsQuote[];
  stocks: UsQuote[];
  /** 行情时间（最新成交时间，本地化） */
  asOf: string;
}

/** 美股标的：三大指数 + 权重科技股 + 加密概念股 */
const US_SYMBOLS: Array<{ symbol: string; kind: "index" | "stock" }> = [
  { symbol: "^GSPC", kind: "index" },
  { symbol: "^DJI", kind: "index" },
  { symbol: "^IXIC", kind: "index" },
  { symbol: "NVDA", kind: "stock" },
  { symbol: "MSFT", kind: "stock" },
  { symbol: "MSTR", kind: "stock" },
  { symbol: "COIN", kind: "stock" },
  { symbol: "IBIT", kind: "stock" },
];

interface YahooChart {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        shortName?: string;
        regularMarketPrice?: number;
        regularMarketTime?: number;
      };
      indicators?: {
        quote?: Array<{ close?: Array<number | null> }>;
      };
    }>;
  };
}

/** Yahoo 代理路径：query1 限流（429）时降级 query2（vite.config 双域名） */
const YAHOO_PATHS = ["/api/yahoo", "/api/yahoo2"];

async function fetchUsQuote(symbol: string): Promise<{ quote: UsQuote; timeMs: number }> {
  let lastError: unknown = new Error("Yahoo 请求未发出");
  for (const prefix of YAHOO_PATHS) {
    try {
      const data = await fetchJson<YahooChart>(
        `${prefix}/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`,
      );
      const result = data.chart?.result?.[0];
      const meta = result?.meta;
      const price = Number(meta?.regularMarketPrice);
      if (!meta?.shortName || !Number.isFinite(price)) {
        throw new Error(`${symbol} 行情数据不完整`);
      }
      // 涨跌幅自算：meta 的 changePercent 量纲不稳（不同市场返回百分点或比例），
      // 用「现价 / 前一日收盘」换算，量纲确定（前收盘取日线序列倒数第二个有效值）
      const closes = (result?.indicators?.quote?.[0]?.close ?? []).filter(
        (value): value is number => typeof value === "number" && Number.isFinite(value),
      );
      const prevClose = closes[closes.length - 2];
      if (!prevClose || prevClose <= 0) {
        throw new Error(`${symbol} 缺少前收盘价`);
      }
      const changePct = (price - prevClose) / prevClose;
      return {
        quote: {
          symbol,
          label: meta.shortName,
          price,
          changePct,
          changePctText: formatPct(changePct),
        },
        timeMs: Number(meta?.regularMarketTime) || 0,
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

/** 抓取美股指数与个股快照（任一标的失败仅跳过该标的） */
export async function fetchUsMarket(): Promise<UsMarketSnapshot> {
  const results = await Promise.allSettled(US_SYMBOLS.map((row) => fetchUsQuote(row.symbol)));
  const quotes: UsQuote[] = [];
  let asOfMs = 0;
  for (const result of results) {
    if (result.status !== "fulfilled") continue;
    quotes.push(result.value.quote);
    asOfMs = Math.max(asOfMs, result.value.timeMs);
  }
  if (quotes.length < 3) throw new Error("美股行情可用标的过少");
  // 排序回原定义顺序（指数在前，个股按列表序）
  const order = new Map(US_SYMBOLS.map((row, index) => [row.symbol, index]));
  quotes.sort((a, b) => (order.get(a.symbol) ?? 0) - (order.get(b.symbol) ?? 0));
  return {
    indices: quotes.filter((quote) => quote.symbol.startsWith("^")),
    stocks: quotes.filter((quote) => !quote.symbol.startsWith("^")),
    asOf: new Date(asOfMs).toLocaleString("zh-CN", { hour12: false }),
  };
}

// ====
// 全市场加密概况（CoinGecko /global：BTC 主导率 / 总市值）
// ====

export interface CryptoGlobalSnapshot {
  /** BTC 主导率（百分数数值，如 55.92） */
  btcDominancePct: number;
  /** 全市场总市值（USD） */
  totalMarketCapUsd: number;
  /** 总市值 24h 变化（百分数数值，可为负） */
  mcapChangePct24h: number | null;
  /** 总市值变化展示串（如 "-1.20%"） */
  mcapChangePctText: string | null;
}

interface GeckoGlobal {
  data?: {
    market_cap_percentage?: { btc?: number };
    total_market_cap?: { usd?: number };
    market_cap_change_percentage_24h_usd?: number;
  };
}

export async function fetchCryptoGlobal(): Promise<CryptoGlobalSnapshot> {
  const data = await fetchJson<GeckoGlobal>("https://api.coingecko.com/api/v3/global");
  const btcDominancePct = Number(data.data?.market_cap_percentage?.btc) * 100;
  const totalMarketCapUsd = Number(data.data?.total_market_cap?.usd);
  if (!Number.isFinite(btcDominancePct) || !Number.isFinite(totalMarketCapUsd)) {
    throw new Error("全市场概况数据不完整");
  }
  const change = Number(data.data?.market_cap_change_percentage_24h_usd);
  return {
    btcDominancePct,
    totalMarketCapUsd,
    mcapChangePct24h: Number.isFinite(change) ? change : null,
    mcapChangePctText: Number.isFinite(change) ? formatPct(change / 100) : null,
  };
}

// ====
// 主流币 Binance 合约持仓与资金费率
// ====

export interface MajorDerivative {
  /** 合约 symbol（如 BTCUSDT） */
  symbol: string;
  /** 持仓量（USD，币本位数量 × 标记价格） */
  oiUsd: number;
  /** 资金费率（每 8 小时，小数） */
  fundingRatio8h: number;
  /** 资金费率展示串（如 "0.0100%"） */
  fundingPct8h: string;
}

export interface DerivativesSnapshot {
  rows: MajorDerivative[];
  /** 主流币持仓合计（USD） */
  totalOiUsd: number;
  /** 持仓加权平均资金费率（每 8 小时，小数） */
  oiWeightedFunding8h: number;
  /** 持仓加权资金费率展示串 */
  oiWeightedFundingPct8h: string;
}

interface BinancePremiumIndexRow {
  symbol?: string;
  markPrice?: string;
  lastFundingRate?: string;
}

/** 抓取主流币 Binance USDT 永续持仓（USD）与资金费率（8h）；
 *  premiumIndex 一次取全市场标记价与费率，openInterest 按主流币逐个取币本位数量 */
export async function fetchMajorDerivatives(
  majorBases: string[],
): Promise<DerivativesSnapshot> {
  const symbols = majorBases.map((base) => `${base}USDT`);
  const premium = await fetchJson<BinancePremiumIndexRow[]>(
    "https://fapi.binance.com/fapi/v1/premiumIndex",
  );
  const premiumMap = new Map<string, { markPrice: number; funding: number }>();
  for (const row of premium) {
    if (!row.symbol) continue;
    const markPrice = Number(row.markPrice);
    const funding = Number(row.lastFundingRate);
    if (Number.isFinite(markPrice) && Number.isFinite(funding)) {
      premiumMap.set(row.symbol, { markPrice, funding });
    }
  }
  const rows = await Promise.all(
    symbols.map(async (symbol) => {
      const meta = premiumMap.get(symbol);
      if (!meta) return null;
      const oi = await fetchJson<{ openInterest?: string }>(
        `https://fapi.binance.com/fapi/v1/openInterest?symbol=${symbol}`,
      );
      const amount = Number(oi.openInterest);
      if (!Number.isFinite(amount)) return null;
      return {
        symbol,
        oiUsd: amount * meta.markPrice,
        fundingRatio8h: meta.funding,
        fundingPct8h: formatPct(meta.funding),
      } satisfies MajorDerivative;
    }),
  );
  const usable = rows.filter((row): row is MajorDerivative => row !== null);
  if (!usable.length) throw new Error("主流币合约数据不可用");
  const totalOiUsd = usable.reduce((sum, row) => sum + row.oiUsd, 0);
  const oiWeightedFunding8h =
    usable.reduce((sum, row) => sum + row.fundingRatio8h * row.oiUsd, 0) / totalOiUsd;
  return {
    rows: usable,
    totalOiUsd,
    oiWeightedFunding8h,
    oiWeightedFundingPct8h: formatPct(oiWeightedFunding8h),
  };
}

// ====
// 财经新闻头条（Google News RSS 中文，经 vite 代理）
// ====

export interface NewsHeadline {
  title: string;
  /** 发布时间（本地化，如 "12-10 10:32"） */
  pubTime: string;
}

/** 从 RSS 条目标题剥离 Google News 追加的「 - 媒体名」尾缀 */
function stripSourceSuffix(title: string): string {
  return title.replace(/\s+-\s+[^-]+$/, "").trim();
}

export async function fetchNewsHeadlines(limit = 8): Promise<NewsHeadline[]> {
  const query = encodeURIComponent("比特币 OR 加密货币 OR 美股");
  const xml = await fetchText(
    `/api/gnews/rss/search?q=${query}&hl=zh-CN&gl=CN&ceid=CN:zh-Hans`,
  );
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const items = [...doc.querySelectorAll("item")].slice(0, limit);
  const headlines: NewsHeadline[] = [];
  for (const item of items) {
    const rawTitle = item.querySelector("title")?.textContent ?? "";
    const pubDate = item.querySelector("pubDate")?.textContent ?? "";
    const title = stripSourceSuffix(rawTitle);
    if (!title) continue;
    const time = pubDate ? new Date(pubDate) : null;
    headlines.push({
      title,
      pubTime: time && !Number.isNaN(time.getTime())
        ? time.toLocaleString("zh-CN", { hour12: false, month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
        : "",
    });
  }
  if (!headlines.length) throw new Error("新闻头条数据为空");
  return headlines;
}
