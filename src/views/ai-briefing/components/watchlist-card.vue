<template>
  <section class="watch-card">
    <div class="watch-card__head">
      <h3 class="watch-card__title">
        <SvgIcon
          name="star"
          size="14"
        />
        自选关注
      </h3>
      <span class="watch-card__head-side">
        {{ rows.length ? `${rows.length} 个` : "实时行情" }}
        <button
          type="button"
          class="watch-card__add-btn"
          :title="adding ? '收起添加' : '添加自选'"
          @click="adding = !adding"
        >
          <SvgIcon
            :name="adding ? 'x' : 'plus'"
            size="13"
          />
        </button>
      </span>
    </div>

    <form
      v-if="adding"
      class="watch-card__quick-add"
      @submit.prevent="quickAdd"
    >
      <input
        v-model.trim="quickBase"
        type="text"
        class="watch-card__quick-input"
        list="watch-card-bases"
        placeholder="输入币种，如 BTC"
        aria-label="添加自选币种"
      >
      <datalist id="watch-card-bases">
        <option
          v-for="base in tradableBases"
          :key="base"
          :value="base"
        />
      </datalist>
      <button
        type="submit"
        class="watch-card__quick-btn"
        :disabled="!quickBase || !tradableBases.includes(quickBase.toUpperCase())"
      >
        添加
      </button>
    </form>
    <p
      v-if="adding && quickError"
      class="watch-card__quick-error"
    >{{ quickError }}</p>
    <p
      v-if="rows.length && !hasOverview"
      class="watch-card__warn"
    >
      站内行情未收到推送（检查网络后刷新页面）；跑马灯也一直为空即行情连接未建立
    </p>

    <template v-if="rows.length">
      <button
        v-for="row in rows"
        :key="row.base"
        type="button"
        class="watch-card__row"
        :title="`进入 ${row.base}/USDT 现货交易`"
        @click="emit('jump', row.base)"
      >
        <span
          class="watch-card__star"
          title="取消关注"
          @click.stop="toggle(row.base)"
        >
          <SvgIcon
            name="star"
            size="13"
          />
        </span>
        <CoinIcon
          :symbol="row.base"
          size="18"
        />
        <span class="watch-card__symbol">{{ row.base }}</span>
        <span
          class="watch-card__price"
          :class="[
            flash[row.base] ? `watch-card__price--${flash[row.base]}` : '',
            row.missing ? 'watch-card__price--missing' : '',
          ]"
        >{{ row.price }}</span>
        <span
          class="watch-card__pct"
          :class="row.cls"
        >{{ row.changePct }}</span>
        <span
          class="watch-card__remove"
          title="移除"
          @click.stop="remove(row.base)"
        >
          <SvgIcon
            name="x"
            size="12"
          />
        </span>
      </button>
    </template>
    <p
      v-else-if="!adding"
      class="watch-card__empty"
    >
      点击上方 + 添加自选（如 BTC），或在热力图上悬停格子点亮 ★。
      关注后此处按站内实时行情刷新，点击行直达现货页。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

import CoinIcon from "@/components/ui/coin-icon/index.vue";
import SvgIcon from "@/components/ui/svg-icon/index.vue";
import { useWatchlist } from "@/composables/useWatchlist";
import type { MarketTicker } from "@/stores/ws";

import { tickerChangeRatio } from "../market-data";

defineOptions({ name: "WatchlistCard" });

const props = defineProps<{
  /** 站内实时 ticker map（market.overview1s，1s 推送） */
  tickers: Map<string, MarketTicker>;
}>();

const emit = defineEmits<{
  /** 点击行请求跳现货页 */
  jump: [base: string];
}>();

const { bases, toggle, remove } = useWatchlist();

// ---- 快速添加 ----

const adding = ref(false);
const quickBase = ref("");
const quickError = ref("");

/** 站内有实时行情的 base 列表（datalist 候选） */
const tradableBases = computed(() =>
  [...props.tickers.keys()]
    .filter((symbol) => symbol.endsWith("usdt") && props.tickers.get(symbol)?.close)
    .map((symbol) => symbol.slice(0, -4).toUpperCase())
    .sort(),
);

function quickAdd() {
  quickError.value = "";
  const base = quickBase.value.toUpperCase();
  if (!base) return;
  if (!tradableBases.value.includes(base)) {
    quickError.value = `站内暂无 ${base} 的 USDT 交易对，仅可添加站内币种`;
    return;
  }
  if (bases.value.has(base)) {
    quickError.value = `${base} 已在自选列表中`;
    return;
  }
  toggle(base);
  quickBase.value = "";
  adding.value = false;
}

/** 站内 ws 是否已收到任意 USDT 行情（false = 行情连接未建立，整卡价格不可用） */
const hasOverview = computed(() =>
  [...props.tickers.keys()].some(
    (symbol) => symbol.endsWith("usdt") && props.tickers.get(symbol)?.close,
  ),
);

