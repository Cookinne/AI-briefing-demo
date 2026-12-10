<template>
  <Teleport to="body">
    <div class="app-toast">
      <TransitionGroup name="app-toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="app-toast__item"
          :class="`app-toast__item--${toast.type}`"
          @click="dismiss(toast.id)"
        >
          <span class="app-toast__bar" />
          <span class="app-toast__text">{{ toast.message }}</span>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { useToast } from "@/composables/useToast";

defineOptions({ name: "AppToast" });

const { toasts, dismiss } = useToast();
</script>

<style scoped lang="scss">
.app-toast {
  position: fixed;
  z-index: 4000;
  top: var(--spacing-4);
  left: 50%;
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
  align-items: center;
  pointer-events: none;
  transform: translateX(-50%);
}

.app-toast__item {
  display: flex;
  align-items: stretch;
  gap: var(--spacing-2);
  max-width: min(90vw, 480px);
  padding: var(--spacing-2-5) var(--spacing-4) var(--spacing-2-5) 0;
  font-size: var(--font-size-text-sm);
  color: var(--fg-primary);
  background: var(--bg-surface-pop);
  border: 1px solid var(--border-secondary);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-overlay);
  cursor: pointer;
  pointer-events: auto;
  backdrop-filter: blur(12px);
}

.app-toast__bar {
  width: 3px;
  background: var(--fg-quaternary);
  border-radius: var(--radius-full);

  .app-toast__item--success & {
    background: var(--fg-success);
  }

  .app-toast__item--error & {
    background: var(--fg-error);
  }

  .app-toast__item--info & {
    background: var(--fg-brand);
  }
}

.app-toast__text {
  line-height: 1.5;
  overflow-wrap: anywhere;
}

// 进出动画：顶部下滑 + 渐隐
.app-toast-enter-active,
.app-toast-leave-active {
  transition:
    opacity 0.28s ease,
    transform 0.28s ease;
}

.app-toast-enter-from {
  opacity: 0;
  transform: translateY(-12px);
}

.app-toast-leave-to {
  opacity: 0;
  transform: translateY(-8px);
}
</style>
