<template>
  <BitvDrawer
    :model-value="modelValue"
    :title="event ? `${KIND_LABELS[event.kind]} · ${event.symbol || '--'}` : ''"
    direction="rtl"
    size="420px"
    rounded
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div
      v-if="event"
      class="whale-drawer"
    >
      <!-- 金额主体 -->
      <div class="whale-drawer__hero">
        <span
          class="whale-drawer__tag"
          :class="tagClass"
        >{{ KIND_LABELS[event.kind] }}{{ directionText }}</span>
        <span
          class="whale-drawer__usd"
          :class="usdClass"
        >${{ formatCompact(event.usd) }}</span>
        <span class="whale-drawer__path">{{ event.path }}</span>
      </div>

      <!-- 明细 -->
      <div class="whale-drawer__grid">
        <div class="whale-drawer__stat">
          <span class="whale-drawer__stat-label">币种</span>
          <span class="whale-drawer__stat-value">{{ event.symbol || "--" }}</span>
        </div>
        <div class="whale-drawer__stat">
          <span class="whale-drawer__stat-label">发生时间</span>
          <span class="whale-drawer__stat-value">{{ exactTime }}</span>
        </div>
        <template v-if="event.kind === 'liquidation'">
          <div class="whale-drawer__stat">
            <span class="whale-drawer__stat-label">成交均价</span>
            <span class="whale-drawer__stat-value">
              {{ event.price ? `${formatPrice(Number(event.price))} USDT` : "--" }}
            </span>
          </div>
          <div class="whale-drawer__stat">
            <span class="whale-drawer__stat-label">成交数量</span>
            <span class="whale-drawer__stat-value">
              {{ event.qty ? `${event.qty} ${event.symbol}` : "--" }}
            </span>
          </div>
        </template>
        <div class="whale-drawer__stat">
          <span class="whale-drawer__stat-label">数据来源</span>
          <span class="whale-drawer__stat-value">
            {{ event.kind === "liquidation" ? "Binance 合约强平流（实时）" : "Whale Alert 官方频道" }}
          </span>
        </div>
      </div>

      <!-- 告警原文（TG 镜像事件） -->
      <div
        v-if="event.raw"
        class="whale-drawer__section"
      >
        <h3 class="whale-drawer__section-title">告警原文</h3>
        <p class="whale-drawer__raw">{{ event.raw }}</p>
      </div>

      <!-- 原文链接（可跳转核验） -->
      <a
        v-if="event.url"
        class="whale-drawer__link"
        :href="event.url"
        target="_blank"
        rel="noopener noreferrer"
      >
        查看 Whale Alert 原帖 ›
      </a>

      <p class="whale-drawer__note">
        {{
          event.kind === "liquidation"
            ? "强平数据来自 Binance 合约全市场强平流 WebSocket 实时推送，金额按成交均价估算。"
            : "链上动向来自 Whale Alert 官方 Telegram 频道镜像轮播，主体归因与金额均取自官方原文。"
        }}
      </p>
    </div>
  </BitvDrawer>
</template>

<script setup lang="ts">
import { computed } from "vue";

import BitvDrawer from "@/components/ui/bitv-drawer/index.vue";

import { formatCompact, formatPrice } from "../market-data";
import type { WhaleEvent } from "../whale-feed";

defineOptions({ name: "WhaleDrawer" });

const props = defineProps<{
  modelValue: boolean;
  event: WhaleEvent | null;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

const KIND_LABELS: Record<WhaleEvent["kind"], string> = {
  liquidation: "爆仓",
  transfer: "转账",
  mint: "铸造",
  burn: "销毁",
};

const directionText = computed(() =>
  props.event?.side === "short"
    ? "（空单爆仓）"
    : props.event?.side === "long"
      ? "（多单爆仓）"
      : "",
);

const tagClass = computed(() => {
  const event = props.event;
  if (!event) return "";
  if (event.kind === "liquidation") {
    return event.side === "short"
      ? "whale-drawer__tag--up"
      : "whale-drawer__tag--down";
  }
  if (event.kind === "mint" || event.kind === "burn") {
    return "whale-drawer__tag--info";
  }
  return "";
});

const usdClass = computed(() => {
  const event = props.event;
  if (event?.kind !== "liquidation") return "";
  return event.side === "short"
    ? "whale-drawer__usd--up"
    : "whale-drawer__usd--down";
});

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

const exactTime = computed(() => {
  const event = props.event;
  if (!event) return "--";
  const date = new Date(event.ts);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
});
</script>

<style scoped lang="scss">
.whale-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
}

.whale-drawer__hero {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--spacing-2);
  padding: var(--spacing-4);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  font-variant-numeric: tabular-nums;
}

.whale-drawer__tag {
  padding: 2px var(--spacing-2);
  font-size: var(--font-size-text-xs);
  font-weight: 600;
  color: var(--fg-secondary);
  background: var(--bg-tertiary);
  border-radius: var(--radius-xs);
}

.whale-drawer__tag--up {
  color: var(--fg-success);
  background: var(--bg-success-subtle);
}

.whale-drawer__tag--down {
  color: var(--fg-error);
  background: var(--bg-error-subtle);
}

.whale-drawer__tag--info {
  color: var(--fg-brand);
  background: var(--bg-info);
}

.whale-drawer__usd {
  font-size: var(--font-size-display-md);
  font-weight: 600;
  color: var(--fg-primary);
}

.whale-drawer__usd--up {
  color: var(--fg-success);
}

.whale-drawer__usd--down {
  color: var(--fg-error);
}

.whale-drawer__path {
  font-size: var(--font-size-text-sm);
  color: var(--fg-secondary);
}

.whale-drawer__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-3);
}

.whale-drawer__stat {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
}

.whale-drawer__stat-label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.whale-drawer__stat-value {
  font-size: var(--font-size-text-md);
  color: var(--fg-primary);
  font-variant-numeric: tabular-nums;
}

.whale-drawer__section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.whale-drawer__section-title {
  font-size: var(--font-size-text-sm);
  font-weight: 600;
  color: var(--fg-primary);
}

.whale-drawer__raw {
  padding: var(--spacing-3);
  font-size: var(--font-size-text-sm);
  line-height: 1.6;
  color: var(--fg-secondary);
  background: var(--bg-secondary);
  border-radius: var(--radius-md);
  word-break: break-word;
}

.whale-drawer__link {
  align-self: flex-start;
  font-size: var(--font-size-text-sm);
  color: var(--fg-link);
}

.whale-drawer__note {
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  color: var(--fg-tertiary);
}
</style>
