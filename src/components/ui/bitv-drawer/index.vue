<script lang="ts">
/**
 * 模块级共享状态（参考 element-ui 弹层机制）：
 * - openCount：控制 body 滚动锁定，全部弹层关闭后才解锁
 * - modalStack：已打开弹窗栈，Esc 仅关闭最上层（层级叠加时后开者在上）
 */
let openCount = 0;

interface ModalStackEntry {
  zIndex: number;
}

const modalStack: ModalStackEntry[] = [];
</script>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useSlots, watch } from "vue";

import { nextZIndex } from "@/composables/useZIndex";
import SvgIcon from "../svg-icon/index.vue";

defineOptions({ name: "BitvDrawer" });

/** 兼容旧抽屉 API 的方向值：弹窗形态不再区分方向，仅保留类型供既有调用不报错 */
type DrawerDirection = "rtl" | "ltr" | "ttb" | "btt";

const props = withDefaults(
  defineProps<{
    /** 双向绑定：是否显示 */
    modelValue: boolean;
    /** 弹窗标题 */
    title?: string;
    /** 已废弃：弹窗形态居中显示，不再区分方向（保留仅为兼容旧调用） */
    direction?: DrawerDirection;
    /** 面板宽度：数字按 px，字符串原样作为 CSS 宽度（默认 "30%"），不超过视口 */
    size?: string | number;
    /** 是否显示右上角关闭按钮 */
    showClose?: boolean;
    /** 是否显示遮罩 */
    modal?: boolean;
    /** 点击遮罩是否关闭 */
    closeOnClickModal?: boolean;
    /** 按 Esc 是否关闭（多层叠加时仅关闭最上层） */
    closeOnPressEscape?: boolean;
    /** 是否传送至 body（避免父级 transform/overflow/层叠上下文影响） */
    appendToBody?: boolean;
    /** 已废弃：弹窗恒为圆角面板（保留仅为兼容旧调用） */
    rounded?: boolean;
    /** 关闭时是否销毁默认插槽内容 */
    destroyOnClose?: boolean;
    /** 关闭前拦截：不调用 done() 则不关闭 */
    beforeClose?: (done: () => void) => void;
  }>(),
  {
    title: "",
    direction: "rtl",
    size: "30%",
    showClose: true,
    modal: true,
    closeOnClickModal: true,
    closeOnPressEscape: true,
    appendToBody: true,
    rounded: false,
    destroyOnClose: false,
  },
);

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  open: [];
  opened: [];
  close: [];
  closed: [];
}>();

const visible = ref(false);
/** 打开时取号的全局层级（2000 起自增） */
const zIndex = ref(0);
/** 默认插槽是否已渲染（配合 destroyOnClose，离开动画结束后再销毁） */
const rendered = ref(false);

const panelSize = computed(() => {
  if (typeof props.size === "number") return `${props.size}px`;
  return props.size;
});

/** 弹窗宽度：size 作为面板宽，超出视口时收缩留出边距 */
const panelStyle = computed(() => ({
  width: `min(${panelSize.value}, calc(100vw - 24px))`,
}));

const showHeader = computed(
  () =>
    props.showClose || !!props.title || !!useSlots().title || !!useSlots().header,
);

/** 请求关闭：走 beforeClose 拦截，最终通过 v-model 通知父组件 */
function requestClose() {
  if (props.beforeClose) {
    props.beforeClose(doClose);
  } else {
    doClose();
  }
}

function doClose() {
  emit("update:modelValue", false);
}

/** 本实例在弹窗栈中的条目 */
let stackEntry: ModalStackEntry | undefined;

function onKeydown(event: KeyboardEvent) {
  if (event.key !== "Escape" || !props.closeOnPressEscape) return;
  // 多层叠加时只有最上层响应 Esc
  if (modalStack[modalStack.length - 1] === stackEntry) {
    event.stopPropagation();
    requestClose();
  }
}

function openDrawer() {
  if (visible.value) return;
  visible.value = true;
  rendered.value = true;
  zIndex.value = nextZIndex();
  stackEntry = { zIndex: zIndex.value };
  modalStack.push(stackEntry);
  emit("open");

  openCount++;
  if (openCount === 1) document.body.style.overflow = "hidden";
  document.addEventListener("keydown", onKeydown);
}

function closeDrawer() {
  if (!visible.value) return;
  visible.value = false;
  const index = modalStack.indexOf(stackEntry!);
  if (index !== -1) modalStack.splice(index, 1);
  stackEntry = undefined;
  emit("close");

  openCount--;
  if (openCount === 0) document.body.style.overflow = "";
  document.removeEventListener("keydown", onKeydown);
}

