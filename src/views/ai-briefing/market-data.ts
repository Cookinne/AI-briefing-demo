/**
 * AI 行情简报 demo 数据层：主题生态、资金与持仓、今日机会、AI 摘要输入
 *
 * 全部为真实公开数据，浏览器直连（数据源均允许 CORS；访问境外站点需系统代理开启）：
 * - 站内 ticker（stores/ws overview1s）：自有交易所真实行情
 * - Binance 合约公开接口（fapi.binance.com）：资金费率 / 持仓量 / 大户多空比 / 主动买卖比
 * - Binance 现货日线（api.binance.com）：涨跌幅「当日开盘」基准（timeZone 控制日切）
 * - CoinGecko 公开接口（api.coingecko.com）：站内未上架币种的聚合行情
 */

import { ref, watch } from "vue";

import type { MarketTicker } from "@/stores/ws";
import { div, formatAmount, isZero, sub } from "@/utils/calc";

const BINANCE_FAPI = "https://fapi.binance.com";
const BINANCE_SPOT = "https://api.binance.com";
const COINGECKO = "https://api.coingecko.com/api/v3";

/** 带超时的 JSON GET（AbortController；供 macro-feed 等数据模块复用） */
export async function fetchJson<T>(url: string, timeoutMs = 12000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`${response.status}（${url.split("?")[0] ?? url}）`);
    }
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

// ====
// 显示偏好（涨跌幅基准 / 图表时区）：模块级响应式单例，设置抽屉直接读写并持久化
// ====

/** 涨跌幅基准：24h = 近 24 小时滚动（ws ticker.open，默认）；daily = 当日开盘（按图表时区日切） */
export type ChangeBaseline = "24h" | "daily";

/** 图表时区：日线基准的 00:00 起算时区 */
export type ChartTimezone = "utc8" | "utc" | "local";

export interface DisplayPrefs {
  baseline: ChangeBaseline;
  timezone: ChartTimezone;
}

const DISPLAY_PREFS_KEY = "briefing:display-prefs";

function loadDisplayPrefs(): DisplayPrefs {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(DISPLAY_PREFS_KEY) ?? "{}",
    ) as Partial<DisplayPrefs>;
    return {
      baseline: parsed.baseline === "daily" ? "daily" : "24h",
      timezone:
        parsed.timezone === "utc" || parsed.timezone === "local" ? parsed.timezone : "utc8",
    };
  } catch {
    return { baseline: "24h", timezone: "utc8" };
  }
}

export const displayPrefs = ref<DisplayPrefs>(loadDisplayPrefs());

