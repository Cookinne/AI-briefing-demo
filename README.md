# AI 行情简报 demo

独立运行的 AI 行情简报演示项目（从 bitv 主工程 `src/views/ai-briefing` 迁出）。

## 功能

- 主题生态投资 / 资金与持仓监控 / 今日机会 / 今日市场 AI 摘要（流式生成 + 数字回源校验）
- 大额动向轮播：Binance 合约强平流（wss 实时）+ Whale Alert 官方 TG 频道镜像
- 证券机构动向：SEC EDGAR 官方披露事件流（头部加密财库公司）
- 主题 / 合约 / 机构 / 大额事件均可下钻查看详情
- AI 摘要中的币种可新开标签页跳转现货占位页

## 数据源（全部真实公开数据）

| 数据 | 来源 |
| --- | --- |
| 主题行情 / 涨跌榜 | CoinGecko |
| 资金费率 / 持仓量 / 多空比 | Binance fapi |
| 站内口径行情（涨跌家数 / 成交额） | bitv dev 行情 ws |
| 恐贪指数 | alternative.me |
| 大额链上转账 | Whale Alert 官方 TG 频道镜像 |
| 强平事件 | Binance 合约强平流 wss |
| 机构披露 | SEC EDGAR |

## 运行

```bash
pnpm install
pnpm dev   # http://localhost:8081/ai-briefing
```

- 首次使用在页面「AI 设置」里填入 API Key（仅存浏览器 localStorage）
- 需要系统代理（Clash 等）开启：CoinGecko / Binance / t.me / Whale Alert 镜像均需代理
- LLM 默认经 vite 代理转发公司内部网关（`/api/llm/`），UA 白名单以 kilo 前缀覆写

## 说明

- 站内行情为 dev 环境测试盘口，与真实市场存在偏差；页面展示价格一律以
  CoinGecko / Binance 真实公开数据为准，站内数据仅用于自身口径指标
- SEC 机构动向为披露事件流（8-K/10-Q/10-K/6-K），无结构化持仓数字

## 部署（Cloudflare Workers，免费）

2026 版 Cloudflare 新建项目统一走 Workers 架构（Pages Functions 仅维护存量项目）。
代理逻辑在 `worker/index.ts`（Worker 入口）+ `wrangler.jsonc`（静态资产与路由配置），
转发核心复用 `functions/api/_lib.ts`；与 vite dev 的 `server.proxy` 一一对应：
本地开发走 vite 代理（`env/.env.development` + 本机代理），线上走 Worker
（Cloudflare 出口直连，无需本机代理）。

| Worker 路由 | 上游 | 对应 vite 代理 |
| --- | --- | --- |
| `/api/llm/*` | LLM 网关（环境变量） | `/api/llm/` |
| `/api/yahoo/*` | query1.finance.yahoo.com | `/api/yahoo/` |
| `/api/yahoo2/*` | query2.finance.yahoo.com | `/api/yahoo2/` |
| `/api/gnews/*` | news.google.com | `/api/gnews/` |
| `/api/whale-tg/*` | t.me/s | `/api/whale-tg/` |
| `/ws-market/*` | dev 行情 ws（WebSocket 转发） | `/ws-market/` |

`wrangler.jsonc` 关键配置：`assets.directory = ./dist`、
`run_worker_first = ["/api/*", "/ws-market/*"]`（API/WS 先进 Worker，其余路径
直接命中静态资产）、`not_found_handling = single-page-application`（history
路由 SPA 回退，刷新子路径不会 404）。

部署步骤：

1. Cloudflare Dashboard → Workers 和 Pages → Create → From Git repository →
   GitHub，选本仓库 main 分支
2. 构建配置：构建命令 `pnpm build`（Deploy command 保持默认
   `npx wrangler deploy`；项目名须与 `wrangler.jsonc` 的 `name` 一致；
   `.node-version` 已固定 Node 24）
3. 环境变量（生产与预览均需配置）：`LLM_PROXY_TARGET = https://llm.bitv-ex.com`
4. 部署完成后访问 `https://<project>.<subdomain>.workers.dev`

部署后数据源可用性：CoinGecko / Binance / alternative.me / SEC EDGAR 浏览器
直连正常；LLM / Yahoo / Google News / Whale Alert TG 经 Worker 转发正常；
站内行情 WS 经 Worker 的 WebSocket 转发连接 dev 行情（若 dev 行情域名
不可用，页面按既有降级逻辑提示「行情未连接」）。
