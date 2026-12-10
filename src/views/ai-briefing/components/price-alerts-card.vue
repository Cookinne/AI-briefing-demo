<template>
  <section class="alerts-card">
    <div class="alerts-card__head">
      <h3 class="alerts-card__title">
        <SvgIcon
          name="bell"
          size="14"
        />
        价格提醒
      </h3>
      <span class="alerts-card__sub">{{ alerts.length ? `${alerts.length} 条规则` : "到价即通知" }}</span>
    </div>

    <form
      class="alerts-card__form"
      @submit.prevent="submit"
    >
      <input
        v-model.trim="formBase"
        type="text"
        class="alerts-card__input alerts-card__input--base"
        list="alerts-card-bases"
        placeholder="如 BTC"
        aria-label="币种"
      >
      <datalist id="alerts-card-bases">
        <option
          v-for="base in tradableBases"
          :key="base"
          :value="base"
        />
      </datalist>
      <input
        v-model="formTarget"
        type="number"
        step="any"
        min="0"
        class="alerts-card__input alerts-card__input--target"
        placeholder="目标价，如 100000"
        aria-label="目标价"
      >
      <button
        type="button"
        class="alerts-card__direction"
        :title="formDirection === 'above' ? '现价 ≥ 目标价时触发（点击切换为跌破）' : '现价 ≤ 目标价时触发（点击切换为涨破）'"
        @click="formDirection = formDirection === 'above' ? 'below' : 'above'"
      >
        {{ formDirection === "above" ? "涨破 ↑" : "跌破 ↓" }}
      </button>
      <button
        type="submit"
        class="alerts-card__add"
        :disabled="!formValid"
        title="添加提醒"
      >
        <SvgIcon
          name="plus"
          size="14"
        />
      </button>
    </form>
    <p
      v-if="formError"
      class="alerts-card__error"
    >{{ formError }}</p>

    <template v-if="alerts.length">
      <div
        v-for="alert in alerts"
        :key="alert.id"
        class="alerts-card__row"
      >
        <CoinIcon
          :symbol="alert.base"
          size="16"
        />
        <span class="alerts-card__symbol">{{ alert.base }}</span>
        <span
          class="alerts-card__rule"
          :class="alert.direction === 'above' ? 'alerts-card__rule--up' : 'alerts-card__rule--down'"
        >{{ alert.direction === "above" ? "涨破" : "跌破" }} {{ alert.target }}</span>
        <span class="alerts-card__now">
          现价 {{ currentPriceText(alert.base) }}
          <em
            v-if="distanceText(alert.base, alert.target)"
            :class="alert.direction === 'above' ? 'alerts-card__gap--down' : 'alerts-card__gap--up'"
          >{{ distanceText(alert.base, alert.target) }}</em>
        </span>
        <button
          type="button"
          class="alerts-card__remove"
          title="删除提醒"
          @click="remove(alert.id)"
        >
          <SvgIcon
            name="trash"
            size="13"
          />
        </button>
      </div>
      <p class="alerts-card__hint">
        站内行情每秒推送，命中规则即弹通知并自动移除。浏览器通知需授权。
      </p>
    </template>
    <p
      v-else
      class="alerts-card__empty"
    >
      三步设置：选币种 → 填目标价 → 点 + 。例如「BTC 涨破 100000」：
      站内行情每秒比对，到价时页面弹通知 + 浏览器系统通知，一次触发后自动移除。
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";

import CoinIcon from "@/components/ui/coin-icon/index.vue";
import SvgIcon from "@/components/ui/svg-icon/index.vue";
import { usePriceAlerts } from "@/composables/usePriceAlerts";
import { useToast } from "@/composables/useToast";
import type { MarketTicker } from "@/stores/ws";

defineOptions({ name: "PriceAlertsCard" });

const props = defineProps<{
  /** 站内实时 ticker map（market.overview1s，1s 推送） */
  tickers: Map<string, MarketTicker>;
}>();

const { alerts, add, remove, checkTickers } = usePriceAlerts();
const { push } = useToast();

// ---- 表单 ----

const formBase = ref("");
const formTarget = ref("");
const formDirection = ref<"above" | "below">("above");
const formError = ref("");

const tradableBases = computed(() =>
  [...props.tickers.keys()]
    .filter((symbol) => symbol.endsWith("usdt") && props.tickers.get(symbol)?.close)
    .map((symbol) => symbol.slice(0, -4).toUpperCase())
    .sort(),
);

const formValid = computed(
  () =>
    formBase.value.length > 0 &&
    Number.isFinite(Number(formTarget.value)) &&
    Number(formTarget.value) > 0 &&
    tradableBases.value.includes(formBase.value.toUpperCase()),
);

