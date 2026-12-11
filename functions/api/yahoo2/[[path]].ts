// Yahoo Finance 备用域名转发（query1 限流时前端自动降级到 query2）
import { CHROME_UA, forward } from "../_lib";

export const onRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> =>
  forward(request, "https://query2.finance.yahoo.com", {
    stripPrefix: "/api/yahoo2",
    userAgent: CHROME_UA,
  });
