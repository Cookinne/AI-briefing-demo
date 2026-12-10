<template>
  <div class="fng-gauge">
    <!-- 数值行：数字 + 弧表横排，左对齐与概览条其他项节奏一致 -->
    <div class="fng-gauge__main">
      <div class="fng-gauge__stats">
        <span
          class="fng-gauge__value"
          :style="{ color: value == null ? undefined : zoneColor }"
        >{{ displayValue ?? "--" }}</span>
        <span
          v-if="labelZh || deltaText"
          class="fng-gauge__sub"
        >
          <span
            class="fng-gauge__dot"
            :style="{ background: zoneColor }"
          />
          <span
            v-if="labelZh"
            class="fng-gauge__label"
          >{{ labelZh }}</span>
          <span
            v-if="deltaText"
            class="fng-gauge__delta"
            :class="deltaClass"
          >{{ deltaText }}</span>
        </span>
      </div>

      <!-- 弧表：指针 + 三段情绪色带（几何：圆心 (60,58)，半径 46） -->
      <div class="fng-gauge__dial">
        <svg
          class="fng-gauge__svg"
          viewBox="0 0 120 66"
          aria-hidden="true"
        >
          <path
            class="fng-gauge__band"
            d="M 14 58 A 46 46 0 0 1 27.47 25.47"
            stroke="var(--red-900)"
          />
          <path
            class="fng-gauge__band"
            d="M 27.47 25.47 A 46 46 0 0 1 67.20 12.57"
            stroke="var(--warning-500)"
          />
          <path
            class="fng-gauge__band"
            d="M 67.20 12.57 A 46 46 0 0 1 106 58"
            stroke="var(--green-900)"
          />
          <circle
            class="fng-gauge__seg-dot"
            cx="27.47"
            cy="25.47"
            r="2.5"
          />
          <circle
            class="fng-gauge__seg-dot"
            cx="67.20"
            cy="12.57"
            r="2.5"
          />
          <g
            v-if="value != null"
            class="fng-gauge__needle"
            :style="needleStyle"
          >
            <line
              x1="60"
              y1="58"
              x2="92"
              y2="58"
              stroke="var(--fg-primary)"
              stroke-width="2.5"
            />
            <line
              x1="52"
              y1="58"
              x2="60"
              y2="58"
              stroke="var(--fg-primary)"
              stroke-width="4"
            />
          </g>
          <circle
            v-if="value != null"
            class="fng-gauge__hub"
            cx="60"
            cy="58"
            r="4"
          />
        </svg>
      </div>
    </div>

    <div
      v-if="history && history.length >= 2"
      class="fng-gauge__trend"
    >
      <div class="fng-gauge__trend-head">
        近 30 天 · 低 {{ seriesMin }} · 高 {{ seriesMax }} · 现值 {{ seriesLast }}
      </div>
      <BriefingSparkline
        :data="history"
        :direction="historyDirection"
        :height="22"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";

import BriefingSparkline from "./briefing-sparkline.vue";

const props = defineProps<{
  /** 恐贪指数 0~100（null 为加载中/失败） */
  value: number | null;
  /** 前一日值（较昨日变化展示用，无数据省略） */
  prevValue?: number | null;
  /** 中文情绪标签（极度恐惧 / 中性 / 极度贪婪…） */
  labelZh: string;
  /** 近 30 天历史序列（旧→新，无数据为空数组） */
  history?: number[];
}>();

// ---- 数值滚动动画：目标值变化时 rAF 缓动补间 ----

const displayValue = ref<number | null>(props.value);
let rafId = 0;

