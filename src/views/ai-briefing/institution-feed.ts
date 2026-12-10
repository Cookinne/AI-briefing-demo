// 证券机构动向数据层：SEC EDGAR 官方披露事件流（data.sec.gov）。
// 盯 9 家头部加密财库公司（上市公司）的 recent filings，提取重大披露事件：
// 8-K（重大事项公告，机构增持 BTC 通常以此形式披露）、10-Q/10-K（定期财报）、
// 6-K（外国私人发行人披露）。多公司事件按披露时间倒序合并成流。
// data.sec.gov CORS 开放（access-control-allow-origin: *），浏览器直连，无需代理；
// SEC 限流 10 req/s，9 家 × 每 5 分钟一轮远低于限流。
// CIK 均经 https://www.sec.gov/files/company_tickers.json 核实，不凭记忆硬编码。
// 无数据不出假数据：全部失败返回 null，模块置空。

export interface InstitutionFiling {
  /** EDGAR accession number（去横杠后用于拼链接） */
  id: string;
  /** 公司名（SEC 注册名） */
  company: string;
  /** 证券代码 */
  ticker: string;
  /** 披露类型：8-K / 10-Q / 10-K / 6-K */
  form: string;
  /** 8-K 条目号（如 "7.01,8.01"，8.01 为重大事项公告） */
  items: string;
  /** 披露时间（毫秒，按 filingDate 当日 UTC 0 点计） */
  filedAt: number;
  /** EDGAR filing 索引页链接（含全部原始文档） */
  url: string;
}

export interface InstitutionSnapshot {
  events: InstitutionFiling[];
  updatedAt: number;
}

/** 头部加密财库公司观察名单（CIK 经 SEC 官方 company_tickers.json 核实） */
const WATCHLIST: { cik: number; name: string; ticker: string }[] = [
  { cik: 1050446, name: "Strategy Inc.", ticker: "MSTR" },
  { cik: 1318605, name: "Tesla, Inc.", ticker: "TSLA" },
  { cik: 1679788, name: "Coinbase Global, Inc.", ticker: "COIN" },
  { cik: 1859392, name: "Galaxy Digital Inc.", ticker: "GLXY" },
  { cik: 1920406, name: "Strive, Inc.", ticker: "ASST" },
  { cik: 1710350, name: "Bit Digital, Inc", ticker: "BTBT" },
  { cik: 1921158, name: "Bitfufu Inc.", ticker: "FUFU" },
  { cik: 1821534, name: "Exodus Movement, Inc.", ticker: "EXOD" },
  { cik: 2100603, name: "Metaplanet Inc.", ticker: "MTPLF" },
];

const POLL_MS = 5 * 60_000;
/** 每家最多保留的披露事件数 */
const PER_COMPANY_LIMIT = 3;
/** 事件流总量上限 */
const EVENT_LIMIT = 10;

/** 只保留重大披露类型，排除 S-3 / 424B5 / SCHEDULE 13G / Form 4 等程序性文件噪音 */
const KEEP_FORMS = new Set(["8-K", "10-Q", "10-K", "6-K"]);

const SEC_BASE = "https://data.sec.gov/submissions";

interface RecentFilings {
  accessionNumber: string[];
  filingDate: string[];
  form: string[];
  items: string[];
}

export function startInstitutions(
  onSnapshot: (snapshot: InstitutionSnapshot | null) => void,
): () => void {
  let timer = 0;
  let stopped = false;

  const poll = async () => {
    if (stopped) return;
    // SEC 限流 10 req/s：串行 + 间隔请求，避免并发突发被临时限流
    const events: InstitutionFiling[] = [];
    for (const company of WATCHLIST) {
      if (stopped) return;
      try {
        events.push(...(await fetchSubmissions(company)));
      } catch {
        // 单家公司失败跳过（下轮轮询自动重试）
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    events.sort((a, b) => b.filedAt - a.filedAt);
    const limited = events.slice(0, EVENT_LIMIT);
    onSnapshot(limited.length ? { events: limited, updatedAt: Date.now() } : null);
    if (!stopped) timer = window.setTimeout(poll, POLL_MS);
  };
  void poll();

  return () => {
    stopped = true;
    window.clearTimeout(timer);
  };
}

interface SubmissionsPayload {
  filings?: { recent?: RecentFilings };
}

async function fetchSubmissions(company: {
  cik: number;
  name: string;
  ticker: string;
}): Promise<InstitutionFiling[]> {
  const cik10 = String(company.cik).padStart(10, "0");
  const response = await fetch(`${SEC_BASE}/CIK${cik10}.json`);
  if (!response.ok) {
    throw new Error(`SEC ${company.ticker}: HTTP ${response.status}`);
  }
  const data = (await response.json()) as SubmissionsPayload;
  const recent = data.filings?.recent;
  if (!recent?.accessionNumber) return [];

  const rows: InstitutionFiling[] = [];
  for (let i = 0; i < recent.accessionNumber.length && rows.length < PER_COMPANY_LIMIT; i++) {
    const form = recent.form[i];
    const accession = recent.accessionNumber[i];
    if (!form || !accession) continue;
    if (!KEEP_FORMS.has(form)) continue;
    const filingDate = recent.filingDate[i];
    if (!filingDate) continue;
    // filingDate 为 YYYY-MM-DD（美东披露日），按当日 UTC 0 点计时间戳仅用于排序展示
    const filedAt = new Date(`${filingDate}T00:00:00Z`).getTime();
    rows.push({
      id: accession,
      company: company.name,
      ticker: company.ticker,
      form,
      items: recent.items?.[i] ?? "",
      filedAt,
      url: `https://www.sec.gov/Archives/edgar/data/${company.cik}/${accession.replaceAll("-", "")}/`,
    });
  }
  return rows;
}
