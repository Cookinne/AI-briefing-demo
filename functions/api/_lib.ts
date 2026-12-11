// Cloudflare Pages Functions 通用转发：生产环境把 /api/* 代理请求转发到上游真实域名。
// 与 vite dev 的 server.proxy（见 vite.config.ts）行为等价：本地开发走 vite 代理，
// Pages 部署走本目录 Functions；目标域名在 Cloudflare 出口直连可达，无需本机代理。

interface ForwardOptions {
  /** 要剥离的同源前缀，如 "/api/llm" */
  stripPrefix: string;
  /** 剥离前缀后回填的路径前缀（whale-tg 用：/api/whale-tg/x → /s/x） */
  prefixTarget?: string;
  /** 覆写 User-Agent；缺省 kilo 标识 UA（t.me / Google RSS 等无 UA 校验的源够用） */
  userAgent?: string;
}

/** 透传给上游的请求头白名单：LLM 鉴权头 authorization 必须保留 */
const PASSTHROUGH_HEADERS = [
  "content-type",
  "accept",
  "authorization",
  "x-requested-with",
] as const;

export const CHROME_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export async function forward(
  request: Request,
  origin: string,
  options: ForwardOptions,
): Promise<Response> {
  const url = new URL(request.url);
  const targetPath =
    (options.prefixTarget ?? "") + url.pathname.slice(options.stripPrefix.length);
  const target = `${origin}${targetPath}${url.search}`;

  const headers = new Headers();
  for (const name of PASSTHROUGH_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("User-Agent", options.userAgent ?? "kilo/1.0 (ai-briefing-demo)");

  // body 用 ReadableStream 透传：LLM SSE 流式响应经 Workers body 转发天然支持
  const response = await fetch(target, {
    method: request.method,
    headers,
    body:
      request.method === "GET" || request.method === "HEAD"
        ? undefined
        : request.body,
    redirect: "follow",
  });

  // 响应头过滤：Workers fetch 已解压 body，透传 content-encoding/length 会错乱；
  // CF 专有头与上游 set-cookie 不下发（避免把网关 cookie 写到 pages.dev 域上）
  const responseHeaders = new Headers();
  for (const [name, value] of response.headers) {
    const lower = name.toLowerCase();
    if (
      lower === "content-encoding" ||
      lower === "content-length" ||
      lower === "set-cookie" ||
      lower.startsWith("cf-")
    ) {
      continue;
    }
    responseHeaders.set(name, value);
  }
  return new Response(response.body, {
    status: response.status,
    headers: responseHeaders,
  });
}
