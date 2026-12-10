<template>
  <Teleport to="body">
    <Transition name="palette">
      <div
        v-if="modelValue"
        class="palette"
        @click.self="close"
      >
        <div class="palette__panel">
          <div class="palette__search">
            <SvgIcon
              name="search"
              size="15"
            />
            <input
              ref="inputRef"
              v-model="query"
              type="text"
              class="palette__input"
              placeholder="搜索币种 / 主题 / 操作…"
              @keydown="onKeydown"
            >
            <kbd class="palette__kbd">Esc</kbd>
          </div>

          <div class="palette__list">
            <template v-if="filteredGroups.length">
              <template
                v-for="group in filteredGroups"
                :key="group.name"
              >
                <p class="palette__group">{{ group.name }}</p>
                <button
                  v-for="item in group.items"
                  :key="item.id"
                  type="button"
                  class="palette__item"
                  :class="{ 'palette__item--active': item.id === activeId }"
                  @mouseenter="setActiveId(item.id)"
                  @click="run(item)"
                >
                  <span class="palette__item-icon">
                    <SvgIcon
                      :name="item.icon"
                      size="14"
                    />
                  </span>
                  <span class="palette__item-label">{{ item.label }}</span>
                  <span
                    v-if="item.detail"
                    class="palette__item-detail"
                  >{{ item.detail }}</span>
                  <span
                    v-if="item.starred !== undefined"
                    class="palette__item-star"
                    :class="{ 'palette__item-star--on': item.starred }"
                    title="切换关注"
                    @click.stop="toggleWatchlist(item.base!)"
                  >
                    <SvgIcon
                      name="star"
                      size="13"
                    />
                  </span>
                  <SvgIcon
                    name="arrow-up-right"
                    size="12"
                    class="palette__item-arrow"
                  />
                </button>
              </template>
            </template>
            <p
              v-else
              class="palette__empty"
            >
              无匹配结果
            </p>
          </div>

          <div class="palette__foot">
            <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
            <span><kbd>Enter</kbd> 执行</span>
            <span><kbd>Esc</kbd> 关闭</span>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";

import SvgIcon from "@/components/ui/svg-icon/index.vue";
import { useWatchlist } from "@/composables/useWatchlist";
import type { MarketTicker } from "@/stores/ws";

import type { ThemeOverview } from "../market-data";

defineOptions({ name: "CommandPalette" });

const props = defineProps<{
  modelValue: boolean;
  /** 站内实时 ticker map */
  tickers: Map<string, MarketTicker>;
  /** 站内可跳现货的 base 集合（大写） */
  jumpable: Set<string>;
  /** 主题生态概览（打开主题抽屉用） */
  themes: ThemeOverview[];
  /** 当前是否暗色（切换动作文案用） */
  isDark: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  action: [action: PaletteAction];
}>();

export interface PaletteAction {
  type:
    | "refresh"
    | "generate"
    | "toggle-theme"
    | "settings"
    | "theme"
    | "jump"
    | "alerts"
    | "layout";
  /** theme 动作为主题名；jump 动作为 base 符号；layout 动作为 classic / custom */
  payload?: string;
}

const { has, toggle: toggleWatchlist } = useWatchlist();

const query = ref("");
const inputRef = ref<HTMLInputElement | null>(null);
const activeIndex = ref(0);
const activeId = ref("");

function close() {
  emit("update:modelValue", false);
}

// 打开时聚焦并重置搜索
watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return;
    query.value = "";
    activeIndex.value = 0;
    await nextTick();
    inputRef.value?.focus();
  },
);

// ---- 结果项构建 ----

type PaletteIcon =
  | "zap"
  | "sparkles"
  | "sun"
  | "moon"
  | "activity"
  | "bell"
  | "flame"
  | "arrow-up-right"
  | "grip";

interface PaletteItem {
  id: string;
  group: string;
  icon: PaletteIcon;
  label: string;
  detail?: string;
  base?: string;
  starred?: boolean;
  keepOpen?: boolean;
  run: () => void;
}

interface PaletteGroup {
  name: string;
  items: PaletteItem[];
}