const rows = computed(() =>
  [...bases.value]
    .map((base) => {
      const tick = props.tickers.get(`${base.toLowerCase()}usdt`);
      const ratio = tick ? tickerChangeRatio(tick) : null;
      return {
        base,
        /** 有行情显示价格；行情已连接但站内无该交易对显示占位，连接未建立显示 -- */
        price: tick?.close || (hasOverview.value ? "站内无对" : "--"),
        missing: !tick,
        changePct: ratio == null ? "--" : `${(ratio * 100).toFixed(2)}%`,
        cls:
          ratio == null || ratio === 0
            ? ""
            : ratio > 0
              ? "watch-card__pct--up"
              : "watch-card__pct--down",
      };
    })
    .sort((a, b) => a.base.localeCompare(b.base)),
);

// ---- 价格闪动：tick 变化方向 400ms 高亮渐隐 ----

type FlashDir = "up" | "down";
const flash = ref<Record<string, FlashDir | undefined>>({});
const prevClose = new Map<string, string>();
const flashTimers = new Map<string, number>();

watch(
  () => props.tickers,
  (tickers) => {
    for (const base of bases.value) {
      const close = tickers.get(`${base.toLowerCase()}usdt`)?.close;
      if (!close) continue;
      const prev = prevClose.get(base);
      prevClose.set(base, close);
      if (prev == null || prev === close) continue;
      const dir: FlashDir = Number(close) > Number(prev) ? "up" : "down";
      flash.value = { ...flash.value, [base]: dir };
      window.clearTimeout(flashTimers.get(base));
      flashTimers.set(
        base,
        window.setTimeout(() => {
          flash.value = { ...flash.value, [base]: undefined };
        }, 450),
      );
    }
  },
  { flush: "post" },
);
</script>

<style scoped lang="scss">
.watch-card {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.watch-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-2);
  margin-bottom: var(--spacing-3);
}

.watch-card__title {
  display: flex;
  align-items: center;
  gap: var(--spacing-1-5);
  font-size: var(--font-size-text-sm);
  font-weight: 600;
  color: var(--fg-primary);

  svg {
    color: var(--fg-warning);
  }
}

.watch-card__head-side {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

.watch-card__add-btn {
  display: flex;
  padding: 3px;
  color: var(--fg-secondary);
  background: none;
  border: 1px dashed var(--border-secondary);
  border-radius: var(--radius-xs);
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    transform 0.15s ease;

  &:hover {
    color: var(--fg-brand);
    border-color: var(--border-brand);
  }
}

.watch-card__quick-add {
  display: flex;
  gap: var(--spacing-1-5);
  margin-bottom: var(--spacing-2);
}

.watch-card__quick-input {
  flex: 1;
  min-width: 0;
  padding: 6px var(--spacing-2);
  font-size: var(--font-size-text-xs);
  color: var(--fg-primary);
  background: var(--bg-input-default);
  border: 1px solid var(--border-secondary);
  border-radius: var(--radius-sm);
  outline: none;
  transition: border-color 0.15s ease;

  &:focus {
    border-color: var(--border-brand);
  }
}

.watch-card__quick-btn {
  flex-shrink: 0;
  padding: 6px var(--spacing-3);
  font-size: var(--font-size-text-xs);
  font-weight: 500;
  color: var(--fg-white);
  background: var(--bg-brand-solid);
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--bg-brand-solid-hover);
  }

  &:disabled {
    color: var(--fg-disabled);
    background: var(--bg-brand-disabled);
    cursor: not-allowed;
  }
}

.watch-card__quick-error {
  margin-bottom: var(--spacing-2);
  font-size: var(--font-size-text-xs);
  color: var(--fg-error);
}

.watch-card__warn {
  margin-bottom: var(--spacing-2);
  font-size: var(--font-size-text-xs);
  line-height: 1.7;
  color: var(--fg-warning);
}

.watch-card__row {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  width: 100%;
  padding: var(--spacing-1-5) var(--spacing-1);
  font-variant-numeric: tabular-nums;
  border: none;
  border-bottom: 1px solid var(--border-tertiary);
  border-radius: var(--radius-xs);
  cursor: pointer;
  transition: background 0.15s ease;

  &:last-child {
    border-bottom: none;
  }

  &:hover {
    background: var(--bg-hover);
  }
}

.watch-card__star {
  display: flex;
  flex-shrink: 0;
  color: var(--fg-warning);
  transition: transform 0.15s ease;

  &:hover {
    transform: scale(1.25);
  }
}

.watch-card__symbol {
  min-width: 48px;
  font-weight: 600;
  color: var(--fg-primary);
  text-align: left;
}

.watch-card__price {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  color: var(--fg-primary);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 0.2s ease;

  &--up {
    color: var(--fg-success);
  }

  &--down {
    color: var(--fg-error);
  }

  &--missing {
    font-size: var(--font-size-text-xs);
    color: var(--fg-quaternary);
  }
}

.watch-card__pct {
  min-width: 56px;
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  text-align: right;

  &--up {
    color: var(--fg-success);
  }

  &--down {
    color: var(--fg-error);
  }
}

.watch-card__remove {
  display: flex;
  flex-shrink: 0;
  padding: 2px;
  color: var(--fg-quaternary);
  border-radius: var(--radius-xs);
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--fg-error);
    background: var(--bg-error-subtle);
  }
}

.watch-card__empty {
  font-size: var(--font-size-text-xs);
  line-height: 1.7;
  color: var(--fg-tertiary);
}
</style>
