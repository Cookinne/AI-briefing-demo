<template>
  <section class="inst-card">
    <div class="inst-card__head">
      <h2 class="inst-card__title">证券机构动向</h2>
      <span class="inst-card__source">SEC EDGAR 官方披露 · 头部加密财库公司</span>
    </div>

    <template v-if="snapshot">
      <div class="inst-card__rows">
        <button
          v-for="event in snapshot.events"
          :key="event.id"
          type="button"
          class="inst-card__row"
          @click="emit('select', event)"
        >
          <span class="inst-card__row-main">
            <span class="inst-card__name">{{ event.company }}</span>
            <span
              class="inst-card__form"
              :class="{ 'inst-card__form--material': event.items.includes('8.01') }"
            >{{ event.form }}</span>
            <span
              v-if="event.items"
              class="inst-card__items"
            >Items {{ event.items }}</span>
          </span>
          <span class="inst-card__row-side">
            <span class="inst-card__ticker">{{ event.ticker }}</span>
            <span class="inst-card__time">{{ dateText(event.filedAt) }}</span>
          </span>
        </button>
      </div>

      <p class="inst-card__note">
        来自 SEC EDGAR 官方披露流（8-K 重大事项公告 / 10-Q / 10-K / 6-K），点击事件可查看 EDGAR 原始文件。
      </p>
    </template>
    <p
      v-else
      class="inst-card__empty"
    >
      机构披露数据加载中…
    </p>
  </section>
</template>

<script setup lang="ts">
import type {
  InstitutionFiling,
  InstitutionSnapshot,
} from "../institution-feed";

defineOptions({ name: "InstitutionCard" });

defineProps<{
  snapshot: InstitutionSnapshot | null;
}>();

const emit = defineEmits<{
  select: [event: InstitutionFiling];
}>();

function dateText(ts: number): string {
  const date = new Date(ts);
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}
</script>

<style scoped lang="scss">
.inst-card {
  padding: var(--spacing-4);
  background: var(--bg-surface);
  border: 1px solid var(--border-tertiary);
  border-radius: var(--radius-lg);
  font-variant-numeric: tabular-nums;
}

.inst-card__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--spacing-3);
  margin-bottom: var(--spacing-3);
}

.inst-card__title {
  font-size: var(--font-size-text-md);
  font-weight: 600;
  color: var(--fg-primary);
}

.inst-card__source {
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

.inst-card__rows {
  display: flex;
  flex-direction: column;
}

.inst-card__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-3);
  padding: var(--spacing-2) 0;
  background: transparent;
  border: none;
  border-top: 1px solid var(--border-tertiary);
  text-align: left;
  cursor: pointer;

  &:first-child {
    border-top: none;
  }

  &:hover {
    background: var(--bg-hover);
  }
}

.inst-card__row-main {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  min-width: 0;
}

.inst-card__name {
  overflow: hidden;
  font-size: var(--font-size-text-sm);
  font-weight: 500;
  color: var(--fg-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

// 8-K 重大事项（Items 含 8.01）高亮为品牌色徽标
.inst-card__form {
  flex-shrink: 0;
  padding: 0 var(--spacing-1);
  font-size: var(--font-size-text-xs);
  font-weight: 600;
  color: var(--fg-secondary);
  background: var(--bg-tertiary);
  border-radius: var(--radius-xs);
}

.inst-card__form--material {
  color: var(--fg-brand);
  background: var(--bg-info);
}

.inst-card__items {
  flex-shrink: 0;
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.inst-card__row-side {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  flex-shrink: 0;
}

.inst-card__ticker {
  font-size: var(--font-size-text-xs);
  color: var(--fg-secondary);
}

.inst-card__time {
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

.inst-card__note {
  margin-top: var(--spacing-3);
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  color: var(--fg-tertiary);
}

.inst-card__empty {
  padding: var(--spacing-6) 0;
  font-size: var(--font-size-text-sm);
  color: var(--fg-tertiary);
  text-align: center;
}
</style>
