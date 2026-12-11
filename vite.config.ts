import { fileURLToPath, URL } from "node:url";

import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import { HttpsProxyAgent } from "https-proxy-agent";
import type { ProxyOptions } from "vite";

const envDir = fileURLToPath(new URL("./env", import.meta.url));

// 独立 demo：LLM 网关与 Whale Alert TG 镜像的本地代理。
// Node 出外网需走本地代理（缺省本机 Clash 端口）；代理不可达时对应模块自动降级置空
function createProxy(mode: string): Record<string, ProxyOptions> {
  const env = loadEnv(mode, envDir, "");
  const devProxyAgent = new HttpsProxyAgent(
    env.WHALE_TG_PROXY || "http://127.0.0.1:7890",
  );
  const llmProxyTarget = env.LLM_PROXY_TARGET || "https://llm.bitv-ex.com";

  return {
    "/api/llm/": {
      target: llmProxyTarget,
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/llm\//, ""),
      configure(llmProxy) {
        llmProxy.on("proxyReq", (proxyReq) => {
          if (llmProxyTarget.includes("llm.bitv-ex.com")) {
            proxyReq.setHeader(
              "User-Agent",
              "kilo/1.0 (ai-briefing-demo)",
            );
          }
        });
      },
    },
    "/api/whale-tg/": {
      target: "https://t.me",
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/whale-tg/, "/s"),
      agent: devProxyAgent,
    },
    // 站内行情 ws 经 vite 升级转发（ws: true）：浏览器直连 dev 行情 ws 会被
    // 本机系统代理 / 来源校验拦住，node 侧直连可达（配置见 src/stores/ws.ts）
    "/ws-market/": {
      target: "wss://zh-api-cloud.dev.bitv-ex.com",
      changeOrigin: true,
      ws: true,
      rewrite: (path: string) => path.replace(/^\/ws-market/, ""),
    },
    // Yahoo Finance 美股行情（AI 摘要宏观数据）：CF/UA 校验严格，代理层覆写 UA；
    // node 侧出外网与浏览器一致需走本地代理 agent。双域名容灾：query1 限流（429）时
    // 由前端自动降级到 query2（见 macro-feed.ts）
    "/api/yahoo/": {
      target: "https://query1.finance.yahoo.com",
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/yahoo/, ""),
      agent: devProxyAgent,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "*/*",
      },
    },
    "/api/yahoo2/": {
      target: "https://query2.finance.yahoo.com",
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/yahoo2/, ""),
      agent: devProxyAgent,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36",
        Accept: "*/*",
      },
    },
    // Google News RSS 中文财经头条（AI 摘要「今日关注」素材）：Google 域名 node 侧需本地代理
    "/api/gnews/": {
      target: "https://news.google.com",
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/gnews/, ""),
      agent: devProxyAgent,
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  return {
    plugins: [vue()],
    envDir,
    server: {
      // 默认 9527；被占用时 vite 自动 +1 递增找空闲端口（strictPort 关闭）
      port: 9527,
      strictPort: false,
      proxy: createProxy(mode),
    },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
  };
});