watch(
  () => props.value,
  (target) => {
    window.cancelAnimationFrame(rafId);
    if (target == null) {
      displayValue.value = null;
      return;
    }
    const from = displayValue.value ?? 0;
    if (from === target) {
      displayValue.value = target;
      return;
    }
    const started = performance.now();
    const DURATION = 700;
    const step = (now: number) => {
      const progress = Math.min(1, (now - started) / DURATION);
      // easeOutCubic
      const eased = 1 - (1 - progress) ** 3;
      displayValue.value = Math.round(from + (target - from) * eased);
      if (progress < 1) rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
  },
  { immediate: true },
);

onBeforeUnmount(() => window.cancelAnimationFrame(rafId));

// ---- 指针角度：0（恐惧）指左 → rotate(-180deg)；100（贪婪）指右 → rotate(0deg) ----

const needleStyle = computed(() => ({
  transform: `rotate(${(props.value ?? 0) / 100 * 180 - 180}deg)`,
}));

// ---- 情绪分区配色 ----

const zoneColor = computed(() => {
  const value = props.value;
  if (value == null) return "var(--fg-quaternary)";
  if (value <= 25) return "var(--red-900)";
  if (value <= 54) return "var(--warning-500)";
  if (value <= 74) return "var(--success-500)";
  return "var(--green-900)";
});

// ---- 较昨日变化 ----

const deltaText = computed(() => {
  if (props.value == null || props.prevValue == null) return "";
  const delta = props.value - props.prevValue;
  if (delta === 0) return "较昨日持平";
  return `较昨日 ${delta > 0 ? "+" : ""}${delta}`;
});

const deltaClass = computed(() => {
  if (props.value == null || props.prevValue == null) return "";
  const delta = props.value - props.prevValue;
  return delta > 0 ? "fng-gauge__delta--up" : delta < 0 ? "fng-gauge__delta--down" : "";
});

// ---- 30 天走势摘要 ----

const series = computed(() => props.history ?? []);

const seriesMin = computed(() =>
  series.value.length ? Math.min(...series.value) : "--",
);

const seriesMax = computed(() =>
  series.value.length ? Math.max(...series.value) : "--",
);

const seriesLast = computed(() =>
  series.value.length ? (series.value[series.value.length - 1] ?? "--") : "--",
);

const historyDirection = computed<"up" | "down" | "flat">(() => {
  if (series.value.length < 2) return "flat";
  const delta = (series.value[series.value.length - 1] ?? 0) - (series.value[0] ?? 0);
  if (delta === 0) return "flat";
  return delta > 0 ? "up" : "down";
});
</script>

<style scoped lang="scss">
.fng-gauge {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

// 数值行：数字靠左、弧表紧随，与概览条其他项左对齐节奏一致
.fng-gauge__main {
  display: flex;
  align-items: center;
  gap: var(--spacing-3-5);
}

.fng-gauge__stats {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-1);
  min-width: 0;
}

.fng-gauge__value {
  font-size: 28px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.05;
  color: var(--fg-primary);
}

.fng-gauge__sub {
  display: flex;
  align-items: center;
  gap: var(--spacing-1-5);
}

// 情绪色圆点：与数字颜色呼应，替代文字色标的视觉锚点
.fng-gauge__dot {
  flex-shrink: 0;
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.fng-gauge__label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-secondary);
}

.fng-gauge__delta {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--fg-quaternary);

  &--up {
    color: var(--fg-success);
  }

  &--down {
    color: var(--fg-error);
  }
}

.fng-gauge__dial {
  flex-shrink: 0;
  width: 84px;
}

.fng-gauge__svg {
  display: block;
  width: 100%;
}

.fng-gauge__band {
  fill: none;
  stroke-width: 11;
  stroke-linecap: round;
  opacity: 0.55;
}

.fng-gauge__seg-dot {
  fill: var(--bg-surface);
  opacity: 0.9;
}

.fng-gauge__needle {
  transform-box: view-box;
  transform-origin: 60px 58px;
  transition: transform 0.8s cubic-bezier(0.22, 1, 0.36, 1);
}

.fng-gauge__hub {
  fill: var(--fg-primary);
  stroke: var(--bg-surface);
  stroke-width: 2;
}

.fng-gauge__trend {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
}

.fng-gauge__trend-head {
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: var(--fg-quaternary);
}
</style>
