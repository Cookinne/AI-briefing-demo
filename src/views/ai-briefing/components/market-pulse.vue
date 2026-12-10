<template>
  <section
    v-if="pulseRows.length"
    class="market-pulse"
    aria-label="实时行情跑马灯"
  >
    <div class="market-pulse__badge">
      <SvgIcon
        name="zap"
        size="12"
      />
      实时
    </div>
    <div class="market-pulse__viewport">
      <div
        class="market-pulse__track"
        :class="{ 'market-pulse__track--paused': paused }"
        @mouseenter="paused = true"
        @mouseleave="paused = false"
      >
        <template v-for="copy in 2">
          <span
            v-for="row in pulseRows"
            :key="`${copy}-${row.symbol}`"
            class="market-pulse__item"
            :class="{ 'market-pulse__item--jumpable': jumpable.has(row.base) }"
            :title="jumpable.has(row.base) ? `进入 ${row.base}/USDT 现货交易` : undefined"
            @click="jumpable.has(row.base) && emit('jump', row.base)"
          >
            <CoinIcon
              :symbol="row.base"
              size="14"
            />
            <span class="market-pulse__symbol">{{ row.symbol }}</span>
            <span class="market-pulse__price">{{ row.price }}</span>
            <span
              class="market-pulse__pct"
              :class="row.cls"
            >{{ row.changePct }}</span>
          </span>
        </template>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";

import CoinIcon from "@/components/ui/coin-icon/index.vue";
import SvgIcon from "@/components/ui/svg-icon/index.vue";
import type { MarketTicker } from "@/stores/ws";

import { tickerChangeRatio } from "../market-data";

defineOptions({ name: "MarketPulse" });

const props = defineProps<{
  /** 站内实时 ticker map（market.overview1s，1s 推送） */
  tickers: Map<string, MarketTicker>;
  /** 站内可跳现货的 base 集合（大写） */
  jumpable: Set<string>;
}>();

const emit = defineEmits<{
  /** 点击可交易币种请求跳现货页 */
  jump: [base: string];
}>();

const paused = ref(false);

/** 跑马灯行情行：站内 USDT 交易对按成交额取前 12 */
const pulseRows = computed(() => {
  const rows = [...props.tickers.values()]
    .filter((tick) => tick.symbol.endsWith("usdt") && tick.close)
    .sort((a, b) => Number(b.vol || 0) - Number(a.vol || 0))
    .slice(0, 12);
  return rows.map((tick) => {
    const base = tick.symbol.slice(0, -4).toUpperCase();
    const ratio = tickerChangeRatio(tick);
    const changePct = ratio == null ? "--" : `${(ratio * 100).toFixed(2)}%`;
    return {
      symbol: base,
      base,
      price: tick.close,
      changePct,
      cls: ratio == null || ratio === 0 ? "" : ratio > 0 ? "market-pulse__pct--up" : "market-pulse__pct--down",
    };
  });
});
</script>

<style scoped lang="scss">
.market-pulse {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
  padding: var(--spacing-2) var(--spacing-4);
  background: var(--bg-glass);
  border: 1px solid var(--border-tertiary);
  border-radius: var(--radius-lg);
  font-variant-numeric: tabular-nums;
  backdrop-filter: blur(12px);
}

.market-pulse__badge {
  display: flex;
  align-items: center;
  gap: var(--spacing-1);
  flex-shrink: 0;
  padding: 2px var(--spacing-2);
  font-size: var(--font-size-text-xxs);
  font-weight: 600;
  color: var(--fg-brand);
  background: var(--bg-info);
  border-radius: var(--radius-full);
}

.market-pulse__viewport {
  min-width: 0;
  flex: 1;
  overflow: hidden;

  // 两端渐隐遮罩
  mask-image: linear-gradient(
    to right,
    transparent,
    #000 var(--spacing-6),
    #000 calc(100% - var(--spacing-6)),
    transparent
  );
}

.market-pulse__track {
  display: flex;
  gap: var(--spacing-6);
  width: max-content;
  animation: market-pulse-marquee 40s linear infinite;

  &--paused {
    animation-play-state: paused;
  }
}

@keyframes market-pulse-marquee {
  from {
    transform: translateX(0);
  }

  to {
    // 内容渲染两份，位移 50% 实现无缝循环
    transform: translateX(-50%);
  }
}

.market-pulse__item {
  display: flex;
  align-items: center;
  gap: var(--spacing-1-5);
  flex-shrink: 0;
  font-size: var(--font-size-text-xs);
  cursor: default;
}

.market-pulse__item--jumpable {
  cursor: pointer;

  &:hover .market-pulse__symbol {
    color: var(--fg-brand);
  }
}

.market-pulse__symbol {
  font-weight: 600;
  color: var(--fg-secondary);
  transition: color 0.2s ease;
}

.market-pulse__price {
  color: var(--fg-primary);
}

.market-pulse__pct {
  color: var(--fg-tertiary);

  &--up {
    color: var(--fg-success);
  }

  &--down {
    color: var(--fg-error);
  }
}

@media (prefers-reduced-motion: reduce) {
  .market-pulse__track {
    animation: none;
  }
}
</style>
