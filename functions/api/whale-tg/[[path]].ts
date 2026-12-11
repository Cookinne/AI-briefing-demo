// Whale Alert 官方 TG 频道镜像转发：对应 vite dev 的 /api/whale-tg/ 代理。
// 路径重写与 vite 一致：/api/whale-tg/whale_alert_io → t.me/s/whale_alert_io；
// Cloudflare 出口海外网络直连 t.me，不再需要本机代理（WHALE_TG_PROXY 仅 dev 有效）
import { forward } from "../_lib";

export const onRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> =>
  forward(request, "https://t.me", {
    stripPrefix: "/api/whale-tg",
    prefixTarget: "/s",
  });
