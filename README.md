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

## 部署（Cloudflare Pages，免费）

`functions/` 目录为 Cloudflare Pages Functions，与 vite dev 的 `server.proxy`
一一对应：本地开发走 vite 代理（`env/.env.development` + 本机代理），线上走
Functions（Cloudflare 出口直连，无需本机代理）。

| Functions 路由 | 上游 | 对应 vite 代理 |
| --- | --- | --- |
| `functions/api/llm/[[path]].ts` | LLM 网关（环境变量） | `/api/llm/` |
| `functions/api/yahoo/[[path]].ts` | query1.finance.yahoo.com | `/api/yahoo/` |
| `functions/api/yahoo2/[[path]].ts` | query2.finance.yahoo.com | `/api/yahoo2/` |
| `functions/api/gnews/[[path]].ts` | news.google.com | `/api/gnews/` |
| `functions/api/whale-tg/[[path]].ts` | t.me/s | `/api/whale-tg/` |
| `functions/ws-market/[[path]].ts` | dev 行情 ws（WebSocket 转发） | `/ws-market/` |

部署步骤：

1. Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git，
   选本仓库 main 分支
2. 构建配置：框架预设 Vite（构建命令 `pnpm build`，输出目录 `dist`；
   `.node-version` 已固定 Node 24）
3. 环境变量（生产与预览均需配置）：`LLM_PROXY_TARGET = https://llm.bitv-ex.com`
4. 部署完成后访问 `https://<project>.pages.dev`（history 路由由 Pages 的
   SPA 自动回退支持，刷新子路径不会 404）

部署后数据源可用性：CoinGecko / Binance / alternative.me / SEC EDGAR 浏览器
直连正常；LLM / Yahoo / Google News / Whale Alert TG 经 Functions 转发正常；
站内行情 WS 经 Functions 的 WebSocket 转发连接 dev 行情（若 dev 行情域名
不可用，页面按既有降级逻辑提示「行情未连接」）。
