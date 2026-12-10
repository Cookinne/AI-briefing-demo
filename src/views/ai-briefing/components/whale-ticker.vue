<template>
  <section
    class="whale-ticker"
    @mouseenter="paused = true"
    @mouseleave="paused = false"
  >
    <div class="whale-ticker__label">
      <span class="whale-ticker__dot" />
      大额动向
    </div>
    <button
      type="button"
      class="whale-ticker__nav"
      :disabled="!events.length"
      aria-label="上一条"
      @click="step(-1)"
    >
      <SvgIcon
        name="chevron-left"
        size="14"
      />
    </button>
    <div class="whale-ticker__viewport">
      <Transition
        :name="direction > 0 ? 'whale-ticker__slide' : 'whale-ticker__slide-back'"
        mode="out-in"
      >
        <button
          v-if="current"
          :key="current.id"
          type="button"
          class="whale-ticker__item"
          @click="emit('select', current)"
        >
          <span
            class="whale-ticker__tag"
            :class="tagClass(current)"
          >{{ tagText(current) }}</span>
          <span
            class="whale-ticker__usd"
            :class="usdClass(current)"
          >${{ formatCompact(current.usd) }}</span>
          <CoinIcon
            v-if="current.symbol"
            :symbol="current.symbol"
            size="14"
          />
          <span class="whale-ticker__symbol">{{ current.symbol || "--" }}</span>
          <span class="whale-ticker__path">{{ current.path }}</span>
          <span class="whale-ticker__time">{{ timeAgo(current.ts) }}</span>
        </button>
        <div
          v-else
          key="empty"
          class="whale-ticker__item whale-ticker__item--empty"
        >
          监听链上大额动向中…
        </div>
      </Transition>
    </div>
    <button
      type="button"
      class="whale-ticker__nav"
      :disabled="!events.length"
      aria-label="下一条"
      @click="step(1)"
    >
      <SvgIcon
        name="chevron-right"
        size="14"
      />
    </button>
    <span
      v-if="events.length"
      class="whale-ticker__count"
    >{{ index + 1 }}/{{ events.length }}</span>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";

import CoinIcon from "@/components/ui/coin-icon/index.vue";
import SvgIcon from "@/components/ui/svg-icon/index.vue";

import { formatCompact } from "../market-data";
import type { WhaleEvent } from "../whale-feed";

defineOptions({ name: "WhaleTicker" });

const props = defineProps<{
  events: WhaleEvent[];
}>();

const emit = defineEmits<{
  select: [event: WhaleEvent];
}>();

/** 轮播当前下标：新事件进入队列时跳回最新一条 */
const index = ref(0);
const paused = ref(false);
/** 切换方向：前进正向动画，手动回看时反向 */
const direction = ref(1);

watch(
  () => props.events.length,
  (length, prev) => {
    if (length > prev) {
      index.value = 0;
      direction.value = 1;
    }
  },
);

const current = computed(() => props.events[index.value] ?? null);

const SLIDE_MS = 8000;
let slideTimer = 0;

function restartSlide() {
  window.clearInterval(slideTimer);
  slideTimer = window.setInterval(() => {
    if (paused.value || props.events.length < 2) return;
    step(1);
  }, SLIDE_MS);
}

/** 手动/自动切换：wrap 循环并重置计时，方向决定动画走向 */
function step(delta: number) {
  const length = props.events.length;
  if (!length) return;
  direction.value = delta > 0 ? 1 : -1;
  index.value = (index.value + delta + length) % length;
  restartSlide();
}
restartSlide();

// ---- 相对时间（分钟级刷新） ----

const now = ref(Date.now());
const nowTimer = window.setInterval(() => (now.value = Date.now()), 30_000);

function timeAgo(ts: number): string {
  const seconds = Math.max(0, Math.floor((now.value - ts) / 1000));
  if (seconds < 60) return "刚刚";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
}

// ---- 类型徽标与染色 ----

const KIND_LABELS: Record<WhaleEvent["kind"], string> = {
  liquidation: "爆仓",
  transfer: "转账",
  mint: "铸造",
  burn: "销毁",
};

