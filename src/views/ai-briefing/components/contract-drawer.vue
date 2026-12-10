<template>
  <BitvDrawer
    :model-value="modelValue"
    :title="contract?.symbol ?? ''"
    direction="rtl"
    size="420px"
    rounded
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div
      v-if="contract"
      class="contract-drawer"
    >
      <!-- 当前快照 -->
      <div class="contract-drawer__grid">
        <div class="contract-drawer__stat">
          <span class="contract-drawer__stat-label">标记价格</span>
          <span class="contract-drawer__stat-value">{{ contract.price }}</span>
        </div>
        <div class="contract-drawer__stat">
          <span class="contract-drawer__stat-label">站内 24h</span>
          <span
            class="contract-drawer__stat-value"
            :class="chgClass(contract.changePct)"
          >{{ contract.changePct ?? "--" }}</span>
        </div>
        <div class="contract-drawer__stat">
          <span class="contract-drawer__stat-label">资金费率 / 年化</span>
          <span class="contract-drawer__stat-value">{{ contract.fundingText }}</span>
        </div>
        <div class="contract-drawer__stat">
          <span class="contract-drawer__stat-label">持仓量</span>
          <span class="contract-drawer__stat-value">${{ contract.oiValueUsd ?? "--" }}</span>
        </div>
      </div>

      <button
        v-if="jumpable"
        type="button"
        class="contract-drawer__jump"
        @click="emit('jump', baseSymbol)"
      >
        进入 {{ baseSymbol }}/USDT 现货交易 ›
      </button>

      <!-- 持仓量 30 天 -->
      <div class="contract-drawer__section">
        <h3 class="contract-drawer__section-title">持仓量（近 30 天，美元）</h3>
        <div
          v-if="oiLoading"
          class="contract-drawer__skeleton contract-drawer__skeleton--chart"
        />
        <p
          v-else-if="oiError"
          class="contract-drawer__error"
        >{{ oiError }}</p>
        <template v-else-if="oiSeries.length">
          <BriefingSparkline
            :data="oiSeries"
            :direction="seriesDirection(oiSeries)"
            :height="64"
          />
          <div class="contract-drawer__range">
            <span>${{ formatCompact(oiSeries[0] ?? 0) }}</span>
            <span>${{ formatCompact(oiSeries[oiSeries.length - 1] ?? 0) }}</span>
          </div>
        </template>
      </div>

      <!-- 大户多空比 -->
      <div class="contract-drawer__section">
        <h3 class="contract-drawer__section-title">大户多空持仓比（4h × 30 期）</h3>
        <div
          v-if="ratioLoading"
          class="contract-drawer__skeleton contract-drawer__skeleton--chart"
        />
        <p
          v-else-if="ratioError"
          class="contract-drawer__error"
        >{{ ratioError }}</p>
        <template v-else-if="ratioSeries.length">
          <BriefingSparkline
            :data="ratioSeries"
            :direction="seriesDirection(ratioSeries)"
            :height="64"
          />
          <div class="contract-drawer__range">
            <span>{{ (ratioSeries[0] ?? 0).toFixed(2) }}</span>
            <span>当前 {{ (ratioSeries[ratioSeries.length - 1] ?? 0).toFixed(2) }}</span>
          </div>
        </template>
      </div>

      <!-- 资金费率历史 -->
      <div class="contract-drawer__section">
        <h3 class="contract-drawer__section-title">资金费率结算历史（最近 12 期）</h3>
        <div
          v-if="fundingLoading"
          class="contract-drawer__skeleton contract-drawer__skeleton--list"
        />
        <p
          v-else-if="fundingError"
          class="contract-drawer__error"
        >{{ fundingError }}</p>
        <div
          v-else-if="fundingHistory.length"
          class="contract-drawer__funding"
        >
          <div
            v-for="row in fundingHistory"
            :key="row.fundingTime"
            class="contract-drawer__funding-row"
          >
            <span class="contract-drawer__funding-time">{{ row.fundingTime }}</span>
            <span
              class="contract-drawer__funding-rate"
              :class="chgClass(row.fundingRate)"
            >{{ row.fundingRate }}</span>
          </div>
        </div>
      </div>
    </div>
  </BitvDrawer>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

import BitvDrawer from "@/components/ui/bitv-drawer/index.vue";
import {
  fetchFundingHistory,
  fetchLongShortHistory,
  fetchOiHistory,
  formatCompact,
  type FundingHistoryRow,
} from "../market-data";
import BriefingSparkline from "./briefing-sparkline.vue";

defineOptions({ name: "ContractDrawer" });