watch(
  displayPrefs,
  (prefs) => {
    try {
      localStorage.setItem(DISPLAY_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // 存储不可用时静默，仅当前会话内生效
    }
  },
  { deep: true },
);

/** 当日开盘价缓存：base（大写）→ 开盘价（USD）。基准切到「当日开盘」时由页面按需刷新 */
export const dailyOpens = ref<Map<string, number>>(new Map());

/** Binance 日线 timeZone 参数（仅支持小时偏移，如 "+8"/"0"） */
function binanceTimezoneParam(timezone: ChartTimezone): string {
  if (timezone === "utc") return "0";
  if (timezone === "local") {
    const hours = -new Date().getTimezoneOffset() / 60;
    return `${hours >= 0 ? "+" : "-"}${hours}`;
  }
  return "+8";
}

/** 拉取币种「当日开盘价」（Binance 现货 1d K 线，timeZone 控制日切时区）；
 *  站内没有该币 USDT 对、或 Binance 未上架 / 拉取失败的 base 不会出现在结果里，
 *  这些币种的涨跌幅自动回退近 24 小时基准 */
export async function fetchDailyOpens(
  bases: string[],
  timezone: ChartTimezone,
): Promise<Map<string, number>> {
  const tz = encodeURIComponent(binanceTimezoneParam(timezone));
  const results = await Promise.allSettled(
    bases.map(async (base) => {
      const rows = await fetchJson<unknown[][]>(
        `${BINANCE_SPOT}/api/v3/klines?symbol=${base}USDT&interval=1d&timeZone=${tz}&limit=2`,
      );
      const last = rows[rows.length - 1];
      const open = Number(last?.[1]);
      return [base, Number.isFinite(open) && open > 0 ? open : null] as const;
    }),
  );
  const opens = new Map<string, number>();
  for (const result of results) {
    if (result.status === "fulfilled" && result.value[1] != null) {
      opens.set(result.value[0], result.value[1]);
    }
  }
  return opens;
}

// ====
// 主题生态投资
// ====

/** 主题成分（geckoId 为 CoinGecko 聚合行情 id，站内无该币 USDT 交易对时用它补数据） */
export interface ThemeCoin {
  /** 币种 symbol（大写，如 BTC） */
  symbol: string;
  /** CoinGecko id；站内存在该币 USDT 交易对时可省略 */
  geckoId?: string;
}

export interface Theme {
  name: string;
  coins: ThemeCoin[];
}

/** 主题成分配置（涨跌幅由真实行情源等权平均得出） */
export const THEMES: Theme[] = [
  {
    name: "BTC 生态",
    coins: [
      { symbol: "BTC" },
      { symbol: "BNB", geckoId: "binancecoin" },
      { symbol: "ORDI", geckoId: "ordinals" },
      { symbol: "STX", geckoId: "blockstack" },
    ],
  },
  {
    name: "AI 科技",
    coins: [
      { symbol: "FET", geckoId: "artificial-superintelligence" },
      { symbol: "WLD", geckoId: "worldcoin-wld" },
      { symbol: "TAO", geckoId: "bittensor" },
      { symbol: "NEAR", geckoId: "near" },
    ],
  },
  {
    name: "加密蓝筹",
    coins: [
      { symbol: "BNB", geckoId: "binancecoin" },
      { symbol: "CRO", geckoId: "crypto-com-chain" },
      { symbol: "LINK", geckoId: "chainlink" },
      { symbol: "AAVE", geckoId: "aave" },
    ],
  },
  {
    name: "挖矿与算力",
    coins: [
      { symbol: "TAO", geckoId: "bittensor" },
      { symbol: "KAS", geckoId: "kaspa" },
      { symbol: "ICP", geckoId: "internet-computer" },
      { symbol: "HNT", geckoId: "helium" },
    ],
  },
  {
    name: "公链生态",
    coins: [
      { symbol: "ETH" },
      { symbol: "SOL", geckoId: "solana" },
      { symbol: "ADA", geckoId: "cardano" },
      { symbol: "AVAX", geckoId: "avalanche-2" },
      { symbol: "SUI", geckoId: "sui" },
    ],
  },
];

/** 币种行情行 */
export interface CoinQuote {
  symbol: string;
  /** 最新价（已格式化，缺数据为 null） */
  price: string | null;
  /** 24h 涨跌幅（如 "-2.10%"，缺数据为 null） */
  changePct: string | null;
  /** 数据来源 */
  source: "bitv" | "coingecko" | "none";
}

/** 主题概览（涨跌幅为成分币等权平均） */
export interface ThemeOverview {
  name: string;
  /** 成分币展示串（如 "BTC, BNB, ORDI…"） */
  coinsDesc: string;
  coins: CoinQuote[];
  /** 等权平均 24h 涨跌幅（有数据的成分币平均） */
  changePct: string | null;
}

/** 价格展示格式化：按量级选择小数位 */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return "--";
  if (value >= 1000) return formatAmount(value, { dp: 2 });
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(4);
  return value.toFixed(8);
}

/** 站内 ticker 的涨跌幅小数（无行情为 null）。
 *  基准随显示偏好切换：daily = 当日开盘价（Binance 日线开盘，按图表时区 00:00 日切）；
 *  该币种缺日线基准时回退近 24 小时滚动 */