function tagText(event: WhaleEvent): string {
  return KIND_LABELS[event.kind];
}

/** 爆仓按方向红绿（多头爆仓利空红 / 空头爆仓利多绿），其余中性蓝 */
function tagClass(event: WhaleEvent): string {
  if (event.kind === "liquidation") {
    return event.side === "short"
      ? "whale-ticker__tag--up"
      : "whale-ticker__tag--down";
  }
  if (event.kind === "mint" || event.kind === "burn") {
    return "whale-ticker__tag--info";
  }
  return "";
}

function usdClass(event: WhaleEvent): string {
  if (event.kind !== "liquidation") return "";
  return event.side === "short"
    ? "whale-ticker__usd--up"
    : "whale-ticker__usd--down";
}

onBeforeUnmount(() => {
  window.clearInterval(slideTimer);
  window.clearInterval(nowTimer);
});
</script>

<style scoped lang="scss">
.whale-ticker {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  padding: var(--spacing-2) var(--spacing-4);
  background: var(--bg-surface);
  border: 1px solid var(--border-tertiary);
  border-radius: var(--radius-lg);
  font-variant-numeric: tabular-nums;
}

.whale-ticker__label {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  flex-shrink: 0;
  font-size: var(--font-size-text-xs);
  font-weight: 600;
  color: var(--fg-secondary);
}

// 呼吸红点：表示监听进行中
.whale-ticker__dot {
  width: 6px;
  height: 6px;
  background: var(--fg-error);
  border-radius: 50%;
  animation: whale-ticker__pulse 2s ease-in-out infinite;
}

@keyframes whale-ticker__pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.3;
  }
}

.whale-ticker__nav {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 22px;
  height: 22px;
  color: var(--fg-quaternary);
  background: transparent;
  border: none;
  border-radius: var(--radius-xs);
  cursor: pointer;

  &:hover:not(:disabled) {
    color: var(--fg-primary);
    background: var(--bg-tertiary);
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.4;
  }
}

.whale-ticker__viewport {
  min-width: 0;
  flex: 1;
  height: 20px;
  overflow: hidden;
}

.whale-ticker__item {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  width: 100%;
  min-width: 0;
  height: 20px;
  padding: 0;
  font-size: var(--font-size-text-xs);
  text-align: left;
  background: transparent;
  border: none;
  cursor: pointer;
}

.whale-ticker__item--empty {
  color: var(--fg-tertiary);
}

.whale-ticker__tag {
  flex-shrink: 0;
  padding: 0 var(--spacing-2);
  color: var(--fg-secondary);
  background: var(--bg-tertiary);
  border-radius: var(--radius-xs);
}

.whale-ticker__tag--up {
  color: var(--fg-success);
  background: var(--bg-success-subtle);
}

.whale-ticker__tag--down {
  color: var(--fg-error);
  background: var(--bg-error-subtle);
}

.whale-ticker__tag--info {
  color: var(--fg-brand);
  background: var(--bg-info);
}

.whale-ticker__usd {
  flex-shrink: 0;
  font-weight: 600;
  color: var(--fg-primary);
}

.whale-ticker__usd--up {
  color: var(--fg-success);
}

.whale-ticker__usd--down {
  color: var(--fg-error);
}

.whale-ticker__symbol {
  flex-shrink: 0;
  color: var(--fg-primary);
}

.whale-ticker__path {
  min-width: 0;
  overflow: hidden;
  color: var(--fg-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.whale-ticker__time {
  flex-shrink: 0;
  color: var(--fg-quaternary);
}

.whale-ticker__count {
  flex-shrink: 0;
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

// 轮播切换：前进上滑、回看下滑
.whale-ticker__slide-enter-active,
.whale-ticker__slide-leave-active,
.whale-ticker__slide-back-enter-active,
.whale-ticker__slide-back-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.3s ease;
}

.whale-ticker__slide-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.whale-ticker__slide-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}

.whale-ticker__slide-back-enter-from {
  opacity: 0;
  transform: translateY(-8px);
}

.whale-ticker__slide-back-leave-to {
  opacity: 0;
  transform: translateY(8px);
}
</style>
