// Yahoo Finance 美股行情转发（AI 摘要宏观数据）：对应 vite dev 的 /api/yahoo/ 代理。
// CF/UA 校验严格，覆写浏览器 UA；双域名容灾由前端降级逻辑控制（见 macro-feed.ts）
import { CHROME_UA, forward } from "../_lib";

export const onRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> =>
  forward(request, "https://query1.finance.yahoo.com", {
    stripPrefix: "/api/yahoo",
    userAgent: CHROME_UA,
  });