const actionItems = computed<PaletteItem[]>(() => [
  {
    id: "act-refresh",
    group: "操作",
    icon: "zap",
    label: "刷新全部数据",
    detail: "重新拉取行情与外部数据源",
    run: () => emit("action", { type: "refresh" }),
  },
  {
    id: "act-generate",
    group: "操作",
    icon: "sparkles",
    label: "生成 AI 市场摘要",
    detail: "基于当前真实行情流式输出",
    run: () => emit("action", { type: "generate" }),
  },
  {
    id: "act-theme",
    group: "操作",
    icon: props.isDark ? "sun" : "moon",
    label: props.isDark ? "切换为日间模式" : "切换为夜间模式",
    detail: "黑白配色即时切换",
    run: () => emit("action", { type: "toggle-theme" }),
  },
  {
    id: "act-settings",
    group: "操作",
    icon: "activity",
    label: "打开 AI 设置",
    detail: "接口地址 / 模型 / API Key",
    run: () => emit("action", { type: "settings" }),
  },
  {
    id: "act-layout-classic",
    group: "操作",
    icon: "grip",
    label: "恢复经典布局",
    detail: "还原默认模块排布（自定义排列保留）",
    run: () => emit("action", { type: "layout", payload: "classic" }),
  },
  {
    id: "act-layout-custom",
    group: "操作",
    icon: "grip",
    label: "进入自定义布局",
    detail: "拖拽调整模块位置，自动保存",
    run: () => emit("action", { type: "layout", payload: "custom" }),
  },
  {
    id: "act-alerts",
    group: "操作",
    icon: "bell",
    label: "管理价格提醒",
    detail: "到价通知规则",
    run: () => emit("action", { type: "alerts" }),
  },
]);

const themeItems = computed<PaletteItem[]>(() =>
  props.themes.map((theme) => ({
    id: `theme-${theme.name}`,
    group: "主题生态",
    icon: "flame",
    label: theme.name,
    detail: theme.changePct ? `等权 24h ${theme.changePct}` : theme.coinsDesc,
    run: () => emit("action", { type: "theme", payload: theme.name }),
  })),
);

const coinItems = computed<PaletteItem[]>(() => {
  const rows = [...props.tickers.values()]
    .filter((tick) => tick.symbol.endsWith("usdt") && tick.close)
    .map((tick) => {
      const base = tick.symbol.slice(0, -4).toUpperCase();
      return {
        base,
        close: tick.close,
        watchlisted: has(base),
      };
    })
    .sort((a, b) => a.base.localeCompare(b.base))
    .slice(0, 200);
  return rows.map((row) => ({
    id: `coin-${row.base}`,
    group: "币种",
    icon: "arrow-up-right",
    label: `${row.base}/USDT`,
    detail: `现价 ${row.close}`,
    base: row.base,
    starred: row.watchlisted,
    run: () => emit("action", { type: "jump", payload: row.base }),
  }));
});

/** query 过滤：动作/主题按 label 与 detail，币种按 base */
const filteredGroups = computed<PaletteGroup[]>(() => {
  const q = query.value.trim().toLowerCase();
  const match = (item: PaletteItem) =>
    !q ||
    item.label.toLowerCase().includes(q) ||
    (item.detail ?? "").toLowerCase().includes(q) ||
    (item.base ?? "").toLowerCase().includes(q);
  const groups: PaletteGroup[] = [];
  for (const [name, items] of [
    ["操作", actionItems.value],
    ["主题生态", themeItems.value],
    ["币种", coinItems.value],
  ] as const) {
    const hit = items.filter(match).slice(0, name === "币种" ? 12 : 8);
    if (hit.length) groups.push({ name, items: hit });
  }
  return groups;
});

const flatItems = computed(() => filteredGroups.value.flatMap((group) => group.items));

// 过滤结果变化时重置高亮到首项
watch(flatItems, (items) => {
  activeIndex.value = 0;
  activeId.value = items[0]?.id ?? "";
});

/** 同步高亮（键盘导航更新 index，hover 直接按 id） */
function setActive(index: number) {
  activeIndex.value = index;
  activeId.value = flatItems.value[index]?.id ?? "";
}

function setActiveId(id: string) {
  activeId.value = id;
  activeIndex.value = flatItems.value.findIndex((row) => row.id === id);
}

// ---- 键盘导航 ----

