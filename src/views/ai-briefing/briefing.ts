/**
 * AI 行情简报 demo：LLM 调用（流式）、主题点评与数字一致性校验
 *
 * 行情数据层见 market-data.ts（主题生态 / 资金与持仓 / 今日机会 / 下钻历史）。
 * LLM 走 OpenAI 兼容 chat/completions 接口（默认经 vite 本地代理 /api/llm/
 * 转发公司内部网关，规避浏览器 CORS 与 UA 白名单）。API Key 仅存浏览器
 * localStorage，不进代码库、不经过本站后端。
 */

const STORAGE_KEY = "ai-briefing-llm-config";

/** LLM 接口配置（OpenAI 兼容 chat/completions） */
export interface LlmConfig {
  endpoint: string;
  apiKey: string;
  model: string;
}

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  // /api/llm/ 前缀经 vite 本地代理剥离后转发（vite.config 的 LLM_PROXY_TARGET），
  // 缺省转发公司内部网关：{target}/v1/chat/completions
  endpoint: "/api/llm/v1/chat/completions",
  apiKey: "",
  model: "glm5.3-flash",
};

// 旧版默认值（早先指向智谱/DeepSeek 的代理格式）与常见误写，读取时迁移到当前默认
const LEGACY_DEFAULT_ENDPOINTS = new Set([
  "/api/llm/chat/completions",
  "/api/llm/api/paas/v4/chat/completions",
  "/api/llm/v1/chat/completions",
]);
const LEGACY_DEFAULT_MODELS = new Set([
  "glm-4-flash",
  "deepseek-chat",
  // 用户误写的带横杠模型名（网关实际模型名为 glm5.3-flash）
  "glm-5.3-flash",
]);

export function loadLlmConfig(): LlmConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LLM_CONFIG };
    const merged = {
      ...DEFAULT_LLM_CONFIG,
      ...(JSON.parse(raw) as Partial<LlmConfig>),
    };
    if (merged.endpoint && LEGACY_DEFAULT_ENDPOINTS.has(merged.endpoint)) {
      merged.endpoint = DEFAULT_LLM_CONFIG.endpoint;
    }
    if (merged.model && LEGACY_DEFAULT_MODELS.has(merged.model)) {
      merged.model = DEFAULT_LLM_CONFIG.model;
    }
    return merged;
  } catch {
    return { ...DEFAULT_LLM_CONFIG };
  }
}

export function saveLlmConfig(config: LlmConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // 存储不可用时静默，仅当前会话内生效
  }
}

const DIGEST_PROMPT = [
  "你是跨市场（美股 + 加密）资深行情简报编辑，为专业投资者输出中文市场 AI 摘要。规则：",
  "1. 只能使用输入 JSON 中出现的数字与事实，禁止编造任何数据、新闻、事件、时间点或涨跌原因；输入中缺失的数据块直接省略对应小节，不要提及「数据缺失」或「暂无」。",
  "2. 价格与涨跌幅必须逐字符复制输入 JSON 对应字段：价格不加千分位、不得改写或增删小数位；涨跌幅保留两位小数并带百分号（如 +0.01%、-3.98%）；美元金额可使用千分位（如 350,900,000 美元）。",
  "3. 输出 4~6 节，每节一行，格式为「【节名】内容」，节名从以下按顺序选用：市场总览 / 美股侧 / 加密侧 / 跨市场币股联动 / 资金与动向 / 今日关注，不要使用其他 markdown 符号。",
  "4. 各节写法（对应数据块存在时才输出该节）：",
  "- 市场总览（综合 market_breadth/fear_greed/us_market/gainers）：一句话概括跨市场基调（情绪值+标签、主要资产方向、美股指数表现），再点出数据间的矛盾或张力（如价格反弹但情绪低迷、风险偏好未确认）。",
  "- 美股侧（us_market.indices/us_market.stocks）：三大指数收盘点位与涨跌幅，再写权重科技股与加密概念股（MicroStrategy/Coinbase/比特币ETF 等）的表现分化与资金轮动含义。",
  "- 加密侧（top_gainers/top_losers/fear_greed/derivatives/crypto_global）：BTC/ETH 或涨幅榜币种现价与涨跌幅、恐贪指数、资金费率、合约持仓、BTC 主导率，把孤立数据串成有逻辑的叙述。",
  "- 跨市场币股联动（us_market.stocks + crypto_global）：加密概念股相对指数的表现、BTC 主导率高低对资金偏好（美股载体 vs 山寨币）的指向。",
  "- 资金与动向（derivatives/oi_changes/funding_tops/whale_transfers）：合约持仓、资金费率、异动合约与链上大额转账。",
  "- 今日关注（headlines）：概括新闻头条要点，只能使用标题中出现的数字、机构名与事实，不得添加标题以外的细节或时间；结尾固定加一句「合约及杠杆品种波动可能放大，注意风险。」",
  "5. 数字一致性：摘要中每个数字都必须能在输入 JSON 中逐字找到（允许 ±0.5% 四舍五入）；「第 N 日」等序数表述只能来自输入中明确给出的计数，不得自行推算。",
  "6. 语言：专业分析师语气、克制客观，不用感叹号；数据不足以解释波动时只做数据面描述，不写「可能因为」「或受」等臆测因果。",
  "7. 不得输出任何投资建议或买卖建议。",
].join("\n");

