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