function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.preventDefault();
    close();
    return;
  }
  if (event.key === "ArrowDown") {
    event.preventDefault();
    if (flatItems.value.length) {
      setActive((activeIndex.value + 1) % flatItems.value.length);
    }
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    const length = flatItems.value.length;
    if (length) setActive((activeIndex.value - 1 + length) % length);
    return;
  }
  if (event.key === "Enter") {
    event.preventDefault();
    const item = flatItems.value.find((row) => row.id === activeId.value);
    if (item) run(item);
  }
}

function run(item: PaletteItem) {
  item.run();
  if (!item.keepOpen) close();
}
</script>

<style scoped lang="scss">
.palette {
  position: fixed;
  z-index: 3500;
  inset: 0;
  display: flex;
  justify-content: center;
  padding: 12vh var(--spacing-4) var(--spacing-4);
  background: color-mix(in srgb, var(--black-base) 45%, transparent);
  backdrop-filter: blur(6px);
}

.palette__panel {
  display: flex;
  flex-direction: column;
  width: min(560px, 100%);
  max-height: 60vh;
  overflow: hidden;
  background: color-mix(in srgb, var(--bg-surface-pop) 92%, transparent);
  border: 1px solid var(--border-secondary);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-overlay);
  backdrop-filter: blur(20px);
}

.palette__search {
  display: flex;
  align-items: center;
  gap: var(--spacing-2-5);
  padding: var(--spacing-3) var(--spacing-4);
  color: var(--fg-tertiary);
  border-bottom: 1px solid var(--border-tertiary);
}

.palette__input {
  flex: 1;
  min-width: 0;
  font-size: var(--font-size-text-md);
  color: var(--fg-primary);
  background: none;
  border: none;
  outline: none;

  &::placeholder {
    color: var(--fg-placeholder);
  }
}

.palette__kbd {
  padding: 2px 6px;
  font-family: inherit;
  font-size: 10px;
  color: var(--fg-tertiary);
  background: var(--bg-tertiary);
  border: 1px solid var(--border-secondary);
  border-radius: var(--radius-xxs);
}

.palette__list {
  flex: 1;
  min-height: 0;
  padding: var(--spacing-2);
  overflow-y: auto;
}

.palette__group {
  padding: var(--spacing-2) var(--spacing-3) var(--spacing-1);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--fg-quaternary);
  text-transform: uppercase;
}

.palette__item {
  display: flex;
  align-items: center;
  gap: var(--spacing-2-5);
  width: 100%;
  padding: var(--spacing-2) var(--spacing-3);
  border: none;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: background 0.12s ease;
}

.palette__item--active {
  background: var(--bg-selected);

  .palette__item-label {
    color: var(--fg-brand);
  }
}

.palette__item-icon {
  display: flex;
  flex-shrink: 0;
  color: var(--fg-tertiary);
}

.palette__item-label {
  flex-shrink: 0;
  font-size: var(--font-size-text-sm);
  color: var(--fg-primary);
}

.palette__item-detail {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.palette__item-star {
  display: flex;
  flex-shrink: 0;
  color: var(--fg-disabled);
  transition:
    color 0.15s ease,
    transform 0.15s ease;

  &--on {
    color: var(--fg-warning);
  }

  &:hover {
    transform: scale(1.2);
  }
}

.palette__item-arrow {
  flex-shrink: 0;
  color: var(--fg-quaternary);
  opacity: 0;
  transition: opacity 0.12s ease;

  .palette__item--active & {
    opacity: 1;
  }
}

.palette__empty {
  padding: var(--spacing-6) 0;
  font-size: var(--font-size-text-sm);
  color: var(--fg-tertiary);
  text-align: center;
}

.palette__foot {
  display: flex;
  gap: var(--spacing-4);
  padding: var(--spacing-2-5) var(--spacing-4);
  font-size: 10px;
  color: var(--fg-quaternary);
  border-top: 1px solid var(--border-tertiary);

  kbd {
    padding: 1px 5px;
    margin-right: var(--spacing-1);
    font-family: inherit;
    background: var(--bg-tertiary);
    border: 1px solid var(--border-secondary);
    border-radius: var(--radius-xxs);
  }
}

// 进出动画：缩放 + 渐隐
.palette-enter-active,
.palette-leave-active {
  transition: opacity 0.2s ease;

  .palette__panel {
    transition:
      opacity 0.2s ease,
      transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
  }
}

.palette-enter-from,
.palette-leave-to {
  opacity: 0;

  .palette__panel {
    opacity: 0;
    transform: scale(0.96) translateY(-8px);
  }
}
</style>
