/// <reference types="vite/client" />

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}

interface ImportMetaEnv {
  /** LLM 网关代理目标（OpenAI 兼容，缺省公司内部网关） */
  readonly LLM_PROXY_TARGET?: string
  /** Node 出外网代理地址（缺省本机 Clash 端口） */
  readonly WHALE_TG_PROXY?: string
}