const THEME_COMMENT_PROMPT = [
  "你是加密货币主题行情点评编辑，输出中文点评。规则：",
  "1. 只能使用输入 JSON 中出现的数字与事实，禁止编造任何数据、新闻或涨跌原因。",
  "2. 输出 2~3 句话，不加小标题、不用 markdown 符号。",
  "3. 内容覆盖：主题整体表现（等权涨跌）、表现最强与最弱的成分币、成分间分化程度。",
  "4. 不得输出任何投资建议或买卖建议。",
].join("\n");

/** 单次 chat/completions 调用（非流式） */
async function chatCompletion(
  config: LlmConfig,
  system: string,
  user: string,
): Promise<string> {
  const response = await fetch(config.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.3,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `LLM 接口返回 ${response.status}${text ? `：${text.slice(0, 300)}` : ""}`,
    );
  }
  const data: unknown = await response.json().catch(() => null);
  const content = (
    data as { choices?: Array<{ message?: { content?: unknown } }> } | null
  )?.choices?.[0]?.message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("LLM 未返回内容");
  }
  return content.trim();
}

/**
 * 流式 chat/completions（SSE）：delta 增量回调拼接全文，返回最终文本。
 * reasoning 模型的思考增量（reasoning_content）不进正文。
 */
async function chatCompletionStream(
  config: LlmConfig,
  system: string,
  user: string,
  onDelta: (full: string) => void,
): Promise<string> {
  const response = await fetch(config.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.model,
      temperature: 0.3,
      stream: true,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `LLM 接口返回 ${response.status}${text ? `：${text.slice(0, 300)}` : ""}`,
    );
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("当前浏览器不支持流式读取");

  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    // SSE 事件按空行分隔；末尾残包留到下一轮拼接
    const events = buffer.split("\n\n");
    buffer = events.pop() ?? "";
    for (const event of events) {
      for (const rawLine of event.split("\n")) {
        const line = rawLine.replace(/\r$/, "");
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const json = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: unknown } }>;
          };
          const delta = json.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta) {
            full += delta;
            onDelta(full);
          }
        } catch {
          // 网关分片可能拆开 JSON，残缺事件忽略
        }
      }
    }
  }
  if (!full.trim()) throw new Error("LLM 未返回内容");
  return full.trim();
}

/** 生成市场 AI 摘要（流式输出，onDelta 逐字回调增量全文） */
export async function requestBriefing(
  config: LlmConfig,
  digest: unknown,
  onDelta: (full: string) => void = () => {},
): Promise<string> {
  return chatCompletionStream(
    config,
    DIGEST_PROMPT,
    `以下是某交易所与公开市场的真实行情数据汇总（generated_at 为数据截至时间）：\n${JSON.stringify(digest, null, 2)}\n请按规则生成市场 AI 摘要。`,
    onDelta,
  );
}

