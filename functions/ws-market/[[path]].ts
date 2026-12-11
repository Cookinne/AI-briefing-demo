// 站内行情 WebSocket 转发：浏览器 → Function → wss://zh-api-cloud.dev.bitv-ex.com。
// 对应 vite dev 的 /ws-market/（ws:true）代理；Workers WebSocketPair 双向透传，
// 上游握手完成前到达的订阅消息先入缓冲队列，open 后按序补发。
// 行情帧为 gzip 二进制帧，原样透传由前端自行解压（见 src/stores/ws.ts）

const UPSTREAM_ORIGIN = "wss://zh-api-cloud.dev.bitv-ex.com";

interface MessageData {
  data: string | ArrayBuffer;
}

interface CloseData {
  code: number;
  reason: string;
}

export const onRequest = async ({
  request,
}: {
  request: Request;
}): Promise<Response> => {
  const upgrade = request.headers.get("upgrade")?.toLowerCase();
  if (upgrade !== "websocket") {
    return new Response("Expected WebSocket upgrade", { status: 426 });
  }

  const url = new URL(request.url);
  const upstreamPath =
    url.pathname.replace(/^\/ws-market/, "") + url.search;
  const upstream = new WebSocket(`${UPSTREAM_ORIGIN}${upstreamPath}`);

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
  upstream.addEventListener("message", (event: MessageData) => {
    server.send(event.data);
  });
  upstream.addEventListener("close", (event: CloseData) => {
    server.close(event.code, event.reason);
  });
  upstream.addEventListener("error", () => {
    server.close(1011, "upstream error");
  });

  server.addEventListener("message", (event: MessageData) => {
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.send(event.data);
    } else {
      pending.push(event.data);
    }
  });

  return new Response(null, { status: 101, webSocket: client });
};
