import { computed, ref, watchEffect } from "vue";

/**
 * 明暗模式偏好：默认跟随系统（prefers-color-scheme），手动切换后固定进 localStorage
 * 生效模式挂 html[data-theme="dark"]（semantic.scss 约定：:root 为 Light，Dark 覆盖）
 * STORAGE_KEY 与 index.html 防闪内联脚本一致，修改须两处同步
 */
const STORAGE_KEY = "theme:mode";

type ThemeMode = "light" | "dark" | "system";

function readStoredMode(): ThemeMode {
  const raw = localStorage.getItem(STORAGE_KEY);
  return raw === "light" || raw === "dark" ? raw : "system";
}

const mode = ref<ThemeMode>(readStoredMode());

// 系统明暗实时跟随：system 偏好下系统切换时立即生效
const systemQuery = window.matchMedia("(prefers-color-scheme: dark)");
const systemDark = ref(systemQuery.matches);
systemQuery.addEventListener("change", (event) => {
  systemDark.value = event.matches;
});

const isDark = computed(() =>
  mode.value === "system" ? systemDark.value : mode.value === "dark",
);

// 生效模式写入 html；Light 为 :root 默认，移除属性即可
watchEffect(() => {
  if (isDark.value) {
    document.documentElement.dataset.theme = "dark";
  } else {
    delete document.documentElement.dataset.theme;
  }
});

function setThemeMode(next: ThemeMode) {
  mode.value = next;
  if (next === "system") {
    localStorage.removeItem(STORAGE_KEY);
  } else {
    localStorage.setItem(STORAGE_KEY, next);
  }
}

function toggleTheme() {
  setThemeMode(isDark.value ? "light" : "dark");
}

export function useTheme() {
  return { themeMode: mode, isDark, setThemeMode, toggleTheme };
}