const props = defineProps<{
  modelValue: boolean;
  /** 合约下钻上下文（快照值 + symbol） */
  contract: {
    symbol: string;
    price: string;
    changePct: string | null;
    /** "0.0203% · 年化 44.6%"，未知为 "--" */
    fundingText: string;
    oiValueUsd: string | null;
  } | null;
  /** 站内是否有该币 USDT 现货交易对（可跳转） */
  jumpable: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  /** 跳现货页（基础币大写） */
  jump: [baseSymbol: string];
}>();

const baseSymbol = computed(() => props.contract?.symbol.slice(0, -4) ?? "");

function chgClass(pct: string | null): string {
  const value = Number((pct ?? "").replace("%", ""));
  if (!Number.isFinite(value) || value === 0) return "";
  return value > 0 ? "contract-drawer__up" : "contract-drawer__down";
}

function seriesDirection(series: number[]): "up" | "down" | "flat" {
  const first = series[0];
  const last = series[series.length - 1];
  if (!first || !last || first === last) return "flat";
  return last > first ? "up" : "down";
}

// ---- 下钻历史 ----

const oiLoading = ref(false);
const oiError = ref("");
const oiSeries = ref<number[]>([]);

const ratioLoading = ref(false);
const ratioError = ref("");
const ratioSeries = ref<number[]>([]);

const fundingLoading = ref(false);
const fundingError = ref("");
const fundingHistory = ref<FundingHistoryRow[]>([]);

watch(
  () => [props.modelValue, props.contract?.symbol] as const,
  ([open]) => {
    if (!open || !props.contract) return;
    const symbol = props.contract.symbol;
    oiSeries.value = [];
    ratioSeries.value = [];
    fundingHistory.value = [];
    oiError.value = ratioError.value = fundingError.value = "";

    oiLoading.value = true;
    fetchOiHistory(symbol)
      .then((series) => (oiSeries.value = series))
      .catch((e: unknown) => {
        oiError.value = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        oiLoading.value = false;
      });

    ratioLoading.value = true;
    fetchLongShortHistory(symbol)
      .then((series) => (ratioSeries.value = series))
      .catch((e: unknown) => {
        ratioError.value = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        ratioLoading.value = false;
      });

    fundingLoading.value = true;
    fetchFundingHistory(symbol)
      .then((rows) => (fundingHistory.value = rows))
      .catch((e: unknown) => {
        fundingError.value = e instanceof Error ? e.message : String(e);
      })
      .finally(() => {
        fundingLoading.value = false;
      });
  },
  { immediate: true },
);
</script>

<style scoped lang="scss">
.contract-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-6);
}

.contract-drawer__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-3);
}

.contract-drawer__stat {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  padding: var(--spacing-3);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
}

.contract-drawer__stat-label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.contract-drawer__stat-value {
  font-size: var(--font-size-text-md);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--fg-primary);
  overflow-wrap: anywhere;
}

.contract-drawer__jump {
  padding: var(--spacing-3);
  font-size: var(--font-size-text-sm);
  font-weight: 500;
  color: var(--fg-brand);
  background: var(--bg-brand-subtle);
  border: none;
  border-radius: var(--radius-md);
  cursor: pointer;

  &:hover {
    background: var(--bg-brand-subtle-hover);
  }
}

.contract-drawer__section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
}

.contract-drawer__section-title {
  font-size: var(--font-size-text-sm);
  font-weight: 600;
  color: var(--fg-primary);
}

.contract-drawer__range {
  display: flex;
  justify-content: space-between;
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  font-variant-numeric: tabular-nums;
}

.contract-drawer__funding {
  display: flex;
  flex-direction: column;
}

.contract-drawer__funding-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-block: var(--spacing-2-5);
  border-bottom: 1px solid var(--border-tertiary);

  &:last-child {
    border-bottom: none;
  }
}

.contract-drawer__funding-time {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  font-variant-numeric: tabular-nums;
}

.contract-drawer__funding-rate {
  font-size: var(--font-size-text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--fg-primary);
}

.contract-drawer__up {
  color: var(--fg-success) !important;
}

.contract-drawer__down {
  color: var(--fg-error) !important;
}

.contract-drawer__error {
  font-size: var(--font-size-text-xs);
  color: var(--fg-error);
  overflow-wrap: anywhere;
}

// 骨架屏
.contract-drawer__skeleton {
  border-radius: var(--radius-md);
  background: linear-gradient(
    90deg,
    var(--bg-tertiary) 25%,
    var(--bg-quaternary) 50%,
    var(--bg-tertiary) 75%
  );
  background-size: 200% 100%;
  animation: contract-drawer-skeleton 1.2s infinite;

  &--chart {
    height: 64px;
  }

  &--list {
    height: 120px;
  }
}

@keyframes contract-drawer-skeleton {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}
</style>
