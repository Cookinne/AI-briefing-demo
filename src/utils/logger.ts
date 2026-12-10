/**
 * 极简 logger：统一出口，避免业务代码直接散落 console 调试输出。
 *
 * log / debug 开关（localStorage "logger:debug"，最高优先级）：
 *  - "1" 任意环境输出
 *  - "0" 任意环境静默
 *  - 未设置：开发环境默认输出，生产静默
 * warn / error 始终保留（运行异常需可排查）
 */
const isDev = import.meta.env.DEV

const readFlag = (): string | null => {
  try {
    return window.localStorage.getItem("logger:debug")
  } catch {
    return null
  }
}

/** debug 输出判定：显式开关优先，未设置时按环境默认 */
const enabled = (): boolean => {
  const flag = readFlag()

  return flag === "1" || (flag === null && isDev)
}

export const logger = {
  log: (...args: unknown[]) => {
    if (enabled()) console.log(...args)
  },
  debug: (...args: unknown[]) => {
    if (enabled()) console.log(...args)
  },
  warn: (...args: unknown[]) => {
    console.warn(...args)
  },
  error: (...args: unknown[]) => {
    console.error(...args)
  },
}
