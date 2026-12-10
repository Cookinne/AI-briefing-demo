<template>
  <BitvDrawer
    :model-value="modelValue"
    :title="theme?.name ?? ''"
    direction="rtl"
    size="420px"
    rounded
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div
      v-if="theme"
      class="theme-drawer"
    >
      <!-- 主题整体表现 -->
      <div class="theme-drawer__stat">
        <div class="theme-drawer__stat-item">
          <span class="theme-drawer__stat-label">等权 24h 涨跌</span>
          <span
            class="theme-drawer__stat-value"
            :class="chgClass(theme.changePct)"
          >{{ theme.changePct ?? "--" }}</span>
        </div>
        <div class="theme-drawer__stat-item">
          <span class="theme-drawer__stat-label">7 天走势</span>
          <span
            class="theme-drawer__stat-value"
            :class="chgClass(trend?.changePct ?? null)"
          >{{ trend?.changePct ?? "--" }}</span>
        </div>
      </div>

      <!-- 7 天归一化走势 -->
      <div class="theme-drawer__section">
        <h3 class="theme-drawer__section-title">近 7 天走势（成分币归一化平均）</h3>
        <div
          v-if="trendLoading"
          class="theme-drawer__skeleton theme-drawer__skeleton--chart"
        />
        <p
          v-else-if="trendError"
          class="theme-drawer__error"
        >{{ trendError }}</p>
        <BriefingSparkline
          v-else-if="trend"
          :data="trend.series"
          :direction="trendDirection"
          :height="72"
        />
      </div>

      <!-- 成分币全表 -->
      <div class="theme-drawer__section">
        <h3 class="theme-drawer__section-title">成分币行情</h3>
        <div class="theme-drawer__table">
          <div class="theme-drawer__table-head">
            <span>币种</span>
            <span class="theme-drawer__num">最新价</span>
            <span class="theme-drawer__num">24h 涨跌</span>
          </div>
          <button
            v-for="coin in theme.coins"
            :key="coin.symbol"
            type="button"
            class="theme-drawer__table-row"
            :disabled="!jumpable(coin.symbol)"
            :title="jumpable(coin.symbol) ? '进入现货交易' : '站内暂无该交易对'"
            @click="emit('jump', coin.symbol)"
          >
            <span class="theme-drawer__coin">
              <CoinIcon
                :symbol="coin.symbol"
                size="16"
              />
              {{ coin.symbol }}
              <span
                v-if="jumpable(coin.symbol)"
                class="theme-drawer__jump-hint"
              >›</span>
            </span>
            <span class="theme-drawer__num">{{ coin.price ?? "--" }}</span>
            <span
              class="theme-drawer__num"
              :class="chgClass(coin.changePct)"
            >{{ coin.changePct ?? "--" }}</span>
          </button>
        </div>
      </div>

      <!-- AI 点评 -->
      <div class="theme-drawer__section">
        <div class="theme-drawer__comment-head">
          <h3 class="theme-drawer__section-title">AI 点评</h3>
          <button
            type="button"
            class="theme-drawer__comment-btn"
            :disabled="commentLoading || !llmConfig.apiKey"
            @click="loadComment"
          >
            {{ commentLoading ? "生成中…" : (comment ? "重新点评" : "生成点评") }}
          </button>
        </div>
        <p
          v-if="commentError"
          class="theme-drawer__error"
        >{{ commentError }}</p>
        <p
          v-else-if="commentLoading && !comment"
          class="theme-drawer__skeleton theme-drawer__skeleton--text"
        />
        <p
          v-else-if="comment"
          class="theme-drawer__comment"
        >
          {{ comment }}
          <span class="theme-drawer__comment-meta">AI 生成 · 不构成投资建议</span>
        </p>
        <p
          v-else
          class="theme-drawer__empty"
        >基于主题成分真实行情生成 2~3 句数据面点评</p>
      </div>
    </div>
  </BitvDrawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

import BitvDrawer from "@/components/ui/bitv-drawer/index.vue";
import CoinIcon from "@/components/ui/coin-icon/index.vue";
import {
  loadLlmConfig,
  requestThemeComment,
  type LlmConfig,
} from "../briefing";
import {
  fetchThemeTrend,
  themeByName,
  type ThemeOverview,
  type ThemeTrend,
} from "../market-data";
import BriefingSparkline from "./briefing-sparkline.vue";

defineOptions({ name: "ThemeDrawer" });

const props = defineProps<{
  modelValue: boolean;
  /** 当前主题概览（名称 + 成分行情） */
  theme: ThemeOverview | null;
  /** 站内可跳现货交易的币种集合（大写） */
  jumpableSymbols: Set<string>;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  /** 点击成分币请求跳现货页 */
  jump: [symbol: string];
}>();

const jumpable = (symbol: string) => props.jumpableSymbols.has(symbol);

