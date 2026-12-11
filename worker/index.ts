// Cloudflare Worker 入口：合并原 Pages Functions（functions/ 目录）的全部代理路由。
// 2026 版 Cloudflare 新建项目统一走 Workers 架构，Pages Functions 不再可用；
// /api/* 与 /ws-market/* 经 wrangler.jsonc 的 run_worker_first 先进 Worker，
// 其余路径直接命中 dist 静态资产并由 SPA 回退兜底。

import { CHROME_UA, forward } from "../functions/api/_lib";

interface Env {
  /** LLM 网关地址（Cloudflare 项目变量），缺省公司内部网关 */
  LLM_PROXY_TARGET?: string;
  /** 静态资产绑定（wrangler.jsonc assets.binding） */
  ASSETS: Fetcher;
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url);

    if (pathname === "/ws-market" || pathname.startsWith("/ws-market/")) {
      return handleWsMarket(request);
    }

    if (pathname.startsWith("/api/llm/")) {
      // LLM 网关：地址经项目变量配置；公司网关校验 UA，需覆写（与 vite.config.ts 一致）
      const target = env.LLM_PROXY_TARGET || "https://llm.bitv-ex.com";
      return forward(request, target, {
        stripPrefix: "/api/llm",
        userAgent: target.includes("llm.bitv-ex.com")
          ? "kilo/1.0 (ai-briefing-demo)"
          : undefined,
      });
    }

    // Yahoo Finance 双域名容灾（query1 限流时前端自动降级 query2，见 macro-feed.ts）
    if (pathname.startsWith("/api/yahoo2/")) {
      return forward(request, "https://query2.finance.yahoo.com", {
        stripPrefix: "/api/yahoo2",
        userAgent: CHROME_UA,
      });
    }
    if (pathname.startsWith("/api/yahoo/")) {
      return forward(request, "https://query1.finance.yahoo.com", {
        stripPrefix: "/api/yahoo",
        userAgent: CHROME_UA,
      });
    }

    if (pathname.startsWith("/api/gnews/")) {
      return forward(request, "https://news.google.com", {
        stripPrefix: "/api/gnews",
      });
    }

    // 路径重写与 vite 代理一致：/api/whale-tg/x → t.me/s/x
    if (pathname.startsWith("/api/whale-tg/")) {
      return forward(request, "https://t.me", {
        stripPrefix: "/api/whale-tg",
        prefixTarget: "/s",
      });
    }

    // 未匹配的路径（含未知 /api 子路径）交给静态资产处理
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

// 站内行情 WebSocket 转发：浏览器 → Worker → wss://zh-api-cloud.dev.bitv-ex.com。
// Workers WebSocketPair 双向透传，上游握手完成前到达的订阅消息先入缓冲队列，
// open 后按序补发；行情帧为 gzip 二进制帧，原样透传由前端自行解压（见 src/stores/ws.ts）
function handleWsMarket(request: Request): Response {
  const upgrade = request.headers.get("upgrade")?.toLowerCase();
  if (upgrade !== "websocket") {
    return new Response("Expected WebSocket upgrade", { status: 426 });
  }

  const url = new URL(request.url);
  const upstreamPath = url.pathname.replace(/^\/ws-market/, "") + url.search;
  const upstream = new WebSocket(
    `wss://zh-api-cloud.dev.bitv-ex.com${upstreamPath}`,
  );

  const pair = new WebSocketPair();
  const client = pair[0];
  const server = pair[1];
  server.accept();

  const pending: (string | ArrayBuffer)[] = [];

  upstream.addEventListener("open", () => {
    for (const data of pending.splice(0)) {
      upstream.send(data);
    }
  });
  upstream.addEventListener("message", (event) => {
    server.send(event.data);
  });
  upstream.addEventListener("close", (event) => {
    server.close(event.code, event.reason);
  });
  upstream.addEventListener("error", () => {
    server.close(1011, "upstream error");
  });

  server.addEventListener("message", (event) => {
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.send(event.data);
    } else {
      pending.push(event.data);
    }
  });

  return new Response(null, { status: 101, webSocket: client });
}
