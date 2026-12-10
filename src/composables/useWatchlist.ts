import { ref } from "vue";

/**
 * 自选关注列表：localStorage 持久化（存站内 base 符号数组，如 ["BTC","SOL"]）
 * 模块级单例：跨组件共享同一份状态
 */
const STORAGE_KEY = "briefing:watchlist";

function readStored(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

const bases = ref<Set<string>>(new Set(readStored()));

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...bases.value]));
  } catch {
    // 存储不可用时静默，仅当前会话内生效
  }
}

function has(base: string): boolean {
  return bases.value.has(base);
}

function toggle(base: string) {
  const next = new Set(bases.value);
  if (next.has(base)) {
    next.delete(base);
  } else {
    next.add(base);
  }
  bases.value = next;
  persist();
}

function remove(base: string) {
  const next = new Set(bases.value);
  next.delete(base);
  bases.value = next;
  persist();
}

export function useWatchlist() {
  return { bases, has, toggle, remove };
}
