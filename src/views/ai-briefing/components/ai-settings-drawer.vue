<template>
  <BitvDrawer
    :model-value="modelValue"
    title="AI 设置"
    direction="rtl"
    size="420px"
    rounded
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div class="settings-drawer">
      <label class="settings-drawer__field">
        <span class="settings-drawer__label">接口地址（OpenAI 兼容 chat/completions）</span>
        <input
          v-model.trim="draft.endpoint"
          type="text"
          class="settings-drawer__input"
        >
      </label>
      <div class="settings-drawer__row">
        <label class="settings-drawer__field">
          <span class="settings-drawer__label">模型</span>
          <input
            v-model.trim="draft.model"
            type="text"
            class="settings-drawer__input"
          >
        </label>
        <label class="settings-drawer__field">
          <span class="settings-drawer__label">API Key</span>
          <input
            v-model.trim="draft.apiKey"
            type="password"
            autocomplete="off"
            class="settings-drawer__input"
            placeholder="sk-..."
          >
        </label>
      </div>
      <div class="settings-drawer__divider" />
      <div class="settings-drawer__section">
        <span class="settings-drawer__section-title">显示偏好</span>
        <div class="settings-drawer__pref">
          <span class="settings-drawer__pref-label">涨跌幅 (%) 基准</span>
          <div class="settings-drawer__seg">
            <button
              type="button"
              class="settings-drawer__seg-btn"
              :class="{ 'settings-drawer__seg-btn--on': displayPrefs.baseline === '24h' }"
              @click="setBaseline('24h')"
            >
              近24小时
            </button>
            <button
              type="button"
              class="settings-drawer__seg-btn"
              :class="{ 'settings-drawer__seg-btn--on': displayPrefs.baseline === 'daily' }"
              @click="setBaseline('daily')"
            >
              当日开盘
            </button>
          </div>
        </div>
        <div class="settings-drawer__pref">
          <span class="settings-drawer__pref-label">图表时区</span>
          <div class="settings-drawer__seg">
            <button
              type="button"
              class="settings-drawer__seg-btn"
              :class="{ 'settings-drawer__seg-btn--on': displayPrefs.timezone === 'utc8' }"
              @click="setTimezone('utc8')"
            >
              UTC+8
            </button>
            <button
              type="button"
              class="settings-drawer__seg-btn"
              :class="{ 'settings-drawer__seg-btn--on': displayPrefs.timezone === 'utc' }"
              @click="setTimezone('utc')"
            >
              UTC
            </button>
            <button
              type="button"
              class="settings-drawer__seg-btn"
              :class="{ 'settings-drawer__seg-btn--on': displayPrefs.timezone === 'local' }"
              @click="setTimezone('local')"
            >
              本地
            </button>
          </div>
        </div>
        <p class="settings-drawer__pref-hint">
          「当日开盘」按图表时区的 00:00 起算涨跌幅（Binance 现货日线开盘价）；站内或 Binance
          无该币日线时回退近 24 小时。走势图暂不含时间轴。
        </p>
      </div>
      <div class="settings-drawer__foot">
        <button
          type="button"
          class="settings-drawer__save"
          @click="save"
        >
          保存设置
        </button>
        <span
          v-if="savedTip"
          class="settings-drawer__tip"
        >已保存到本机 localStorage</span>
      </div>
      <p class="settings-drawer__hint">
        默认经 vite 本地代理转发公司内部网关 llm.bitv-ex.com（模型
        glm5.3-flash）。换其他 OpenAI 兼容网关时，在 env/.env.development 配置
        LLM_PROXY_TARGET 并重启 dev server。API Key 仅保存在当前浏览器。
      </p>
    </div>
  </BitvDrawer>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";

import BitvDrawer from "@/components/ui/bitv-drawer/index.vue";

import {
  displayPrefs,
  type ChangeBaseline,
  type ChartTimezone,
} from "../market-data";

defineOptions({ name: "AiSettingsDrawer" });

const props = defineProps<{
  modelValue: boolean;
  /** 当前生效的 LLM 配置（父组件持有，保存时整体替换） */
  config: {
    endpoint: string;
    apiKey: string;
    model: string;
  };
}>();

const emit = defineEmits<{
  "update:modelValue": [value: boolean];
  /** 点击保存：携带编辑后的完整配置 */
  save: [config: typeof props.config];
}>();

// 编辑草稿：打开抽屉时从当前配置重置，取消即丢弃
const draft = ref({ ...props.config });
const savedTip = ref(false);
let savedTipTimer = 0;

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    draft.value = { ...props.config };
    savedTip.value = false;
    window.clearTimeout(savedTipTimer);
  },
);

function save() {
  emit("save", { ...draft.value });
  savedTip.value = true;
  window.clearTimeout(savedTipTimer);
  savedTipTimer = window.setTimeout(() => (savedTip.value = false), 2000);
}

// 显示偏好：直接改模块级单例（持久化在 market-data 内部完成），即时生效无需保存按钮
function setBaseline(baseline: ChangeBaseline) {
  displayPrefs.value = { ...displayPrefs.value, baseline };
}

function setTimezone(timezone: ChartTimezone) {
  displayPrefs.value = { ...displayPrefs.value, timezone };
}
</script>

<style scoped lang="scss">
.settings-drawer {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-5);
}

.settings-drawer__row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacing-4);
}

.settings-drawer__divider {
  height: 1px;
  background: var(--border-tertiary);
}

.settings-drawer__section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
}

.settings-drawer__section-title {
  font-size: var(--font-size-text-xs);
  font-weight: 600;
  color: var(--fg-quaternary);
}

.settings-drawer__pref {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-3);
}

.settings-drawer__pref-label {
  font-size: var(--font-size-text-sm);
  color: var(--fg-primary);
}

.settings-drawer__seg {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
}

.settings-drawer__seg-btn {
  padding: 3px var(--spacing-2-5);
  font-size: 12px;
  font-weight: 600;
  color: var(--fg-tertiary);
  background: none;
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    color: var(--fg-primary);
  }

  &--on {
    color: var(--fg-primary);
    background: var(--bg-surface);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--black-base) 12%, transparent);
  }
}

.settings-drawer__pref-hint {
  font-size: var(--font-size-text-xs);
  line-height: 1.7;
  color: var(--fg-tertiary);
}

.settings-drawer__field {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.settings-drawer__label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-secondary);
}

.settings-drawer__input {
  height: 36px;
  padding-inline: var(--spacing-3);
  font-size: var(--font-size-text-sm);
  color: var(--fg-primary);
  background: var(--bg-input-default);
  border: 1px solid var(--border-secondary);
  border-radius: var(--radius-sm);

  &:focus {
    border-color: var(--border-focus-ring);
    outline: none;
  }
}

.settings-drawer__foot {
  display: flex;
  align-items: center;
  gap: var(--spacing-3);
}

.settings-drawer__save {
  padding: 8px var(--spacing-4);
  font-size: var(--font-size-text-sm);
  font-weight: 500;
  color: var(--fg-white);
  background: var(--bg-brand-solid);
  border: none;
  border-radius: var(--radius-sm);
  cursor: pointer;

  &:hover {
    background: var(--bg-brand-solid-hover);
  }
}

.settings-drawer__tip {
  font-size: var(--font-size-text-xs);
  color: var(--fg-success);
}

.settings-drawer__hint {
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  color: var(--fg-tertiary);
}
</style>
