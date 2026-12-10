<template>
  <div class="spot-placeholder">
    <h1 class="spot-placeholder__title">{{ symbol }}</h1>
    <p class="spot-placeholder__desc">
      现货交易页占位——独立 demo 项目不包含真实交易页，正式版本中此处跳转站内现货交易。
    </p>
    <button
      type="button"
      class="spot-placeholder__back"
      @click="router.back()"
    >
      返回 AI 行情简报
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();

const symbol = computed(() =>
  String(route.params.symbol ?? "").replace("_", "/").toUpperCase(),
);
</script>

<style scoped lang="scss">
.spot-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--spacing-4);
  min-height: 100vh;
  background: var(--bg-page);
}

.spot-placeholder__title {
  font-size: var(--font-size-display-md);
  font-weight: 600;
  color: var(--fg-primary);
  font-variant-numeric: tabular-nums;
}

.spot-placeholder__desc {
  font-size: var(--font-size-text-sm);
  color: var(--fg-secondary);
}

.spot-placeholder__back {
  padding: var(--spacing-2) var(--spacing-4);
  font-size: var(--font-size-text-sm);
  color: var(--fg-brand);
  background: var(--bg-surface);
  border: 1px solid var(--border-tertiary);
  border-radius: var(--radius-md);
  cursor: pointer;

  &:hover {
    background: var(--bg-hover);
  }
}
</style>
