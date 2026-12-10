<template>
  <BitvDrawer
    :model-value="modelValue"
    :title="event ? `${event.company} · ${event.form}` : ''"
    direction="rtl"
    size="420px"
    rounded
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div
      v-if="event"
      class="inst-drawer"
    >
      <!-- 披露要素 -->
      <div class="inst-drawer__grid">
        <div class="inst-drawer__stat">
          <span class="inst-drawer__stat-label">公司</span>
          <span class="inst-drawer__stat-value">{{ event.company }}</span>
        </div>
        <div class="inst-drawer__stat">
          <span class="inst-drawer__stat-label">证券代码</span>
          <span class="inst-drawer__stat-value">{{ event.ticker }}</span>
        </div>
        <div class="inst-drawer__stat">
          <span class="inst-drawer__stat-label">披露类型</span>
          <span class="inst-drawer__stat-value">{{ formDesc }}</span>
        </div>
        <div class="inst-drawer__stat">
          <span class="inst-drawer__stat-label">披露日期</span>
          <span class="inst-drawer__stat-value">{{ dateText(event.filedAt) }}</span>
        </div>
        <div
          v-if="event.items"
          class="inst-drawer__stat"
        >
          <span class="inst-drawer__stat-label">8-K 条目</span>
          <span class="inst-drawer__stat-value">Items {{ event.items }}</span>
        </div>
        <div class="inst-drawer__stat">
          <span class="inst-drawer__stat-label">Accession No.</span>
          <span class="inst-drawer__stat-value">{{ event.id }}</span>
        </div>
      </div>

      <a
        class="inst-drawer__link"
        :href="event.url"
        target="_blank"
        rel="noopener noreferrer"
      >
        查看 EDGAR 原始披露文件 ›
      </a>

      <p class="inst-drawer__note">
        机构增持 BTC 等重大动向通常以 8-K（Items 7.01 / 8.01）公告披露；10-Q / 10-K
        为定期财报，财库持仓明细见其中的投资附注。数据来自 SEC EDGAR 官方接口。
      </p>
    </div>
  </BitvDrawer>
</template>

<script setup lang="ts">
import { computed } from "vue";

import BitvDrawer from "@/components/ui/bitv-drawer/index.vue";

import type { InstitutionFiling } from "../institution-feed";

defineOptions({ name: "InstitutionDrawer" });

const props = defineProps<{
  modelValue: boolean;
  event: InstitutionFiling | null;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
}>();

const FORM_DESC: Record<string, string> = {
  "8-K": "重大事项公告",
  "10-Q": "季度报告",
  "10-K": "年度报告",
  "6-K": "外国发行人披露",
};

const formDesc = computed(() =>
  props.event ? (FORM_DESC[props.event.form] ?? props.event.form) : "",
);

function dateText(ts: number): string {
  const date = new Date(ts);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
</script>

<style scoped lang="scss">
.inst-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
  font-variant-numeric: tabular-nums;
}

.inst-drawer__grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-3);
}

.inst-drawer__stat {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
}

.inst-drawer__stat-label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.inst-drawer__stat-value {
  font-size: var(--font-size-text-md);
  color: var(--fg-primary);
  word-break: break-all;
}

.inst-drawer__link {
  align-self: flex-start;
  font-size: var(--font-size-text-sm);
  color: var(--fg-link);
}

.inst-drawer__note {
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  color: var(--fg-tertiary);
}
</style>