watch(
  () => props.modelValue,
  (value) => {
    if (value) openDrawer();
    else closeDrawer();
  },
  { immediate: true },
);

onBeforeUnmount(() => {
  if (!visible.value) return;
  const index = modalStack.indexOf(stackEntry!);
  if (index !== -1) modalStack.splice(index, 1);
  stackEntry = undefined;
  visible.value = false;

  openCount--;
  if (openCount === 0) document.body.style.overflow = "";
  document.removeEventListener("keydown", onKeydown);
});
</script>

<template>
  <Teleport
    to="body"
    :disabled="!appendToBody"
  >
    <Transition
      name="bitv-drawer"
      @after-enter="emit('opened')"
      @after-leave="emit('closed'); rendered = false"
    >
      <div
        v-if="visible"
        class="bitv-drawer"
        :style="{ zIndex }"
        @click.self="closeOnClickModal && requestClose()"
      >
        <div
          v-if="modal"
          class="bitv-drawer__overlay"
        />
        <div
          class="bitv-drawer__panel"
          role="dialog"
          aria-modal="true"
          :aria-label="title || undefined"
          :style="panelStyle"
        >
          <header
            v-if="showHeader"
            class="bitv-drawer__header"
          >
            <div class="bitv-drawer__title">
              <slot name="header">
                <slot name="title">
                  {{ title }}
                </slot>
              </slot>
            </div>
            <button
              v-if="showClose"
              type="button"
              class="bitv-drawer__close"
              :aria-label="'关闭'"
              @click="requestClose"
            >
              <SvgIcon
                name="x"
                size="var(--size-6)"
              />
            </button>
          </header>

          <div
            v-if="rendered || !destroyOnClose"
            class="bitv-drawer__body"
          >
            <slot />
          </div>

          <footer
            v-if="$slots.footer"
            class="bitv-drawer__footer"
          >
            <slot name="footer" />
          </footer>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style lang="scss" scoped>
// 居中弹窗：全屏遮罩容器 + 居中面板，内部滚动
.bitv-drawer {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px;
  overflow: hidden;

  &__overlay {
    position: fixed;
    inset: 0;
    z-index: 0;
    pointer-events: none;
    background: var(--bg-overlay);
  }

  &__panel {
    position: relative;
    z-index: 1;
    display: flex;
    flex-direction: column;
    flex-shrink: 0;
    max-width: 100%;
    max-height: min(86vh, calc(100vh - 24px));
    max-height: min(86dvh, calc(100dvh - 24px));
    overflow: hidden;
    background: var(--bg-surface-pop);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-overlay);
  }

  &__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--spacing-2);
    flex-shrink: 0;
    padding: var(--spacing-5) var(--spacing-5) 0;
  }

  &__title {
    display: flex;
    align-items: center;
    gap: var(--spacing-2);
    min-width: 0;
    font-size: var(--font-size-display-xs);
    font-weight: var(--font-weight-semibold);
    color: var(--fg-primary);
  }

  &__close {
    display: flex;
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
    width: 34px; // 设计稿标注 34px，尺寸 token 无该档位
    height: 34px;
    border-radius: var(--radius-md);
    color: var(--fg-primary);
    cursor: pointer;

    &:hover {
      background: var(--bg-hover);
    }

    &:focus-visible {
      outline: none;
      box-shadow: 0 0 0 4px var(--bg-focus-ring);
    }
  }

  &__body {
    flex: 1;
    overflow-y: auto;
    padding: var(--spacing-4) var(--spacing-5) var(--spacing-5);
    color: var(--fg-primary);
  }

  &__footer {
    display: flex;
    gap: var(--spacing-3);
    flex-shrink: 0;
    padding: var(--spacing-3) var(--spacing-5) var(--spacing-5);

    > * {
      flex: 1;
    }
  }
}

// 弹窗动画：遮罩淡入淡出，面板上浮 + 缩放
.bitv-drawer-enter-active,
.bitv-drawer-leave-active {
  transition: opacity 0.25s ease;

  .bitv-drawer__panel {
    transition:
      transform 0.25s ease,
      opacity 0.25s ease;
  }
}

.bitv-drawer-enter-from,
.bitv-drawer-leave-to {
  opacity: 0;

  .bitv-drawer__panel {
    opacity: 0;
    transform: translateY(16px) scale(0.97);
  }
}
</style>