function submit() {
  formError.value = "";
  const base = formBase.value.toUpperCase();
  if (!tradableBases.value.includes(base)) {
    formError.value = `站内暂无 ${base} 的 USDT 交易对`;
    return;
  }
  const target = Number(formTarget.value);
  if (!Number.isFinite(target) || target <= 0) {
    formError.value = "目标价需为正数";
    return;
  }
  add(base, target, formDirection.value);
  push(`${base} ${formDirection.value === "above" ? "涨破" : "跌破"} ${target} 提醒已生效`, "success");
  formBase.value = "";
  formTarget.value = "";
  // 首条规则时请求系统通知权限（浏览器要求用户手势内调用）
  if (alerts.value.length === 1 && "Notification" in window && Notification.permission === "default") {
    void Notification.requestPermission();
  }
}

// ---- 现价与距离 ----

function currentPriceText(base: string): string {
  const tick = props.tickers.get(`${base.toLowerCase()}usdt`);
  return tick?.close ? tick.close : "--";
}

/** 距目标价百分比（正为还需上涨，负为已越过；无现价返回空） */
function distanceText(base: string, target: number): string | null {
  const tick = props.tickers.get(`${base.toLowerCase()}usdt`);
  const price = Number(tick?.close ?? NaN);
  if (!Number.isFinite(price) || price <= 0) return null;
  const gap = (target / price - 1) * 100;
  return `${gap > 0 ? "+" : ""}${gap.toFixed(1)}%`;
}

// ---- 阈值检测：tick 到达时逐条比对，命中即 toast + 系统通知 ----

watch(
  () => props.tickers,
  () => {
    const hit = checkTickers((base) => {
      const close = props.tickers.get(`${base.toLowerCase()}usdt`)?.close;
      const price = Number(close ?? NaN);
      return Number.isFinite(price) ? price : null;
    });
    for (const alert of hit) {
      const text = `${alert.base} 已${alert.direction === "above" ? "涨破" : "跌破"} ${alert.target}`;
      push(text, alert.direction === "above" ? "success" : "error");
      notifySystem(text);
    }
  },
  { flush: "post" },
);

function notifySystem(text: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  try {
    new Notification("价格提醒", { body: text, tag: "briefing-price-alert" });
  } catch {
    // 系统通知失败不影响页面内 toast
  }
}
</script>

<style scoped lang="scss">
.alerts-card {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}

.alerts-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-2);
  margin-bottom: var(--spacing-3);
}

.alerts-card__title {
  display: flex;
  align-items: center;
  gap: var(--spacing-1-5);
  font-size: var(--font-size-text-sm);
  font-weight: 600;
  color: var(--fg-primary);

  svg {
    color: var(--fg-brand);
  }
}

.alerts-card__sub {
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

.alerts-card__form {
  display: flex;
  gap: var(--spacing-1-5);
  margin-bottom: var(--spacing-2);
}

.alerts-card__input {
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

  &--base {
    width: 76px;
    flex-shrink: 0;
  }

  &--target {
    flex: 1;
  }
}

.alerts-card__direction {
  flex-shrink: 0;
  padding: 6px var(--spacing-2);
  font-size: var(--font-size-text-xs);
  font-weight: 500;
  color: var(--fg-brand);
  background: var(--bg-brand-subtle);
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    background: var(--bg-brand-subtle-hover);
  }
}

.alerts-card__add {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 28px;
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

.alerts-card__error {
  margin-bottom: var(--spacing-2);
  font-size: var(--font-size-text-xs);
  color: var(--fg-error);
}

.alerts-card__row {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  padding: var(--spacing-1-5) var(--spacing-1);
  font-variant-numeric: tabular-nums;
  border-bottom: 1px solid var(--border-tertiary);

  &:last-of-type {
    border-bottom: none;
  }
}

.alerts-card__symbol {
  min-width: 48px;
  font-weight: 600;
  color: var(--fg-primary);
}

.alerts-card__rule {
  flex-shrink: 0;
  font-size: var(--font-size-text-xs);

  &--up {
    color: var(--fg-success);
  }

  &--down {
    color: var(--fg-error);
  }
}

.alerts-card__now {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  text-align: right;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.alerts-card__gap {
  font-style: normal;

  &--down {
    color: var(--fg-error);
  }

  &--up {
    color: var(--fg-success);
  }
}

.alerts-card__remove {
  display: flex;
  flex-shrink: 0;
  padding: 3px;
  color: var(--fg-quaternary);
  border: none;
  border-radius: var(--radius-xs);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--fg-error);
    background: var(--bg-error-subtle);
  }
}

.alerts-card__hint,
.alerts-card__empty {
  margin-top: var(--spacing-2);
  font-size: var(--font-size-text-xs);
  line-height: 1.7;
  color: var(--fg-quaternary);
}

.alerts-card__empty {
  margin-top: 0;
  color: var(--fg-tertiary);
}
</style>