/** 主题 AI 点评（短文本，非流式） */
export async function requestThemeComment(
  config: LlmConfig,
  theme: {
    name: string;
    changePct: string | null;
    coins: Array<{ symbol: string; price: string | null; changePct: string | null }>;
  },
): Promise<string> {
  return chatCompletion(
    config,
    THEME_COMMENT_PROMPT,
    `以下是某主题生态的真实行情数据：\n${JSON.stringify(theme, null, 2)}\n请按规则生成主题点评。`,
  );
}

const NUMBER_RE = /\d+(?:\.\d+)?/g;
/** 千分位形态数字（"61,000" / "1,200,398.99"），先提取合并逗号再走普通数字 */
const THOUSANDS_RE = /\d{1,3}(?:,\d{3})+(?:\.\d+)?/g;
/** 中文数量级数字（"350.9 亿" / "1.79 万亿" / "6,000 万"），按单位折算为绝对数值 */
const CN_UNIT_RE = /(\d+(?:\.\d+)?)\s*(万亿|亿|万)/g;

/** 从文本提取数字 token：千分位数字合并逗号，避免 "61,000" 被拆成 61 与 000 */
function extractNumbers(text: string): string[] {
  const thousands = [...text.matchAll(THOUSANDS_RE)].map((match) =>
    (match[0] ?? "").replaceAll(",", ""),
  );
  const rest = text.replace(THOUSANDS_RE, " ");
  const plain = rest.match(NUMBER_RE) ?? [];
  return [...thousands, ...plain];
}

/** 提取「亿 / 万亿 / 万」数量级数字并折算为绝对数值字符串（供涨跌额换算表述校验） */
function extractCnUnitNumbers(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(CN_UNIT_RE)) {
    const value = Number(match[1]);
    const unit = match[2] ?? "";
    const factor = unit === "万亿" ? 1e12 : unit === "亿" ? 1e8 : 1e4;
    if (Number.isFinite(value) && value !== 0) out.push(String(value * factor));
  }
  return out;
}

/**
 * 数字一致性校验（防幻觉）：摘要中出现的每个数字都应能在源数据 JSON 中找到。
 * 匹配规则：数值容差 0.5% 内视为同一数字（允许 LLM 四舍五入），数量级不同的
 * 数字（如 6,100 vs 61,000）不再因前缀相似而漏报。返回未命中的数字列表。
 */
export function verifyReportNumbers(report: string, source: unknown): string[] {
  const known = extractNumbers(JSON.stringify(source)).map(Number);
  const suspicious = new Set<string>();
  for (const num of [...extractNumbers(report), ...extractCnUnitNumbers(report)]) {
    // 一两位纯整数多为序号/时间等修饰数字，跳过校验避免误报
    if (/^\d{1,2}$/.test(num)) continue;
    const value = Number(num);
    let hit = false;
    for (const knownValue of known) {
      const max = Math.max(Math.abs(value), Math.abs(knownValue));
      if (max === 0 || Math.abs(value - knownValue) / max <= 0.005) {
        hit = true;
        break;
      }
    }
    if (!hit) suspicious.add(num);
  }
  return [...suspicious];
}

/** 摘要分行：按「【节名】内容」格式拆出节名与正文 */
export function parseBriefingSections(
  report: string,
): Array<{ title: string; body: string }> {
  return report
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/^【(.+?)】\s*(.*)$/);
      return match
        ? { title: match[1] ?? "", body: match[2] ?? "" }
        : { title: "", body: line };
    });
}

/**
 * 摘要正文分词：把可下钻的币种符号（BTC、BTCUSDT 等）切分为 token 片段，
 * 供渲染层把符号渲染成可点击元素（不使用 v-html，规避 XSS）。
 */
export function tokenizeSectionBody(
  body: string,
  tokens: Set<string>,
): Array<{ text: string; token: string | null }> {
  if (!tokens.size) return [{ text: body, token: null }];
  const pattern = new RegExp(
    `(${[...tokens]
      .sort((a, b) => b.length - a.length)
      .map((token) => token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("|")})`,
    "g",
  );
  return body
    .split(pattern)
    .filter((part) => part !== "")
    .map((part) => ({ text: part, token: tokens.has(part) ? part : null }));
}
