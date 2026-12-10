import { ref } from "vue";

/**
 * 全局 toast 通知：模块级单例，任意组件 push 后由挂载在根部的 AppToast 渲染
 * 自动 4s 过期；消息类型决定左侧色条（success/error/info）
 */
export interface ToastItem {
  id: number;
  message: string;
  type: "success" | "error" | "info";
}

const toasts = ref<ToastItem[]>([]);

let seq = 0;

function push(message: string, type: ToastItem["type"] = "info") {
  const id = ++seq;
  toasts.value = [...toasts.value, { id, message, type }];
  window.setTimeout(() => dismiss(id), 4000);
}

function dismiss(id: number) {
  toasts.value = toasts.value.filter((toast) => toast.id !== id);
}

export function useToast() {
  return { toasts, push, dismiss };
}
