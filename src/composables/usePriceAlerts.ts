import { ref } from "vue";

/**
 * 价格提醒规则：localStorage 持久化，触发一次后自动移除
 * 检测由页面组件驱动（行情 tick 到达时调用 checkTicker），触发动作
 * （toast / 系统通知）由调用方传入，本模块不耦合 UI
 */
const STORAGE_KEY = "briefing:price-alerts";

export interface PriceAlert {
  id: number;
  /** 站内基础币符号（大写，如 BTC） */
  base: string;
  /** 目标价（USD 口径按站内计价币） */
  target: number;
  /** 触发方向：above 涨破 / below 跌破 */
  direction: "above" | "below";
  createdAt: number;
}

function readStored(): PriceAlert[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PriceAlert =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as PriceAlert).base === "string" &&
        Number.isFinite(Number((item as PriceAlert).target)) &&
        ((item as PriceAlert).direction === "above" ||
          (item as PriceAlert).direction === "below"),
    );
  } catch {
    return [];
  }
}

const alerts = ref<PriceAlert[]>(readStored());

let seq = 0;

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(alerts.value));
  } catch {
    // 存储不可用时静默，仅当前会话内生效
  }
}

function add(base: string, target: number, direction: PriceAlert["direction"]) {
  alerts.value = [
    ...alerts.value,
    { id: Date.now() + ++seq, base, target, direction, createdAt: Date.now() },
  ];
  persist();
}

function remove(id: number) {
  alerts.value = alerts.value.filter((alert) => alert.id !== id);
  persist();
}

/**
 * 行情 tick 驱动的阈值检测：命中规则时移除并返回命中的规则列表（供触发通知）
 * @param priceOf base 符号 → 最新价（无行情返回 null，跳过检测）
 */
function checkTickers(
  priceOf: (base: string) => number | null,
): PriceAlert[] {
  if (!alerts.value.length) return [];
  const hit: PriceAlert[] = [];
  const rest: PriceAlert[] = [];
  for (const alert of alerts.value) {
    const price = priceOf(alert.base);
    if (price == null) {
      rest.push(alert);
      continue;
    }
    const matched =
      alert.direction === "above" ? price >= alert.target : price <= alert.target;
    if (matched) hit.push(alert);
    else rest.push(alert);
  }
  if (hit.length) {
    alerts.value = rest;
    persist();
  }
  return hit;
}

export function usePriceAlerts() {
  return { alerts, add, remove, checkTickers };
}
