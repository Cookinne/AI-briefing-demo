// LLM 网关转发：对应 vite dev 的 /api/llm/ 代理。
// 网关地址经 Pages 环境变量 LLM_PROXY_TARGET 配置（缺省公司网关）；
// 公司网关校验 UA，需覆写（与 vite.config.ts 的 configure 逻辑一致）
import { forward } from "../_lib";

interface FunctionContext {
  request: Request;
  env: Record<string, string | undefined>;
}

export const onRequest = async ({
  request,
  env,
}: FunctionContext): Promise<Response> => {
  const target = env.LLM_PROXY_TARGET || "https://llm.bitv-ex.com";
  return forward(request, target, {
    stripPrefix: "/api/llm",
    userAgent: target.includes("llm.bitv-ex.com")
      ? "kilo/1.0 (ai-briefing-demo)"
      : undefined,
  });
};
