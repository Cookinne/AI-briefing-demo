// Google News RSS 中文财经头条转发（AI 摘要「今日关注」素材）：
// 对应 vite dev 的 /api/gnews/ 代理；Cloudflare 出口直连 Google 域名，无需本机代理
import { forward } from "../_lib";

export const onRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> =>
  forward(request, "https://news.google.com", {
    stripPrefix: "/api/gnews",
  });