export function tickerChangeRatio(tick: MarketTicker): number | null {
  if (!tick.close) return null;
  if (displayPrefs.value.baseline === "daily") {
    const dailyOpen = dailyOpens.value.get(tick.symbol.slice(0, -4).toUpperCase());
    if (dailyOpen) {
      const ratio = Number(div(sub(tick.close, String(dailyOpen)), String(dailyOpen), 12));
      return Number.isFinite(ratio) ? ratio : null;
    }
  }
  if (!tick.open || isZero(tick.open)) return null;
  const ratio = Number(div(sub(tick.close, tick.open), tick.open, 12));
  return Number.isFinite(ratio) ? ratio : null;
}

/** 百分比小数 → "x.xx%" */
export function formatPct(ratio: number): string {
  return `${(ratio * 100).toFixed(2)}%`;
}

/**
 * 构建主题生态概览：价格与涨跌幅一律以 CoinGecko 真实市场数据为准。
 * 站内 ticker 仅在 CoinGecko 失败/无该币聚合 id 时回退（dev 环境站内行情
 * 与真实市场存在明显偏差，不作为展示口径，避免与公开市场数据自相矛盾）。
 */
export async function fetchThemeOverviews(
  tickers: Map<string, MarketTicker>,
): Promise<ThemeOverview[]> {
  // 全部主题成分币批量走 CoinGecko（有聚合 id 的都拉）
  const allIds = [
    ...new Set(
      THEMES.flatMap((theme) => theme.coins)
        .map((coin) => coin.geckoId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  let geckoRows: Record<string, { usd?: number; usd_24h_change?: number }> = {};
  if (allIds.length) {
    try {
      geckoRows = await fetchJson<
        Record<string, { usd?: number; usd_24h_change?: number }>
      >(
        `${COINGECKO}/simple/price?ids=${allIds.join(",")}&vs_currencies=usd&include_24hr_change=true`,
      );
    } catch {
      // CoinGecko 整体失败时全部回退站内口径
    }
  }

  return THEMES.map((theme) => {
    const coins = theme.coins.map<CoinQuote>((coin) => {
      const data = coin.geckoId ? geckoRows[coin.geckoId] : undefined;
      if (data?.usd) {
        return {
          symbol: coin.symbol,
          price: formatPrice(data.usd),
          changePct:
            typeof data.usd_24h_change === "number"
              ? formatPct(data.usd_24h_change / 100)
              : null,
          source: "coingecko" as const,
        };
      }
      // 回退：站内 ticker（dev 环境口径，仅 CoinGecko 缺失时使用）
      const tick = tickers.get(`${coin.symbol.toLowerCase()}usdt`);
      const ratio = tick ? tickerChangeRatio(tick) : null;
      if (tick?.close) {
        return {
          symbol: coin.symbol,
          price: formatPrice(Number(tick.close)),
          changePct: ratio == null ? null : formatPct(ratio),
          source: "bitv",
        };
      }
      return { symbol: coin.symbol, price: null, changePct: null, source: "none" };
    });

    // 等权平均涨跌幅（只统计有数据的成分）
    const ratios = coins
      .map((coin) => Number((coin.changePct ?? "").replace("%", "")))
      .filter((value) => Number.isFinite(value));
    const avg = ratios.length
      ? ratios.reduce((sum, value) => sum + value, 0) / ratios.length
      : null;

    return {
      name: theme.name,
      coinsDesc: `${theme.coins.map((coin) => coin.symbol).join(", ")}…`,
      coins,
      changePct: avg == null ? null : `${avg.toFixed(2)}%`,
    };
  });
}

// ====
// 资金与持仓监控（Binance 合约公开数据）
// ====

/** 资金与持仓行（单币种） */
export interface SentimentRow {
  /** 币种 symbol（大写，如 BTC） */
  symbol: string;
  /** 合约持仓量价值（美元，千分位） */
  oiValueUsd: string | null;
  /** 大户多空持仓比（1h 周期最新值） */
  topLongShortRatio: string | null;
  /** 主动买卖比（1h 周期最新值，>1 买方主导） */
  takerBuySellRatio: string | null;
}

interface BinanceRatioRow {
  symbol?: string;
  longShortRatio?: string;
  buySellRatio?: string;
  sumOpenInterestValue?: string;
  timestamp?: number;
}

/** 从 PromiseSettledResult 中取比值字段并保留两位小数（失败/非法为 null） */
function ratioOf(
  result: PromiseSettledResult<BinanceRatioRow[]>,
  key: "buySellRatio" | "longShortRatio",
): string | null {
  if (result.status !== "fulfilled") return null;
  const value = result.value[0]?.[key];
  if (!value || !Number.isFinite(Number(value))) return null;
  return Number(value).toFixed(2);
}

/** 抓取单币种的资金与持仓数据（三个接口并发，失败字段置 null） */
export async function fetchSentimentRow(base: string): Promise<SentimentRow> {
  const symbol = `${base}USDT`;
  const [topRatio, takerRatio, oiHist] = await Promise.allSettled([
    fetchJson<BinanceRatioRow[]>(
      `${BINANCE_FAPI}/futures/data/topLongShortPositionRatio?symbol=${symbol}&period=1h&limit=1`,
    ),
    fetchJson<BinanceRatioRow[]>(
      `${BINANCE_FAPI}/futures/data/takerlongshortRatio?symbol=${symbol}&period=1h&limit=1`,
    ),
    fetchJson<BinanceRatioRow[]>(
      `${BINANCE_FAPI}/futures/data/openInterestHist?symbol=${symbol}&period=1h&limit=1`,
    ),
  ]);

  return {
    symbol: base,
    oiValueUsd:
      oiHist.status === "fulfilled" && oiHist.value[0]?.sumOpenInterestValue
        ? formatAmount(oiHist.value[0].sumOpenInterestValue, { dp: 0 })
        : null,
    topLongShortRatio: ratioOf(topRatio, "longShortRatio"),
    takerBuySellRatio: ratioOf(takerRatio, "buySellRatio"),
  };
}

// ====
// 今日机会（资金费率异动 / OI 异动 / 行情异动）
// ====

/** 资金费率异动行 */
export interface FundingTop {
  /** 合约 symbol（如 BTCUSDT） */
  symbol: string;
  /** 当前资金费率（如 "0.0203%"） */
  fundingRate: string;
  /** 年化（费率 × 3 次/日 × 365，如 "22.2%"） */
  annualized: string;
  /** 合约标记价格 */
  markPrice: string;
}

interface BinancePremiumIndex {
  symbol: string;
  markPrice: string;
  lastFundingRate: string;
}

/** 资金费率绝对值最大的 USDT 永续（全量接口一次抓取后本地排序） */
export async function fetchFundingTops(limit = 5): Promise<FundingTop[]> {
  const rows = await fetchJson<BinancePremiumIndex[]>(
    `${BINANCE_FAPI}/fapi/v1/premiumIndex`,
  );
  return rows
    .filter((row) => row.symbol.endsWith("USDT") && Number(row.lastFundingRate))
    .sort(
      (a, b) =>
        Math.abs(Number(b.lastFundingRate)) -
        Math.abs(Number(a.lastFundingRate)),
    )
    .slice(0, limit)
    .map((row) => {
      const rate = Number(row.lastFundingRate);
      return {
        symbol: row.symbol,
        fundingRate: `${(rate * 100).toFixed(4)}%`,
        annualized: `${(rate * 3 * 365 * 100).toFixed(1)}%`,
        markPrice: formatPrice(Number(row.markPrice)),
      };
    });
}

/** 抓取单个合约的 Binance 标记价格（真实合约价，供展示与 AI 摘要引用） */
export async function fetchMarkPrice(symbol: string): Promise<string | null> {
  const rows = await fetchJson<BinancePremiumIndex[]>(
    `${BINANCE_FAPI}/fapi/v1/premiumIndex?symbol=${symbol}`,
  );
  const price = Number(rows[0]?.markPrice);
  return Number.isFinite(price) ? formatPrice(price) : null;
}

/** 合约持仓量 24h 变化 */
export interface OiChange {
  symbol: string;
  /** 最新持仓量价值（美元，千分位） */
  oiValueUsd: string;
  /** 24h 变化百分比（如 "53.47%"，历史不足 24h 为 null） */
  changePct24h: string | null;
}

/** 单合约 OI 24h 变化（1h 粒度 × 25 根覆盖 24h） */
export async function fetchOiChange(symbol: string): Promise<OiChange> {
  const rows = await fetchJson<BinanceRatioRow[]>(
    `${BINANCE_FAPI}/futures/data/openInterestHist?symbol=${symbol}&period=1h&limit=25`,
  );
  const latest = rows[rows.length - 1];
  if (!latest?.sumOpenInterestValue) {
    throw new Error(`${symbol} 持仓量数据为空`);
  }
  const dayAgo = rows[0];
  const change =
    dayAgo?.sumOpenInterestValue &&
    latest.timestamp &&
    dayAgo.timestamp &&
    latest.timestamp - dayAgo.timestamp >= 23 * 3600_000
      ? formatPct(
          Number(
            div(
              sub(latest.sumOpenInterestValue, dayAgo.sumOpenInterestValue),
              dayAgo.sumOpenInterestValue,
              8,
            ),
          ),
        )
      : null;
  return {
    symbol,
    oiValueUsd: formatAmount(latest.sumOpenInterestValue, { dp: 0 }),
    changePct24h: change,
  };
}

// ====
// 全市场涨跌榜（CoinGecko 真实市场数据，供 AI 摘要引用）
// ====

export interface MarketMover {
  /** 币种 symbol（大写） */
  symbol: string;
  /** 现价（USD，按量级格式化） */
  price: string;
  /** 24h 涨跌幅（如 "+3.21%"） */
  changePct: string;
  /** 市值（USD，热力图矩形面积用；涨跌榜行不带此字段） */
  marketCap?: number;
  /** 24h 成交额（USD，热力图「交易量」口径用；涨跌榜行不带此字段） */
  volume24h?: number;
}

interface GeckoMarketRow {
  symbol?: string;
  current_price?: number;
  price_change_percentage_24h?: number;
  market_cap?: number;
  total_volume?: number;
}

/** 常见稳定币：24h 变动极小，混入涨跌榜会污染尾部榜单 */
const STABLECOINS = new Set([
  "USDT",
  "USDC",
  "DAI",
  "TUSD",
  "FDUSD",
  "USDE",
  "USDS",
  "BUSD",
  "USDD",
  "PYUSD",
  "BSC-USD",
  "USD1",
  "RLUSD",
  "USDP",
  "GUSD",
  "EURC",
  "USDF",
  "USDG",
]);

/** 抓取 CoinGecko 全市场真实涨跌榜（按市值前 200，排除稳定币与无变动数据）
 *  并附带热力格数据（市值前 24 币，一次请求同时产出，避免重复调用限流） */
export async function fetchMarketMovers(limit = 5): Promise<{
  gainers: MarketMover[];
  losers: MarketMover[];
  /** 热力格：市值前 24 币（按市值序，排除稳定币） */
  heat: MarketMover[];
}> {
  const rows = await fetchJson<GeckoMarketRow[]>(
    `${COINGECKO}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=200&page=1&price_change_percentage=24h`,
  );
  const movers = rows
    .filter(
      (row) =>
        row.symbol &&
        Number.isFinite(row.current_price) &&
        Number.isFinite(row.price_change_percentage_24h),
    )
    .map((row) => ({
      symbol: (row.symbol as string).toUpperCase(),
      price: formatPrice(row.current_price as number),
      rawPct: row.price_change_percentage_24h as number,
    }))
    .filter(
      (row) =>
        !STABLECOINS.has(row.symbol) && Math.abs(row.rawPct) >= 0.5,
    );
  movers.sort((a, b) => b.rawPct - a.rawPct);
  const toMover = (row: {
    symbol: string;
    price: string;
    rawPct: number;
    marketCap?: number;
    volume24h?: number;
  }): MarketMover => ({
    symbol: row.symbol,
    price: row.price,
    changePct: formatPct(row.rawPct / 100),
    marketCap: row.marketCap,
    volume24h: row.volume24h,
  });
  // 热力格按市值序取前 24（不滤变动幅度，平盘也展示；市值是矩形树图面积）
  const byMarketCap = rows
    .filter(
      (row) =>
        row.symbol &&
        Number.isFinite(row.current_price) &&
        Number.isFinite(row.price_change_percentage_24h) &&
        Number.isFinite(row.market_cap) &&
        (row.market_cap as number) > 0 &&
        Number.isFinite(row.total_volume) &&
        (row.total_volume as number) > 0 &&
        !STABLECOINS.has((row.symbol as string).toUpperCase()),
    )
    .slice(0, 24)
    .map((row) => ({
      symbol: (row.symbol as string).toUpperCase(),
      price: formatPrice(row.current_price as number),
      rawPct: row.price_change_percentage_24h as number,
      marketCap: row.market_cap as number,
      volume24h: row.total_volume as number,
    }));
  return {
    gainers: movers.slice(0, limit).map(toMover),
    losers: movers.slice(-limit).map(toMover),
    heat: byMarketCap.map(toMover),
  };
}

// ====
// AI 摘要输入（全部为上面模块的真实数据汇总，喂给 LLM 前可校验）
// ====

export interface AiDigestInput {
  generated_at: string;
  /** 站内行情涨跌家数（站内 dev 环境口径，与公开市场可能存在偏差） */
  market_breadth: {
    up: number;
    down: number;
    flat: number;
    total: number;
  };
  /** 公开市场 24h 涨幅榜（CoinGecko 真实数据） */
  top_gainers: Array<{ symbol: string; changePct: string; price: string }>;
  /** 公开市场 24h 跌幅榜（CoinGecko 真实数据） */
  top_losers: Array<{ symbol: string; changePct: string; price: string }>;
  /** 主题生态等权涨跌（价格与涨跌幅均为 CoinGecko 真实数据） */
  themes: Array<{
    name: string;
    changePct: string | null;
    coins: Array<{ symbol: string; price: string | null; changePct: string | null }>;
  }>;
  /** 大户多空比与主动买卖比 */
  sentiment: SentimentRow[];
  /** 资金费率异动 */
  funding_tops: FundingTop[];
  /** 持仓量 24h 异动 */
  oi_changes: OiChange[];
  /** 恐贪指数（alternative.me） */
  fear_greed?: { value: number; label: string; labelZh: string };
  /** 美股指数与个股（Yahoo Finance；数据源失败时缺省） */
  us_market?: {
    indices: Array<{
      symbol: string;
      label: string;
      price: number;
      changePct: number;
      changePctText: string;
    }>;
    stocks: Array<{
      symbol: string;
      label: string;
      price: number;
      changePct: number;
      changePctText: string;
    }>;
    asOf: string;
  };
  /** 全市场加密概况（CoinGecko /global） */
  crypto_global?: {
    btcDominancePct: number;
    totalMarketCapUsd: number;
    mcapChangePct24h: number | null;
    mcapChangePctText: string | null;
  };
  /** 主流币 Binance 合约持仓与资金费率（8h） */
  derivatives?: {
    rows: Array<{ symbol: string; oiUsd: number; fundingRatio8h: number; fundingPct8h: string }>;
    totalOiUsd: number;
    oiWeightedFunding8h: number;
    oiWeightedFundingPct8h: string;
  };
  /** 财经新闻头条（Google News RSS 中文） */
  headlines?: Array<{ title: string; pubTime: string }>;
  /** 链上与合约大额动向（whale-feed 实时流，金额 Top 数条；usd 为原始美元数值） */
  whale_transfers?: Array<{ desc: string; amountUsd: number; time: string }>;
}

/** 汇总各模块真实数据为 AI 摘要输入（数字全部来自接口，LLM 仅做文字组织）；
 *  extra 为宏观扩展块（美股/全市场概况/合约概况/头条/鲸鱼动向/恐贪），缺省时对应摘要小节省略 */
export function buildAiDigestInput(
  tickers: Map<string, MarketTicker>,
  themes: ThemeOverview[],
  sentiment: SentimentRow[],
  fundingTops: FundingTop[],
  oiChanges: OiChange[],
  movers: { gainers: MarketMover[]; losers: MarketMover[] },
  extra: {
    fearGreed?: AiDigestInput["fear_greed"];
    usMarket?: AiDigestInput["us_market"];
    cryptoGlobal?: AiDigestInput["crypto_global"];
    derivatives?: AiDigestInput["derivatives"];
    headlines?: AiDigestInput["headlines"];
    whaleTransfers?: AiDigestInput["whale_transfers"];
  } = {},
): AiDigestInput {
  const entries = [...tickers.values()]
    .filter((tick) => tick.symbol.endsWith("usdt") && tick.close)
    .map((tick) => ({
      tick,
      ratio: tickerChangeRatio(tick),
    }));
  const valid = entries.filter((entry) => entry.ratio != null);

  const up = valid.filter((entry) => (entry.ratio ?? 0) > 0).length;
  const down = valid.filter((entry) => (entry.ratio ?? 0) < 0).length;

  return {
    generated_at: new Date().toLocaleString("zh-CN", { hour12: false }),
    market_breadth: {
      up,
      down,
      flat: entries.length - up - down,
      total: entries.length,
    },
    top_gainers: movers.gainers,
    top_losers: movers.losers,
    themes: themes.map((theme) => ({
      name: theme.name,
      changePct: theme.changePct,
      coins: theme.coins.map((coin) => ({
        symbol: coin.symbol,
        price: coin.price,
        changePct: coin.changePct,
      })),
    })),
    sentiment,
    funding_tops: fundingTops,
    oi_changes: oiChanges,
    ...extra,
  };
}

// ====
// 下钻详情数据（P0：主题抽屉 / 合约抽屉 / 概览条）
// ====

/** 大额数字紧凑格式化：千亿 B / 百万 M（千分位不入），超范围回落千分位 */
export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) return "--";
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return formatAmount(value, { dp: 0 });
  return value.toFixed(0);
}

/** 站内 USDT 交易对 24h 成交额合计（美元口径近似，计价币均为 USDT） */
export function totalQuoteVolume(
  tickers: Map<string, MarketTicker>,
): number | null {
  let sum = 0;
  let has = false;
  for (const tick of tickers.values()) {
    if (!tick.symbol.endsWith("usdt")) continue;
    const vol = Number(tick.vol || 0);
    if (Number.isFinite(vol) && vol > 0) {
      sum += vol;
      has = true;
    }
  }
  return has ? sum : null;
}

/** 恐贪指数（alternative.me，0 极度恐惧 ~ 100 极度贪婪） */
export interface FearGreed {
  value: number;
  label: string;
}

/** 抓取恐贪指数（无 CORS 限制的公开接口） */
export async function fetchFearGreed(): Promise<FearGreed> {
  const data = await fetchJson<{
    data?: Array<{ value?: string; value_classification?: string }>;
  }>("https://api.alternative.me/fng/?limit=1");
  const row = data.data?.[0];
  const value = Number(row?.value);
  if (!Number.isFinite(value)) throw new Error("恐贪指数数据为空");
  return { value, label: row?.value_classification ?? "" };
}

/** 抓取恐贪指数近 30 天历史（旧→新，供走势迷你图；失败抛错由调用方降级） */
export async function fetchFearGreedHistory(limit = 30): Promise<number[]> {
  const data = await fetchJson<{
    data?: Array<{ value?: string }>;
  }>(`https://api.alternative.me/fng/?limit=${limit}`);
  const rows = data.data ?? [];
  // 接口按新→旧返回，反转为旧→新
  const series = [...rows]
    .reverse()
    .map((row) => Number(row.value))
    .filter(Number.isFinite);
  if (series.length < 2) throw new Error("恐贪指数历史数据不足");
  return series;
}

/** 主题 7 天归一化走势（成分币聚合价格 / 首日价格，百分比序列） */
export interface ThemeTrend {
  /** 7 天归一化百分比序列（首日为 0） */
  series: number[];
  /** 区间涨跌幅（末点 - 首点） */
  changePct: string;
}

interface GeckoMarketChart {
  prices?: Array<[number, number]>;
}

/** 抓取单币 7 天价格序列（CoinGecko market_chart，5 分钟粒度） */
async function fetchCoinPrices7d(geckoId: string): Promise<number[]> {
  const data = await fetchJson<GeckoMarketChart>(
    `${COINGECKO}/coins/${geckoId}/market_chart?vs_currency=usd&days=7`,
  );
  return (data.prices ?? []).map((point) => point[1]).filter(Number.isFinite);
}

/** 主题 7 天走势：有聚合源的成分币归一化价格等权平均（量纲无关） */
export async function fetchThemeTrend(theme: Theme): Promise<ThemeTrend> {
  const geckoCoins = theme.coins.filter((coin) => coin.geckoId);
  if (!geckoCoins.length) throw new Error("主题无可用的聚合行情成分");
  const seriesList = await Promise.all(
    geckoCoins.map((coin) => fetchCoinPrices7d(coin.geckoId as string)),
  );
  const usable = seriesList.filter((series) => series.length >= 2);
  if (!usable.length) throw new Error("主题走势数据不足");

  const minLength = Math.min(...usable.map((series) => series.length));
  const averaged: number[] = [];
  for (let i = 0; i < minLength; i += 1) {
    const sum = usable.reduce((acc, series) => acc + series[i]! / series[0]!, 0);
    averaged.push(((sum / usable.length) - 1) * 100);
  }
  const change = averaged[averaged.length - 1]! - averaged[0]!;
  return {
    series: averaged,
    changePct: formatPct(change / 100),
  };
}

/** 合约资金费率历史（最近 limit 期结算） */
export interface FundingHistoryRow {
  /** 资金费率（如 "0.0025%"） */
  fundingRate: string;
  /** 结算时间（本地化字符串） */
  fundingTime: string;
}

/** 抓取合约费率历史 */
export async function fetchFundingHistory(
  symbol: string,
  limit = 12,
): Promise<FundingHistoryRow[]> {
  const rows = await fetchJson<
    Array<{ fundingRate?: string; fundingTime?: number }>
  >(`${BINANCE_FAPI}/fapi/v1/fundingRate?symbol=${symbol}&limit=${limit}`);
  return rows
    .filter((row) => row.fundingRate && row.fundingTime)
    .map((row) => ({
      fundingRate: `${(Number(row.fundingRate) * 100).toFixed(4)}%`,
      fundingTime: new Date(row.fundingTime ?? 0).toLocaleString("zh-CN", {
        hour12: false,
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }));
}

/** 合约 30 天持仓量序列（美元价值，供曲线渲染） */
export async function fetchOiHistory(
  symbol: string,
  limit = 30,
): Promise<number[]> {
  const rows = await fetchJson<BinanceRatioRow[]>(
    `${BINANCE_FAPI}/futures/data/openInterestHist?symbol=${symbol}&period=1d&limit=${limit}`,
  );
  const series = rows
    .map((row) => Number(row.sumOpenInterestValue))
    .filter(Number.isFinite);
  if (series.length < 2) throw new Error("持仓量历史数据不足");
  return series;
}

/** 合约大户多空持仓比序列（4h × 30 期） */
export async function fetchLongShortHistory(
  symbol: string,
  limit = 30,
): Promise<number[]> {
  const rows = await fetchJson<BinanceRatioRow[]>(
    `${BINANCE_FAPI}/futures/data/topLongShortPositionRatio?symbol=${symbol}&period=4h&limit=${limit}`,
  );
  const series = rows
    .map((row) => Number(row.longShortRatio))
    .filter(Number.isFinite);
  if (series.length < 2) throw new Error("多空比历史数据不足");
  return series;
}

/** 主题配置查找（抽屉按主题名取成分 geckoId） */
export function themeByName(name: string): Theme | undefined {
  return THEMES.find((theme) => theme.name === name);
}