function chgClass(pct: string | null): string {
  const value = Number((pct ?? "").replace("%", ""));
  if (!Number.isFinite(value) || value === 0) return "";
  return value > 0 ? "theme-drawer__up" : "theme-drawer__down";
}

// ---- 7 天走势 ----

const trendLoading = ref(false);
const trendError = ref("");
const trend = ref<ThemeTrend | null>(null);

const trendDirection = computed<"up" | "down" | "flat">(() => {
  const value = Number((trend.value?.changePct ?? "").replace("%", ""));
  if (!Number.isFinite(value) || value === 0) return "flat";
  return value > 0 ? "up" : "down";
});

// ---- AI 点评 ----

const commentLoading = ref(false);
const commentError = ref("");
const comment = ref("");
const llmConfig = ref<LlmConfig>(loadLlmConfig());

async function loadComment() {
  if (!props.theme || commentLoading.value) return;
  commentLoading.value = true;
  commentError.value = "";
  try {
    comment.value = await requestThemeComment(llmConfig.value, {
      name: props.theme.name,
      changePct: props.theme.changePct,
      coins: props.theme.coins.map((coin) => ({
        symbol: coin.symbol,
        price: coin.price,
        changePct: coin.changePct,
      })),
    });
  } catch (e) {
    commentError.value = e instanceof Error ? e.message : String(e);
  } finally {
    commentLoading.value = false;
  }
}

// 打开抽屉时按需拉取走势；主题切换重置点评
watch(
  () => [props.modelValue, props.theme?.name] as const,
  ([open]) => {
    if (!open || !props.theme) return;
    trend.value = null;
    trendError.value = "";
    comment.value = "";
    commentError.value = "";
    const config = themeByName(props.theme.name);
    if (!config) return;
    trendLoading.value = true;
    fetchThemeTrend(config)
      .then((result) => (trend.value = result))
      .catch((e: unknown) => {
        trendError.value = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        trendLoading.value = false;
      });
  },
  { immediate: true },
);
</script>

<style scoped lang="scss">
.theme-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-6);
}

.theme-drawer__stat {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-3);
}

.theme-drawer__stat-item {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  padding: var(--spacing-3);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
}

.theme-drawer__stat-label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.theme-drawer__stat-value {
  font-size: var(--font-size-text-lg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--fg-primary);
}

.theme-drawer__section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
}

.theme-drawer__section-title {
  font-size: var(--font-size-text-sm);
  font-weight: 600;
  color: var(--fg-primary);
}

.theme-drawer__table {
  display: flex;
  flex-direction: column;
}

.theme-drawer__table-head,
.theme-drawer__table-row {
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: var(--spacing-2);
  align-items: center;
  padding-block: var(--spacing-2-5);
}

.theme-drawer__table-head {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  border-bottom: 1px solid var(--border-tertiary);
}

.theme-drawer__table-row {
  width: 100%;
  font-size: var(--font-size-text-sm);
  border: none;
  border-bottom: 1px solid var(--border-tertiary);
  background: none;
  cursor: pointer;
  text-align: inherit;

  &:last-child {
    border-bottom: none;
  }

  &:disabled {
    cursor: default;
  }

  &:not(:disabled):hover {
    background: var(--bg-table-row-hover);
  }
}

.theme-drawer__coin {
  display: flex;
  align-items: center;
  gap: var(--spacing-1);
  font-weight: 500;
  color: var(--fg-primary);
}

.theme-drawer__jump-hint {
  color: var(--fg-brand);
}

.theme-drawer__num {
  font-variant-numeric: tabular-nums;
  text-align: right;
  color: var(--fg-primary);
}

.theme-drawer__up {
  color: var(--fg-success) !important;
}

.theme-drawer__down {
  color: var(--fg-error) !important;
}

.theme-drawer__comment-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.theme-drawer__comment-btn {
  padding: 4px var(--spacing-3);
  font-size: var(--font-size-text-xs);
  color: var(--fg-brand);
  background: var(--bg-brand-subtle);
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:disabled {
    color: var(--fg-disabled);
    background: var(--bg-brand-disabled);
    cursor: not-allowed;
  }
}

.theme-drawer__comment {
  padding: var(--spacing-3);
  font-size: var(--font-size-text-sm);
  line-height: 1.7;
  color: var(--fg-primary);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.theme-drawer__comment-meta {
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

.theme-drawer__error {
  font-size: var(--font-size-text-xs);
  color: var(--fg-error);
  overflow-wrap: anywhere;
}

.theme-drawer__empty {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

// 骨架屏
.theme-drawer__skeleton {
  border-radius: var(--radius-md);
  background: linear-gradient(
    90deg,
    var(--bg-tertiary) 25%,
    var(--bg-quaternary) 50%,
    var(--bg-tertiary) 75%
  );
  background-size: 200% 100%;
  animation: theme-drawer-skeleton 1.2s infinite;

  &--chart {
    height: 72px;
  }

  &--text {
    height: 60px;
  }
}

@keyframes theme-drawer-skeleton {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}
</style>
