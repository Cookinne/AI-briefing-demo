<!-- eslint-disable vue/multi-word-component-names -->
<template>
  <div
    class="briefing"
    :class="{ 'briefing--custom': layoutMode === 'custom' }"
  >
    <header class="briefing__header">
      <div class="briefing__header-row">
        <h1 class="briefing__title">AI 行情简报</h1>
        <div class="briefing__header-actions">
          <button
            type="button"
            class="briefing__btn briefing__btn--ghost briefing__btn--icon briefing__btn--search"
            title="搜索与快捷操作（Cmd/Ctrl+K）"
            @click="paletteOpen = true"
          >
            <SvgIcon
              name="search"
              size="16px"
            />
            <span class="briefing__btn-text">搜索</span>
            <kbd class="briefing__kbd">⌘K</kbd>
          </button>
          <div
            class="briefing__layout-switch"
            role="group"
            aria-label="布局模式"
          >
            <button
              type="button"
              class="briefing__layout-btn"
              :class="{ 'briefing__layout-btn--on': layoutMode === 'classic' }"
              @click="setLayoutMode('classic')"
            >
              经典
            </button>
            <button
              type="button"
              class="briefing__layout-btn"
              :class="{ 'briefing__layout-btn--on': layoutMode === 'custom' }"
              @click="setLayoutMode('custom')"
            >
              自定义
            </button>
          </div>
          <button
            type="button"
            class="briefing__btn briefing__btn--ghost briefing__btn--icon briefing__btn--icon-only"
            title="AI 设置（接口地址 / 模型 / API Key）"
            @click="settingsOpen = true"
          >
            <SvgIcon
              name="gear"
              size="16px"
            />
          </button>
          <button
            type="button"
            class="briefing__btn briefing__btn--ghost briefing__btn--icon"
            :title="isDark ? '切换为日间模式' : '切换为夜间模式'"
            @click="toggleTheme"
          >
            <SvgIcon
              :name="isDark ? 'sun' : 'moon'"
              size="16px"
            />
            <span class="briefing__btn-text">{{ isDark ? "日间模式" : "夜间模式" }}</span>
          </button>
          <span
            class="briefing__live"
            :class="{
              'briefing__live--on': liveTickerCount > 0,
              'briefing__live--connecting': liveTickerCount === 0 && market.connected,
            }"
            :title="liveTickerCount > 0
              ? '站内行情 ws 已连接并收到推送'
              : market.connected
                ? '行情连接已建立，等待推送'
                : '行情未连接（检查网络或代理）'"
          >
            <span class="briefing__live-dot" />
            <span class="briefing__btn-text">{{ liveTickerCount > 0 ? "行情实时" : market.connected ? "连接中" : "行情未连接" }}</span>
          </span>
          <span
            v-if="lastUpdated && !loading"
            class="briefing__updated"
          >更新于 {{ lastUpdated }}</span>
          <button
            type="button"
            class="briefing__btn briefing__btn--ghost"
            :disabled="loading"
            @click="loadAll"
          >
            {{ loading ? "刷新中…" : "刷新数据" }}
          </button>
        </div>
      </div>
      <p class="briefing__desc">
        主题生态 · 资金与持仓 · 今日机会 · AI 摘要 —— 全部为真实公开数据，点击主题与合约可下钻，AI
        摘要中的币种可直达现货页。
      </p>
      <details class="briefing__about">
        <summary>数据源与使用说明</summary>
        <p>
          站内实时行情（1s 推送）+ Binance 合约 + CoinGecko + alternative.me + SEC EDGAR +
          Whale Alert（TG 镜像）。顶部大额动向轮播为 Binance 合约强平流与链上鲸鱼转账，点击可下钻详情。
        </p>
        <p>
          数据源为境外站点，演示机器需开启系统代理；接口失败时对应模块置空并提示，不出假数据。随时按
          Cmd/Ctrl+K 唤起搜索面板，右上角可切换经典 / 自定义（拖拽）布局。
        </p>
        <p>
          站内行情为 1s 实时推送；外部数据（CoinGecko / Binance 合约等）每 5
          分钟自动刷新，切回页面时立即补拉。
        </p>
      </details>
      <p
        v-if="extError"
        class="briefing__error"
      >
        <SvgIcon
          name="alert"
          size="14px"
        />
        <span>{{ extError }}</span>
      </p>
    </header>

    <p
      v-if="layoutMode === 'custom'"
      class="briefing__layout-hint"
    >
      自定义布局：按住模块拖动换位 —— 通栏模块上下排序，双栏卡片可跨栏拖动，自动保存
    </p>

    <!-- 顶部通栏区：跑马灯 / 概览 / 热力图 / 大额动向（自定义模式可上下拖拽换位） -->
    <div
      class="briefing__zone"
      :class="zoneClass('top')"
      @dragover="onZoneDragover($event, 'top')"
      @dragleave="onZoneDragleave($event, 'top')"
      @drop="onZoneDrop($event, 'top')"
    >
      <div
        v-for="(id, index) in zones.top"
        :key="id"
        class="briefing__module"
        :class="moduleClass(id, 'top', index)"
        :draggable="layoutMode === 'custom'"
        @dragstart="onDragStart($event, id)"
        @dragend="onDragEnd"
      >
        <span
          class="briefing__module-grip"
          aria-hidden="true"
        ><SvgIcon name="grip" /></span>
        <!-- 实时行情跑马灯：站内成交额 Top12，1s 推送 -->
        <MarketPulse
          v-if="id === 'pulse'"
          :tickers="market.tickers"
          :jumpable="jumpableSymbols"
          @jump="jumpToSpot"
        />
        <!-- 市场概览条 -->
        <section
          v-else-if="id === 'overview'"
          class="briefing__card briefing__overview-card"
        >
          <div class="briefing__overview">
            <div class="briefing__overview-item">
              <span class="briefing__overview-label">站内 USDT 交易对</span>
              <span class="briefing__overview-value">
                <span class="briefing__overview-up">{{ breadthStat.up }}</span>
                <span class="briefing__overview-sep">/</span>
                <span class="briefing__overview-down">{{ breadthStat.down }}</span>
                <span class="briefing__overview-sep">/</span>
                {{ breadthStat.flat }}
              </span>
              <span class="briefing__overview-sub">涨 / 跌 / 平</span>
            </div>
            <div class="briefing__overview-item">
              <span class="briefing__overview-label">站内 24h 成交额</span>
              <span class="briefing__overview-value">${{ totalVolumeText }}</span>
              <span class="briefing__overview-sub">实时（1s 推送）</span>
            </div>
            <div class="briefing__overview-item briefing__overview-item--gauge">
              <span class="briefing__overview-label">恐贪指数</span>
              <FearGreedGauge
                :value="fearGreed?.value ?? null"
                :prev-value="fearGreedPrev"
                :label-zh="fearGreed?.labelZh ?? ''"
                :history="fngHistory"
              />
            </div>
          </div>
        </section>
        <!-- 市场热力图：矩形树图（面积=市值/交易量可切换，颜色=24h 涨跌强度） -->
        <section
          v-else-if="id === 'heatmap'"
          class="briefing__card"
        >
          <div class="briefing__card-head">
            <h2 class="briefing__card-title">
              市场热力图
              <span class="briefing__heat-badge">市值 Top24</span>
            </h2>
            <span class="briefing__sub">颜色=24h 涨跌 · 点击可交易币种直达现货</span>
          </div>
          <MarketHeatmap
            :coins="heatCoins"
            :jumpable="jumpableSymbols"
            :empty-text="loading ? '加载 CoinGecko 市值数据中…' : '数据加载失败（需系统代理），点击右上角刷新重试'"
          />
        </section>
        <!-- 大额动向轮播：合约强平流（实时） + 链上鲸鱼转账（TG 官方镜像），点击可下钻 -->
        <WhaleTicker
          v-else-if="id === 'whale'"
          :events="whaleEvents"
          @select="openWhaleDrawer"
        />
      </div>
    </div>

    <!-- 双列内容区：Mobile 单列，Tablet 起左列叙事 + 右列信号；自定义模式卡片可跨栏拖拽 -->
    <div class="briefing__grid">
      <div
        v-for="col in (['left', 'right'] as const)"
        :key="col"
        class="briefing__col briefing__zone"
        :class="zoneClass(col)"
        @dragover="onZoneDragover($event, col)"
        @dragleave="onZoneDragleave($event, col)"
        @drop="onZoneDrop($event, col)"
      >
        <p
          v-if="!zones[col].length"
          class="briefing__zone-hint"
        >
          把卡片拖到这里
        </p>
        <div
          v-for="(id, index) in zones[col]"
          :key="id"
          class="briefing__module"
          :class="moduleClass(id, col, index)"
          :draggable="layoutMode === 'custom'"
          @dragstart="onDragStart($event, id)"
          @dragend="onDragEnd"
        >
          <span
            class="briefing__module-grip"
            aria-hidden="true"
          ><SvgIcon name="grip" /></span>
          <!-- AI 摘要 -->
          <section
            v-if="id === 'ai'"
            class="briefing__card"
          >
            <div class="briefing__card-head">
              <h2 class="briefing__card-title">
                今日市场 AI 摘要
                <span class="briefing__ai-badge">AI</span>
              </h2>
              <button
                type="button"
                class="briefing__btn briefing__btn--primary"
                :disabled="generating || loading || !digest"
                @click="generate"
              >
                {{ generating ? "生成中…" : (report ? "重新生成" : "生成摘要") }}
              </button>
            </div>
            <p
              v-if="digest"
              class="briefing__breadth"
            >
              数据截至 {{ digest.generated_at }} · {{ digest.market_breadth.total }}
              个 USDT 交易对
            </p>
            <p
              v-if="error"
              class="briefing__error"
            >{{ error }}</p>
            <div
              v-if="sections.length"
              class="briefing__report"
            >
              <ul class="briefing__points">
                <li
                  v-for="(section, sectionIndex) in sections"
                  :key="sectionIndex"
                  class="briefing__point"
                >
                  <span
                    v-if="section.title"
                    class="briefing__point-title"
                  >{{ section.title }}</span>
                  <template v-if="!generating">
                    <template
                      v-for="(part, partIndex) in tokenizeSectionBody(
                        section.body,
                        clickableTokens
                      )"
                      :key="partIndex"
                    >
                      <button
                        v-if="part.token"
                        type="button"
                        class="briefing__token"
                        :title="`进入 ${part.token.replace(/USDT$/, '')}/USDT 现货交易`"
                        @click="jumpToSpotFromToken(part.token)"
                      >{{ part.text }}</button>
                      <span
                        v-else
                        class="briefing__point-text"
                      >{{ part.text }}</span>
                    </template>
                  </template>
                  <span
                    v-else
                    class="briefing__point-text"
                  >{{ section.body }}</span>
                </li>
              </ul>
              <template v-if="!generating">
                <p class="briefing__meta">
                  模型 {{ reportModel }} · 生成于 {{ reportTime }} · 用时 {{ elapsed }}s
                </p>
                <p
                  v-if="warnings.length"
                  class="briefing__check briefing__check--warn"
                >数字校验未通过：以下数字未在源数据中找到，可能为幻觉 —— {{ warnings.join("、") }}</p>
                <p
                  v-else
                  class="briefing__check briefing__check--ok"
                >数字校验通过：摘要中所有数字均来自真实行情数据</p>
                <details class="briefing__source">
                  <summary>查看喂给 LLM 的源数据 JSON</summary>
                  <pre class="briefing__json">{{ reportSourceJson }}</pre>
                </details>
              </template>
            </div>
            <div
              v-else-if="generating"
              class="briefing__skeleton briefing__skeleton--text"
            />
            <p
              v-else
              class="briefing__empty"
            >基于下方真实数据生成，LLM 不编造任何数字</p>
          </section>

          <!-- 主题生态投资 -->
          <section
            v-else-if="id === 'themes'"
            class="briefing__card"
          >
            <div class="briefing__card-head">
              <h2 class="briefing__card-title">主题生态投资</h2>
              <span class="briefing__sub">点击主题查看成分详情</span>
            </div>
            <template v-if="loading && !themes.length">
              <div
                v-for="themeIndex in 5"
                :key="themeIndex"
                class="briefing__skeleton briefing__skeleton--row"
              />
            </template>
            <p
              v-else-if="!themes.length"
              class="briefing__empty"
            >暂无数据</p>
            <div
              v-else
              class="briefing__rows"
            >
              <button
                v-for="theme in themes"
                :key="theme.name"
                type="button"
                class="briefing__row briefing__row--clickable"
                @click="openThemeDrawer(theme)"
              >
                <span class="briefing__row-main">
                  <span class="briefing__coin-name">{{ theme.name }}</span>
                  <span class="briefing__coin-desc">{{ theme.coinsDesc }}</span>
                </span>
                <span
                  class="briefing__pct briefing__pct--lg"
                  :class="chgClass(theme.changePct)"
                >{{ theme.changePct ?? "--" }}</span>
              </button>
            </div>
          </section>

          <!-- 今日机会 -->
          <section
            v-else-if="id === 'opportunities'"
            class="briefing__card"
          >
            <div class="briefing__card-head">
              <h2 class="briefing__card-title">今日机会</h2>
              <span class="briefing__sub">点击合约查看持仓与费率历史</span>
            </div>
            <template v-if="loading && !opportunities.length">
              <div
                v-for="opportunityIndex in 4"
                :key="opportunityIndex"
                class="briefing__skeleton briefing__skeleton--row"
              />
            </template>
            <p
              v-else-if="!opportunities.length"
              class="briefing__empty"
            >暂无数据</p>
            <div
              v-else
              class="briefing__rows"
            >
              <button
                v-for="(row, rowIndex) in opportunities"
                :key="`${row.symbol}-${row.tag}-${rowIndex}`"
                type="button"
                class="briefing__row briefing__row--clickable"
                @click="openContractFromOpportunity(row)"
              >
                <span class="briefing__row-main">
                  <CoinIcon
                    :symbol="row.symbol"
                    size="16"
                  />
                  <span class="briefing__coin-name">{{ row.symbol }}</span>
                  <span
                    class="briefing__tag"
                    :class="row.tag === 'OI 异动' ? 'briefing__tag--oi' : 'briefing__tag--funding'"
                  >{{ row.tag }}</span>
                  <span class="briefing__coin-desc">{{ row.detail }}</span>
                </span>
                <span class="briefing__row-side">
                  <span class="briefing__coin-price">{{ row.price }}</span>
                  <span
                    v-if="row.changePct"
                    class="briefing__pct"
                    :class="chgClass(row.changePct)"
                  >{{ row.changePct }}</span>
                </span>
              </button>
            </div>
          </section>

          <!-- 资金与持仓监控 -->
          <section
            v-else-if="id === 'sentiment'"
            class="briefing__card"
          >
            <div class="briefing__card-head">
              <h2 class="briefing__card-title">资金与持仓监控</h2>
              <span class="briefing__sub">Binance USDT 永续 · 1h</span>
            </div>
            <template v-if="loading && !sentiment.length">
              <div
                v-for="sentimentIndex in 4"
                :key="sentimentIndex"
                class="briefing__skeleton briefing__skeleton--row"
              />
            </template>
            <p
              v-else-if="!sentiment.length"
              class="briefing__empty"
            >暂无数据</p>
            <div
              v-else
              class="briefing__sentiment"
            >
              <div class="briefing__sentiment-head">
                <span>币种</span>
                <span class="briefing__num">持仓量</span>
                <span class="briefing__num">大户多空</span>
                <span class="briefing__num">主动买卖</span>
              </div>
              <button
                v-for="row in sentiment"
                :key="row.symbol"
                type="button"
                class="briefing__sentiment-row briefing__row--clickable"
                :disabled="!hasSpot(row.symbol)"
                @click="openContractFromSentiment(row)"
              >
                <span class="briefing__coin-cell">
                  <CoinIcon
                    :symbol="row.symbol"
                    size="16"
                  />
                  <span class="briefing__coin-name">{{ row.symbol }}</span>
                </span>
                <span class="briefing__num">${{ row.oiValueUsd ?? "--" }}</span>
                <span class="briefing__num">{{ row.topLongShortRatio ?? "--" }}</span>
                <span
                  class="briefing__num"
                  :class="ratioClass(row.takerBuySellRatio)"
                >{{ row.takerBuySellRatio ?? "--" }}</span>
              </button>
            </div>
          </section>

          <!-- 证券机构动向（上市公司 / 基金 / 政府财库，近 7 天增减仓） -->
          <InstitutionCard
            v-else-if="id === 'institutions'"
            :snapshot="institutionSnapshot"
            @select="openInstitutionDrawer"
          />

          <!-- 自选关注 + 价格提醒：双卡并排（Mobile 堆叠） -->
          <div
            v-else-if="id === 'monitor'"
            class="briefing__monitor-grid"
          >
            <section class="briefing__card">
              <WatchlistCard
                :tickers="market.tickers"
                @jump="jumpToSpot"
              />
            </section>
            <section
              :ref="setAlertsRef"
              class="briefing__card"
            >
              <PriceAlertsCard :tickers="market.tickers" />
            </section>
          </div>
        </div>
      </div>
    </div>

    <footer class="briefing__disclaimer">
      数据源：站内行情 + Binance 合约公开数据 + CoinGecko + alternative.me +
      bitcointreasuries.net；AI 生成 · 仅供参考，不构成投资建议。
    </footer>

    <!-- 回到顶部：长页面滚动后出现 -->
    <Transition name="briefing-backtop">
      <button
        v-if="showBackTop"
        type="button"
        class="briefing__backtop"
        title="回到顶部"
        @click="backToTop"
      >
        <SvgIcon
          name="chevron-up"
          size="18px"
        />
      </button>
    </Transition>

    <!-- Cmd/Ctrl+K 命令面板与全局通知 -->
    <CommandPalette
      v-model="paletteOpen"
      :tickers="market.tickers"
      :jumpable="jumpableSymbols"
      :themes="themes"
      :is-dark="isDark"
      @action="onPaletteAction"
    />
    <AppToast />

    <!-- 下钻抽屉 -->
    <ThemeDrawer
      v-model="themeDrawerOpen"
      :theme="drawerTheme"
      :jumpable-symbols="jumpableSymbols"
      @jump="jumpToSpot"
    />
    <ContractDrawer
      v-model="contractDrawerOpen"
      :contract="drawerContract"
      :jumpable="drawerContractJumpable"
      @jump="jumpToSpot"
    />
    <WhaleDrawer
      v-model="whaleDrawerOpen"
      :event="drawerWhaleEvent"
    />
    <InstitutionDrawer
      v-model="institutionDrawerOpen"
      :event="drawerInstitution"
    />
    <AiSettingsDrawer
      v-model="settingsOpen"
      :config="llmConfig"
      @save="saveSettings"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRouter } from "vue-router";

import { MARKET_OVERVIEW_SUB, useMarketStore } from "@/stores/ws";
import CoinIcon from "@/components/ui/coin-icon/index.vue";
import SvgIcon from "@/components/ui/svg-icon/index.vue";
import AppToast from "@/components/ui/app-toast.vue";
import { useTheme } from "@/composables/useTheme";
import {
  loadLlmConfig,
  parseBriefingSections,
  requestBriefing,
  saveLlmConfig,
  tokenizeSectionBody,
  verifyReportNumbers,
  type LlmConfig,
} from "./briefing";
import {
  buildAiDigestInput,
  dailyOpens,
  displayPrefs,
  fetchDailyOpens,
  fetchFearGreed,
  fetchFearGreedHistory,
  fetchFundingTops,
  fetchMarkPrice,
  fetchMarketMovers,
  fetchOiChange,
  fetchSentimentRow,
  fetchThemeOverviews,
  formatCompact,
  formatPrice,
  tickerChangeRatio,
  totalQuoteVolume,
  type AiDigestInput,
  type FearGreed,
  type FundingTop,
  type MarketMover,
  type OiChange,
  type SentimentRow,
  type ThemeOverview,
} from "./market-data";
import {
  fetchCryptoGlobal,
  fetchMajorDerivatives,
  fetchNewsHeadlines,
  fetchUsMarket,
  type CryptoGlobalSnapshot,
  type DerivativesSnapshot,
  type NewsHeadline,
  type UsMarketSnapshot,
} from "./macro-feed";
import ContractDrawer from "./components/contract-drawer.vue";
import AiSettingsDrawer from "./components/ai-settings-drawer.vue";
import CommandPalette from "./components/command-palette.vue";
import FearGreedGauge from "./components/fear-greed-gauge.vue";
import InstitutionCard from "./components/institution-card.vue";
import InstitutionDrawer from "./components/institution-drawer.vue";
import MarketHeatmap from "./components/market-heatmap.vue";
import MarketPulse from "./components/market-pulse.vue";
import PriceAlertsCard from "./components/price-alerts-card.vue";
import ThemeDrawer from "./components/theme-drawer.vue";
import WatchlistCard from "./components/watchlist-card.vue";
import WhaleDrawer from "./components/whale-drawer.vue";
import WhaleTicker from "./components/whale-ticker.vue";
import {
  connectLiquidations,
  startWhaleTransfers,
  type WhaleEvent,
} from "./whale-feed";
import {
  startInstitutions,
  type InstitutionFiling,
  type InstitutionSnapshot,
} from "./institution-feed";

const market = useMarketStore();
const router = useRouter();
const { isDark, toggleTheme } = useTheme();

// 行情总览频道：公共 ws，无需鉴权（与市场页/现货页共用 store 缓存）
market.connect();
market.subscribe(MARKET_OVERVIEW_SUB);

onBeforeUnmount(() => {
  market.unsub({ unsub: MARKET_OVERVIEW_SUB.sub });
  market.disconnect();
  stopWhaleFeeds();
  stopInstitutions();
});

/** 涨跌染色：涨绿跌红（对齐行情惯例），缺数据不染色 */
function chgClass(pct: string | null): string {
  const value = Number((pct ?? "").replace("%", ""));
  if (!Number.isFinite(value) || value === 0) return "";
  return value > 0 ? "briefing__pct--up" : "briefing__pct--down";
}

/** 主动买卖比染色：>1 买方主导（绿），<1 卖方主导（红） */
function ratioClass(ratio: string | null): string {
  const value = Number(ratio ?? NaN);
  if (!Number.isFinite(value) || value === 1) return "";
  return value > 1 ? "briefing__pct--up" : "briefing__pct--down";
}

// ---- 市场概览条 ----

const breadthStat = computed(() => {
  let up = 0;
  let down = 0;
  let flat = 0;
  for (const tick of market.tickers.values()) {
    if (!tick.symbol.endsWith("usdt") || !tick.close) continue;
    const ratio = tickerChangeRatio(tick);
    if (ratio == null || ratio === 0) flat += 1;
    else if (ratio > 0) up += 1;
    else down += 1;
  }
  return { up, down, flat, total: up + down + flat };
});

const totalVolumeText = computed(() => {
  const volume = totalQuoteVolume(market.tickers);
  return volume == null ? "--" : formatCompact(volume);
});

const FNG_LABELS: Record<string, string> = {
  "Extreme Fear": "极度恐惧",
  Fear: "恐惧",
  Neutral: "中性",
  Greed: "贪婪",
  "Extreme Greed": "极度贪婪",
};

const fearGreed = ref<(FearGreed & { labelZh: string }) | null>(null);

/** 恐贪指数（alternative.me）历史序列拉取后供仪表与走势使用 */
const fngHistory = ref<number[]>([]);

/** 前一日恐贪值（较昨日变化展示用） */
const fearGreedPrev = computed<number | null>(() => {
  const length = fngHistory.value.length;
  return length >= 2 ? (fngHistory.value[length - 2] ?? null) : null;
});

// ---- 鲸鱼动向轮播（Binance 强平流 + Whale Alert TG 镜像，全部真实数据） ----

const whaleEvents = ref<WhaleEvent[]>([]);

function pushWhaleEvent(event: WhaleEvent) {
  whaleEvents.value = [event, ...whaleEvents.value].slice(0, 30);
}

const stopLiquidations = connectLiquidations(pushWhaleEvent);
const stopWhaleTransfers = startWhaleTransfers(pushWhaleEvent);

// 大额动向下钻抽屉（点击轮播条打开）
const whaleDrawerOpen = ref(false);
const drawerWhaleEvent = ref<WhaleEvent | null>(null);

function openWhaleDrawer(event: WhaleEvent) {
  drawerWhaleEvent.value = event;
  whaleDrawerOpen.value = true;
}

function stopWhaleFeeds() {
  stopLiquidations();
  stopWhaleTransfers();
}

// ---- 证券机构动向（SEC EDGAR 披露事件流，浏览器直连） ----

const institutionSnapshot = ref<InstitutionSnapshot | null>(null);

// 机构下钻抽屉
const institutionDrawerOpen = ref(false);
const drawerInstitution = ref<InstitutionFiling | null>(null);

function openInstitutionDrawer(event: InstitutionFiling) {
  drawerInstitution.value = event;
  institutionDrawerOpen.value = true;
}

const stopInstitutions = startInstitutions(
  (snapshot) => (institutionSnapshot.value = snapshot),
);

// ---- 数据加载（真实公开数据源） ----

const loading = ref(false);
const extError = ref("");
/** 最近一次数据刷新完成时间（header 时效标注） */
const lastUpdated = ref("");

/** 站内行情实时状态：已收到推送的 USDT 交易对数（0 = 尚无有效行情） */
const liveTickerCount = computed(
  () =>
    [...market.tickers.keys()].filter(
      (symbol) => symbol.endsWith("usdt") && market.tickers.get(symbol)?.close,
    ).length,
);
const themes = ref<ThemeOverview[]>([]);
const sentiment = ref<SentimentRow[]>([]);
const fundingTops = ref<FundingTop[]>([]);
const oiChanges = ref<OiChange[]>([]);
const opportunities = ref<OpportunityRow[]>([]);
/** OI 异动合约的 Binance 真实标记价格（替代站内 dev 行情价） */
const oiMarkPrices = ref<Map<string, string | null>>(new Map());
/** 公开市场涨跌榜（CoinGecko 真实数据） */
const marketMovers = ref<{ gainers: MarketMover[]; losers: MarketMover[]; heat: MarketMover[] }>({
  gainers: [],
  losers: [],
  heat: [],
});
const digest = ref<AiDigestInput | null>(null);

/** AI 摘要宏观数据（任一数据源失败保持 null/[]，对应摘要小节省略） */
const usMarket = ref<UsMarketSnapshot | null>(null);
const cryptoGlobal = ref<CryptoGlobalSnapshot | null>(null);
const derivatives = ref<DerivativesSnapshot | null>(null);
const headlines = ref<NewsHeadline[]>([]);

/** 市场热力格：CoinGecko 市值前 24（fetchMarketMovers 同请求附带） */
const heatCoins = computed<MarketMover[]>(() => marketMovers.value.heat);

/** 合约资金监控主流币 */
const SENTIMENT_BASES = ["BTC", "ETH", "SOL", "BNB", "DOGE"];

/** 今日机会展示行 */
interface OpportunityRow {
  symbol: string;
  tag: string;
  price: string;
  detail: string;
  changePct: string | null;
  /** 抽屉快照区展示的费率串（如 "0.0203% / 年化 22.2%"） */
  fundingText: string;
}

/** 站内 24h 涨跌幅绝对值最大的交易对（作为 OI 变化排查对象） */
function oiPicks(): string[] {
  return [...market.tickers.values()]
    .filter((tick) => tick.symbol.endsWith("usdt") && tick.close)
    .map((tick) => ({
      symbol: tick.symbol.toUpperCase(),
      ratio: Math.abs(tickerChangeRatio(tick) ?? 0),
    }))
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, 2)
    .map((row) => row.symbol);
}

/** 站内 24h 涨跌幅（合约 symbol → base → 站内交易对） */
function intradayChangePct(symbol: string): string | null {
  const tick = market.tickers.get(`${symbol.slice(0, -4).toLowerCase()}usdt`);
  const ratio = tick ? tickerChangeRatio(tick) : null;
  return ratio == null ? null : `${(ratio * 100).toFixed(2)}%`;
}

/** 合约现价优先站内口径 */
function intradayPrice(symbol: string): string {
  const tick = market.tickers.get(`${symbol.slice(0, -4).toLowerCase()}usdt`);
  return tick?.close ? formatPrice(Number(tick.close)) : "--";
}

/** 组装今日机会行：资金费率异动 + 持仓量异动 */
function buildOpportunities(
  funding: FundingTop[],
  oiList: OiChange[],
): OpportunityRow[] {
  const rows: OpportunityRow[] = funding.map((row) => ({
    symbol: row.symbol,
    tag: "资金费率",
    price: row.markPrice,
    detail: `资金费率 ${row.fundingRate} · 年化 ${row.annualized}`,
    changePct: intradayChangePct(row.symbol),
    fundingText: `${row.fundingRate} / 年化 ${row.annualized}`,
  }));
  for (const oi of oiList) {
    if (rows.some((row) => row.symbol === oi.symbol)) continue;
    rows.push({
      symbol: oi.symbol,
      tag: "OI 异动",
      price: oiMarkPrices.value.get(oi.symbol) ?? intradayPrice(oi.symbol),
      detail: `OI 24h 变化 ${oi.changePct24h ?? "数据不足"} · 持仓 $${oi.oiValueUsd}`,
      changePct: intradayChangePct(oi.symbol),
      fundingText: "--",
    });
  }
  return rows;
}

async function loadAll() {
  if (loading.value) return;
  loading.value = true;
  extError.value = "";

  const errors: string[] = [];
  const wrap = (label: string, task: Promise<void>) =>
    task.catch((e: unknown) => {
      errors.push(`${label}：${e instanceof Error ? e.message : String(e)}`);
    });

  // 主题生态：站内 ticker + CoinGecko 聚合补缺
  const themeTask = wrap("主题行情", (async () => {
    themes.value = await fetchThemeOverviews(market.tickers);
  })());

  // 资金与持仓：Binance 合约公开数据（单币失败置 null，整体失败才报错）
  const sentimentTask = wrap("合约资金数据", (async () => {
    const settled = await Promise.allSettled(
      SENTIMENT_BASES.map((base) => fetchSentimentRow(base)),
    );
    const rows = settled
      .filter(
        (result): result is PromiseFulfilledResult<SentimentRow> =>
          result.status === "fulfilled",
      )
      .map((result) => result.value);
    if (!rows.length) throw new Error("全部币种拉取失败");
    sentiment.value = rows;
  })());

  // 今日机会：资金费率异动榜 + OI 24h 变化（费率 Top3 + 站内涨跌 Top2）
  const opportunityTask = wrap("今日机会", (async () => {
    fundingTops.value = await fetchFundingTops(5);
    const targets = [
      ...new Set([
        ...fundingTops.value.slice(0, 3).map((row) => row.symbol),
        ...oiPicks(),
      ]),
    ].slice(0, 5);
    const settled = await Promise.allSettled(targets.map(fetchOiChange));
    oiChanges.value = settled
      .filter(
        (result): result is PromiseFulfilledResult<OiChange> =>
          result.status === "fulfilled",
      )
      .map((result) => result.value);
    // OI 异动行的价格统一用 Binance 真实合约价（站内 dev 行情与真实市场有偏差）
    const markPricePairs = await Promise.allSettled(
      oiChanges.value.map((oi) => fetchMarkPrice(oi.symbol)),
    );
    oiMarkPrices.value = new Map(
      oiChanges.value.map((oi, index) => [
        oi.symbol,
        markPricePairs[index]?.status === "fulfilled"
          ? (markPricePairs[index] as PromiseFulfilledResult<string | null>).value
          : null,
      ]),
    );
    opportunities.value = buildOpportunities(
      fundingTops.value,
      oiChanges.value,
    );
  })());

  // 公开市场涨跌榜（CoinGecko 真实数据，AI 摘要引用）
  const moversTask = wrap("市场涨跌榜", (async () => {
    marketMovers.value = await fetchMarketMovers(5);
  })());

  // AI 摘要宏观数据：美股 / 全市场概况 / 主流币合约 / 财经头条（失败各自降级）
  const usMarketTask = wrap("美股行情", (async () => {
    usMarket.value = await fetchUsMarket();
  })());
  const cryptoGlobalTask = wrap("市场概况", (async () => {
    cryptoGlobal.value = await fetchCryptoGlobal();
  })());
  const derivativesTask = wrap("主流币合约", (async () => {
    derivatives.value = await fetchMajorDerivatives(["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE"]);
  })());
  const headlinesTask = wrap("财经头条", (async () => {
    headlines.value = await fetchNewsHeadlines(8);
  })());

  // 恐贪指数（失败不影响主流程，概览条置空）；历史序列单独拉取，失败静默
  const fngTask = (async () => {
    const data = await fetchFearGreed();
    fearGreed.value = {
      ...data,
      labelZh: FNG_LABELS[data.label] ?? data.label,
    };
  })().catch(() => {
    fearGreed.value = null;
  });
  const fngHistoryTask = fetchFearGreedHistory(30)
    .then((series) => (fngHistory.value = series))
    .catch(() => {
      fngHistory.value = [];
    });

  await Promise.allSettled([
    themeTask,
    sentimentTask,
    opportunityTask,
    fngTask,
    fngHistoryTask,
    moversTask,
    usMarketTask,
    cryptoGlobalTask,
    derivativesTask,
    headlinesTask,
  ]);
  extError.value = errors.length ? `外部数据源访问失败（需系统代理）—— ${errors.join("；")}` : "";
  // 「当日开盘」基准先于摘要重建就绪，保证 AI 输入与页面口径一致
  await refreshDailyOpens();
  rebuildDigest();
  loading.value = false;
  lastUpdated.value = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  lastLoadAt = Date.now();

  // 数据就绪后自动生成一次摘要：已配置 API Key 且尚无报告时触发（刷新已有报告不重生成）
  if (llmConfig.value.apiKey && !report.value) void generate();
}

/** 鲸鱼实时流摘要：链上转账金额 Top5（供 AI「资金与动向」引用） */
function buildWhaleDigest() {
  return [...whaleEvents.value]
    .filter((event) => event.kind === "transfer")
    .sort((a, b) => b.usd - a.usd)
    .slice(0, 5)
    .map((event) => ({
      desc: `${event.symbol} ${event.path}`,
      amountUsd: event.usd,
      time: new Date(event.ts).toLocaleString("zh-CN", {
        hour12: false,
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
    }));
}

/** 用当前已加载的真实数据重建 AI 摘要输入（数字全部来自接口） */
function rebuildDigest() {
  digest.value = buildAiDigestInput(
    market.tickers,
    themes.value,
    sentiment.value,
    fundingTops.value,
    oiChanges.value,
    marketMovers.value,
    {
      fearGreed: fearGreed.value
        ? {
            value: fearGreed.value.value,
            label: fearGreed.value.label,
            labelZh: fearGreed.value.labelZh,
          }
        : undefined,
      usMarket: usMarket.value ?? undefined,
      cryptoGlobal: cryptoGlobal.value ?? undefined,
      derivatives: derivatives.value ?? undefined,
      headlines: headlines.value.length ? headlines.value : undefined,
      whaleTransfers: buildWhaleDigest(),
    },
  );
}

// ---- 外部数据自动刷新：每 5 分钟拉一次（站内行情是 ws 实时推送，不受影响）；
// 页面切回前台时立即补拉一次（60s 内刚刷过则跳过） ----

const AUTO_REFRESH_INTERVAL = 5 * 60 * 1000;
const AUTO_REFRESH_MIN_GAP = 60 * 1000;

let autoRefreshTimer = 0;
let lastLoadAt = 0;

function autoRefresh() {
  if (Date.now() - lastLoadAt < AUTO_REFRESH_MIN_GAP) return;
  void loadAll();
}

autoRefreshTimer = window.setInterval(() => {
  if (document.visibilityState === "visible") autoRefresh();
}, AUTO_REFRESH_INTERVAL);

function onVisibilityChange() {
  if (document.visibilityState === "visible") autoRefresh();
}

document.addEventListener("visibilitychange", onVisibilityChange);

onBeforeUnmount(() => {
  window.clearInterval(autoRefreshTimer);
  document.removeEventListener("visibilitychange", onVisibilityChange);
});

// ---- 「当日开盘」涨跌幅基准：按图表时区拉 Binance 现货日线开盘价；
// 基准/时区切换或站内交易对变化时自动刷新（24h 基准无需拉取） ----

async function refreshDailyOpens() {
  if (displayPrefs.value.baseline !== "daily") return;
  const bases = [...market.tickers.keys()]
    .filter((symbol) => symbol.endsWith("usdt"))
    .map((symbol) => symbol.slice(0, -4).toUpperCase());
  if (!bases.length) return;
  try {
    dailyOpens.value = await fetchDailyOpens(bases, displayPrefs.value.timezone);
  } catch {
    // 拉取失败保留旧缓存，缺基准的币种在 tickerChangeRatio 内自动回退 24h
  }
}

watch(
  () => [displayPrefs.value.baseline, displayPrefs.value.timezone, market.tickers.size],
  () => void refreshDailyOpens(),
);

// ---- AI 设置（抽屉内编辑，保存时整体替换并持久化） ----

const settingsOpen = ref(false);
const llmConfig = ref<LlmConfig>(loadLlmConfig());

function saveSettings(config: LlmConfig) {
  llmConfig.value = config;
  saveLlmConfig(config);
}

// ---- AI 摘要生成（流式） ----

const generating = ref(false);
const error = ref("");
const report = ref("");
const reportDigest = ref<AiDigestInput | null>(null);
const reportModel = ref("");
const reportTime = ref("");
const elapsed = ref(0);
const warnings = ref<string[]>([]);

const sections = computed(() => parseBriefingSections(report.value));

const reportSourceJson = computed(() =>
  reportDigest.value ? JSON.stringify(reportDigest.value, null, 2) : "",
);

/** 站内可跳现货交易的币种集合（大写 base） */
const jumpableSymbols = computed(() => {
  const bases = new Set<string>();
  for (const symbol of market.tickers.keys()) {
    if (symbol.endsWith("usdt")) {
      bases.add(symbol.slice(0, -4).toUpperCase());
    }
  }
  return bases;
});

const hasSpot = (base: string) => jumpableSymbols.value.has(base);

/** AI 摘要中可点击的符号：站内有的 base 与其 USDT 合约名（取自源数据内出现的币种） */
const clickableTokens = computed(() => {
  const tokens = new Set<string>();
  if (!reportDigest.value) return tokens;
  const addSymbol = (symbol: string) => {
    const base = symbol.endsWith("USDT") ? symbol.slice(0, -4) : symbol;
    if (jumpableSymbols.value.has(base)) {
      tokens.add(base);
      if (base !== symbol) tokens.add(symbol);
    }
  };
  reportDigest.value.top_gainers.forEach((row) => addSymbol(row.symbol));
  reportDigest.value.top_losers.forEach((row) => addSymbol(row.symbol));
  reportDigest.value.funding_tops.forEach((row) => addSymbol(row.symbol));
  reportDigest.value.oi_changes.forEach((row) => addSymbol(row.symbol));
  reportDigest.value.sentiment.forEach((row) => addSymbol(row.symbol));
  reportDigest.value.themes.forEach((theme) =>
    theme.coins.forEach((coin) => addSymbol(coin.symbol)),
  );
  return tokens;
});

async function generate() {
  if (generating.value || !digest.value) return;
  error.value = "";
  report.value = "";
  warnings.value = [];

  generating.value = true;
  const started = Date.now();
  try {
    // 流式输出：增量回调直接驱动 sections 重渲染
    report.value = await requestBriefing(
      llmConfig.value,
      digest.value,
      (full) => (report.value = full),
    );
    reportDigest.value = digest.value;
    reportModel.value = llmConfig.value.model;
    reportTime.value = digest.value.generated_at;
    elapsed.value = Number(((Date.now() - started) / 1000).toFixed(1));
    warnings.value = verifyReportNumbers(report.value, digest.value);
  } catch (e) {
    error.value = e instanceof Error ? e.message : String(e);
    report.value = "";
  } finally {
    generating.value = false;
  }
}

// ---- 下钻跳转 ----

/** 跳现货页（基础币大写 → btc_usdt 路由参数；新开标签页，不打断简报浏览） */
function jumpToSpot(baseSymbol: string) {
  const base = baseSymbol.replace(/USDT$/, "");
  if (!jumpableSymbols.value.has(base)) return;
  const href = router.resolve({
    name: "Spot",
    params: { symbol: `${base.toLowerCase()}_usdt` },
  }).href;
  window.open(href, "_blank", "noopener");
}

function jumpToSpotFromToken(token: string) {
  jumpToSpot(token);
}

// ---- 命令面板（Cmd/Ctrl+K） ----

const paletteOpen = ref(false);

/** Cmd/Ctrl+K 全局唤起；K 键非输入焦点时也可直接唤起（终端习惯） */
function onGlobalKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    paletteOpen.value = !paletteOpen.value;
    return;
  }
  if (
    event.key.toLowerCase() === "k" &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.shiftKey &&
    !(event.target instanceof HTMLInputElement) &&
    !(event.target instanceof HTMLTextAreaElement)
  ) {
    event.preventDefault();
    paletteOpen.value = true;
  }
}

window.addEventListener("keydown", onGlobalKeydown);

onBeforeUnmount(() => window.removeEventListener("keydown", onGlobalKeydown));

// ---- 回到顶部：长页面滚动超过 600px 后出现悬浮按钮 ----

const showBackTop = ref(false);

function onWindowScroll() {
  showBackTop.value = window.scrollY > 600;
}

function backToTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

window.addEventListener("scroll", onWindowScroll, { passive: true });

onBeforeUnmount(() => window.removeEventListener("scroll", onWindowScroll));

// ---- 布局模式（经典 / 自定义拖拽，选择与自定义结果持久化到 localStorage） ----

type LayoutMode = "classic" | "custom";
type LayoutZone = "top" | "left" | "right";
/** 通栏模块：只在顶部通栏区上下排序 */
type WideModuleId = "pulse" | "overview" | "heatmap" | "whale";
/** 双栏卡片：可在左右两列间自由拖拽 */
type CardModuleId =
  | "ai"
  | "themes"
  | "opportunities"
  | "sentiment"
  | "institutions"
  | "monitor";
type ModuleId = WideModuleId | CardModuleId;

const WIDE_IDS: WideModuleId[] = ["pulse", "overview", "heatmap", "whale"];
const CARD_IDS: CardModuleId[] = [
  "ai",
  "themes",
  "opportunities",
  "sentiment",
  "institutions",
  "monitor",
];

const CLASSIC_LAYOUT: Record<LayoutZone, ModuleId[]> = {
  top: ["pulse", "overview", "heatmap", "whale"],
  left: ["ai", "themes"],
  right: ["opportunities", "sentiment", "institutions", "monitor"],
};

const LAYOUT_MODE_KEY = "briefing:layout-mode";
const LAYOUT_KEY = "briefing:layout";

function loadLayoutMode(): LayoutMode {
  try {
    return localStorage.getItem(LAYOUT_MODE_KEY) === "custom" ? "custom" : "classic";
  } catch {
    return "classic";
  }
}

/** 读取自定义布局：过滤未知 id 并去重，缺失的模块按经典顺序补回末尾 */
function loadCustomLayout(): Record<LayoutZone, ModuleId[]> {
  const fallback = () => ({
    top: [...CLASSIC_LAYOUT.top],
    left: [...CLASSIC_LAYOUT.left],
    right: [...CLASSIC_LAYOUT.right],
  });
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return fallback();
    const parsed = JSON.parse(raw) as Partial<Record<LayoutZone, ModuleId[]>>;
    const seen = new Set<string>();
    const pick = (list: ModuleId[] | undefined, allowed: readonly string[]): ModuleId[] => {
      const out: ModuleId[] = [];
      for (const id of list ?? []) {
        if (allowed.includes(id) && !seen.has(id)) {
          seen.add(id);
          out.push(id);
        }
      }
      return out;
    };
    const next: Record<LayoutZone, ModuleId[]> = {
      top: pick(parsed.top, WIDE_IDS),
      left: pick(parsed.left, CARD_IDS),
      right: pick(parsed.right, CARD_IDS),
    };
    for (const id of WIDE_IDS) if (!seen.has(id)) next.top.push(id);
    for (const id of CARD_IDS) if (!seen.has(id)) next.right.push(id);
    return next;
  } catch {
    return fallback();
  }
}

const layoutMode = ref<LayoutMode>(loadLayoutMode());
const customLayout = ref<Record<LayoutZone, ModuleId[]>>(loadCustomLayout());

/** 当前渲染分区：经典 = 固定顺序；自定义 = 用户拖拽结果 */
const zones = computed<Record<LayoutZone, ModuleId[]>>(() =>
  layoutMode.value === "custom"
    ? customLayout.value
    : {
        top: [...CLASSIC_LAYOUT.top],
        left: [...CLASSIC_LAYOUT.left],
        right: [...CLASSIC_LAYOUT.right],
      },
);

function persistLayout() {
  try {
    localStorage.setItem(LAYOUT_MODE_KEY, layoutMode.value);
    if (layoutMode.value === "custom") {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(customLayout.value));
    }
  } catch {
    // 隐私模式等写入失败时静默：布局仅本次会话生效
  }
}

function setLayoutMode(mode: LayoutMode) {
  if (layoutMode.value === mode) return;
  layoutMode.value = mode;
  persistLayout();
}

// 拖拽状态：dragId = 被拖模块；dropIndicator = 目标分区 + 插入下标
const dragId = ref<ModuleId | null>(null);
const dropIndicator = ref<{ zone: LayoutZone; index: number } | null>(null);

function onDragStart(event: DragEvent, id: ModuleId) {
  dragId.value = id;
  dropIndicator.value = null;
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = "move";
    // Firefox 需要非空 data 才会进入拖拽状态
    event.dataTransfer.setData("text/plain", id);
  }
}

function onDragEnd() {
  dragId.value = null;
  dropIndicator.value = null;
}

function onZoneDragover(event: DragEvent, zone: LayoutZone) {
  const id = dragId.value;
  if (!id) return;
  // 分层约束：通栏只收通栏模块，双栏只收卡片，跨层拖拽不放行
  if (WIDE_IDS.includes(id as WideModuleId) !== (zone === "top")) {
    if (dropIndicator.value) dropIndicator.value = null;
    return;
  }
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  // 按指针 Y 与各模块中点比较，得到插入下标（末尾 = 模块数）
  const container = event.currentTarget as HTMLElement;
  const modules = Array.from(
    container.querySelectorAll<HTMLElement>(":scope > .briefing__module"),
  );
  let index = modules.length;
  for (let i = 0; i < modules.length; i++) {
    const rect = modules[i]?.getBoundingClientRect();
    if (rect && event.clientY < rect.top + rect.height / 2) {
      index = i;
      break;
    }
  }
  dropIndicator.value = { zone, index };
}

function onZoneDragleave(event: DragEvent, zone: LayoutZone) {
  const next = event.relatedTarget as Node | null;
  const container = event.currentTarget as HTMLElement;
  if ((!next || !container.contains(next)) && dropIndicator.value?.zone === zone) {
    dropIndicator.value = null;
  }
}

function onZoneDrop(event: DragEvent, zone: LayoutZone) {
  const id = dragId.value;
  const indicator = dropIndicator.value;
  onDragEnd();
  if (!id || !indicator || indicator.zone !== zone) return;
  event.preventDefault();
  moveModule(id, zone, indicator.index);
}

/** 摘除被拖模块后插入目标下标（同分区需补偿摘除造成的位移） */
function moveModule(id: ModuleId, targetZone: LayoutZone, index: number) {
  const next: Record<LayoutZone, ModuleId[]> = {
    top: [...customLayout.value.top],
    left: [...customLayout.value.left],
    right: [...customLayout.value.right],
  };
  let sourceZone: LayoutZone | null = null;
  let sourceIndex = -1;
  for (const zone of ["top", "left", "right"] as const) {
    const i = next[zone].indexOf(id);
    if (i >= 0) {
      sourceZone = zone;
      sourceIndex = i;
      next[zone].splice(i, 1);
    }
  }
  let at = index;
  if (sourceZone === targetZone && sourceIndex >= 0 && sourceIndex < index) at -= 1;
  at = Math.max(0, Math.min(at, next[targetZone].length));
  next[targetZone].splice(at, 0, id);
  customLayout.value = next;
  persistLayout();
}

/** 模块包装层的动态类：拖拽中置灰、插入位置显示指示线 */
function moduleClass(id: ModuleId, zone: LayoutZone, index: number): Record<string, boolean> {
  const indicator = dropIndicator.value;
  return {
    "briefing__module--dragging": dragId.value === id,
    "briefing__module--drop-before":
      !!indicator && indicator.zone === zone && indicator.index === index,
    "briefing__module--drop-after":
      !!indicator && indicator.zone === zone && indicator.index === index + 1,
  };
}

function zoneClass(zone: LayoutZone): Record<string, boolean> {
  return { "briefing__zone--active": !!dragId.value && dropIndicator.value?.zone === zone };
}

/** 价格提醒卡片 DOM（模块可跨栏渲染，用函数 ref 捕获实际渲染的那份） */
const alertsSectionRef = ref<HTMLElement | null>(null);

function setAlertsRef(el: unknown) {
  alertsSectionRef.value = el instanceof HTMLElement ? el : null;
}

/** 命令面板动作分发：数据操作在页面内闭环，跳转与打开复用现有 handler */
function onPaletteAction(action: {
  type:
    | "refresh"
    | "generate"
    | "toggle-theme"
    | "settings"
    | "theme"
    | "jump"
    | "alerts"
    | "layout";
  payload?: string;
}) {
  switch (action.type) {
    case "refresh":
      void loadAll();
      break;
    case "generate":
      void generate();
      break;
    case "toggle-theme":
      toggleTheme();
      break;
    case "settings":
      settingsOpen.value = true;
      break;
    case "layout":
      setLayoutMode(action.payload === "custom" ? "custom" : "classic");
      break;
    case "alerts":
      alertsSectionRef.value?.scrollIntoView({ behavior: "smooth", block: "center" });
      break;
    case "theme": {
      const theme = themes.value.find((row) => row.name === action.payload);
      if (theme) openThemeDrawer(theme);
      break;
    }
    case "jump":
      jumpToSpot(action.payload ?? "");
      break;
  }
}

// 主题抽屉
const themeDrawerOpen = ref(false);
const drawerTheme = ref<ThemeOverview | null>(null);

function openThemeDrawer(theme: ThemeOverview) {
  drawerTheme.value = theme;
  themeDrawerOpen.value = true;
}

// 合约抽屉（机会行 / 资金行共用）
const contractDrawerOpen = ref(false);
const drawerContract = ref<{
  symbol: string;
  price: string;
  changePct: string | null;
  fundingText: string;
  oiValueUsd: string | null;
} | null>(null);

const drawerContractJumpable = computed(() =>
  drawerContract.value
    ? hasSpot(drawerContract.value.symbol.slice(0, -4))
    : false,
);

function openContractFromOpportunity(row: OpportunityRow) {
  drawerContract.value = {
    symbol: row.symbol,
    price: row.price,
    changePct: row.changePct,
    fundingText: row.fundingText,
    oiValueUsd:
      oiChanges.value.find((oi) => oi.symbol === row.symbol)?.oiValueUsd ??
      null,
  };
  contractDrawerOpen.value = true;
}

function openContractFromSentiment(row: SentimentRow) {
  if (!hasSpot(row.symbol)) return;
  drawerContract.value = {
    symbol: `${row.symbol}USDT`,
    price: intradayPrice(`${row.symbol}USDT`),
    changePct: intradayChangePct(`${row.symbol}USDT`),
    fundingText: "--",
    oiValueUsd: row.oiValueUsd,
  };
  contractDrawerOpen.value = true;
}

// 首次进入自动加载（等待 ws 推送一拍后再取站内行情）
void loadAll();
</script>

<style scoped lang="scss">
@use "@/assets/styles/breakpoints.scss" as *;

.briefing {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
  min-height: 100vh;
  padding: var(--spacing-6) var(--spacing-4) var(--spacing-24);
  background: var(--bg-page);

  @include desktop-up {
    max-width: 1280px; // 页面内容区统一 1280px 居中
    margin-inline: auto;
    padding-inline: var(--spacing-8);
  }

  // 氛围背景：品牌色系光斑缓慢漂移（黑白模式同构，暗色对比更明显）
  &::before {
    content: "";
    position: fixed;
    z-index: 0;
    inset: 0;
    background:
      radial-gradient(
        560px 420px at 12% 8%,
        color-mix(in srgb, var(--brand-500) 14%, transparent),
        transparent 70%
      ),
      radial-gradient(
        640px 480px at 88% 16%,
        color-mix(in srgb, var(--purple-500) 11%, transparent),
        transparent 70%
      ),
      radial-gradient(
        520px 520px at 55% 94%,
        color-mix(in srgb, var(--green-900) 9%, transparent),
        transparent 70%
      );
    filter: blur(48px);
    // Light 压低浓度避免染闷浅底，Dark 全量呈现（语义 token --effect-aurora-opacity）
    opacity: var(--effect-aurora-opacity);
    animation: briefing-aurora 18s ease-in-out infinite alternate;
    pointer-events: none;
  }

  // 网格纹理：顶部向下方渐隐的微弱方格
  &::after {
    content: "";
    position: fixed;
    z-index: 0;
    inset: 0;
    background-image:
      linear-gradient(
        color-mix(in srgb, var(--fg-primary) 5%, transparent) 1px,
        transparent 1px
      ),
      linear-gradient(
        90deg,
        color-mix(in srgb, var(--fg-primary) 5%, transparent) 1px,
        transparent 1px
      );
    background-size: 44px 44px;
    mask-image: radial-gradient(
      ellipse 90% 70% at 50% 0%,
      #000 30%,
      transparent 100%
    );
    pointer-events: none;
  }

  // 内容浮于氛围层之上
  > * {
    position: relative;
    z-index: 1;
    animation: briefing-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) backwards;
  }

  > :nth-child(2) {
    animation-delay: 0.04s;
  }

  > :nth-child(3) {
    animation-delay: 0.08s;
  }

  > :nth-child(4) {
    animation-delay: 0.12s;
  }

  > :nth-child(5) {
    animation-delay: 0.16s;
  }

  > :nth-child(6) {
    animation-delay: 0.2s;
  }
}

@keyframes briefing-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes briefing-aurora {
  from {
    transform: translate3d(-2%, -1%, 0) scale(1);
  }

  to {
    transform: translate3d(2%, 2%, 0) scale(1.08);
  }
}

@media (prefers-reduced-motion: reduce) {
  .briefing::before {
    animation: none;
  }

  .briefing > * {
    animation: none;
  }
}

.briefing__header {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

.briefing__header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-4);
}

.briefing__header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacing-2);
}

.briefing__title {
  font-size: var(--font-size-display-xs);
  font-weight: 600;
  color: var(--fg-primary);
  background: linear-gradient(
    120deg,
    var(--brand-500),
    var(--purple-500)
  );
  background-clip: text;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.briefing__desc {
  font-size: var(--font-size-text-sm);
  line-height: 1.6;
  color: var(--fg-secondary);
}

// 数据源说明：默认折叠，点开才展开，降低首屏阅读负担
.briefing__about {
  font-size: var(--font-size-text-xs);
  line-height: 1.7;
  color: var(--fg-tertiary);

  summary {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-1);
    font-size: var(--font-size-text-xs);
    color: var(--fg-quaternary);
    cursor: pointer;
    list-style: none;
    user-select: none;
    transition: color 0.15s ease;

    &::-webkit-details-marker {
      display: none;
    }

    &::before {
      content: "▸";
      font-size: 10px;
      transition: transform 0.15s ease;
    }

    &:hover {
      color: var(--fg-secondary);
    }
  }

  &[open] summary::before {
    transform: rotate(90deg);
  }

  p {
    margin: var(--spacing-2) 0 0;
  }
}

.briefing__card {
  padding: var(--spacing-4);
  background: var(--bg-glass);
  border: 1px solid var(--border-tertiary);
  border-radius: var(--radius-lg);
  backdrop-filter: blur(14px);
  box-shadow:
    0 1px 2px color-mix(in srgb, var(--black-base) 4%, transparent),
    0 8px 24px -16px color-mix(in srgb, var(--black-base) 10%, transparent);
  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease,
    transform 0.25s ease;

  &:hover {
    border-color: var(--border-secondary);
    box-shadow:
      0 2px 6px color-mix(in srgb, var(--black-base) 5%, transparent),
      0 16px 44px -20px color-mix(in srgb, var(--brand-500) 32%, transparent);
  }
}

// 双列内容区：Mobile 单列堆叠，Tablet 起左叙事右信号
.briefing__grid {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
  align-items: stretch;

  @include tablet-up {
    flex-direction: row;
    align-items: flex-start;
  }
}

.briefing__col {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
  min-width: 0;
  flex: 1;
}

.briefing__card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-4);
  margin-bottom: var(--spacing-4);
}

.briefing__card-title {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  font-size: var(--font-size-text-md);
  font-weight: 600;
  color: var(--fg-primary);
}

.briefing__sub {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

// AI 徽标
.briefing__ai-badge {
  padding: 1px var(--spacing-2);
  font-size: var(--font-size-text-xs);
  font-weight: 600;
  color: var(--fg-brand);
  background: var(--bg-info);
  border-radius: var(--radius-xs);
}

// 市场概览条
.briefing__overview {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: var(--spacing-3);
}

// 恐贪仪表项：Mobile 占整行（仪表 + 走势横排），Tablet 起回到三等分
.briefing__overview-item--gauge {
  grid-column: 1 / -1;

  @include tablet-up {
    grid-column: auto;
  }
}

// 热力图卡片徽标
.briefing__heat-badge {
  margin-left: var(--spacing-2);
  padding: 1px var(--spacing-2);
  font-size: 10px;
  font-weight: 600;
  color: var(--fg-tertiary);
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
}

// 自选关注 + 价格提醒：Mobile 堆叠，Tablet 起并排
.briefing__monitor-grid {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);

  @include tablet-up {
    flex-direction: row;
    align-items: stretch;

    > .briefing__card {
      flex: 1;
      min-width: 0;
    }
  }
}

.briefing__overview-item {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-1);
  justify-content: center;
}

.briefing__overview-label {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.briefing__overview-value {
  font-size: var(--font-size-text-lg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--fg-primary);
}

.briefing__overview-up {
  color: var(--fg-success);
}

.briefing__overview-down {
  color: var(--fg-error);
}

.briefing__overview-sep {
  margin-inline: var(--spacing-1);
  color: var(--fg-quaternary);
}

.briefing__overview-sub {
  font-size: var(--font-size-text-xs);
  color: var(--fg-quaternary);
}

// 按钮
.briefing__btn {
  padding: 8px var(--spacing-4);
  font-size: var(--font-size-text-sm);
  font-weight: 500;
  border-radius: var(--radius-sm);
  cursor: pointer;

  // 带图标的按钮（明暗切换）：图标与文字同行排列
  &--icon {
    display: inline-flex;
    align-items: center;
    gap: var(--spacing-1-5);
    color: var(--fg-primary);
  }

  // 纯图标按钮（AI 设置入口）：收紧内边距
  &--icon-only {
    padding: 8px;
  }

  &--primary {
    color: var(--fg-white);
    background: var(--bg-brand-solid);

    &:hover:not(:disabled) {
      background: var(--bg-brand-solid-hover);
    }

    &:disabled {
      background: var(--bg-brand-disabled);
      cursor: not-allowed;
    }
  }

  &--ghost {
    color: var(--fg-primary);
    background: var(--bg-neutral-subtle);
    border: 1px solid var(--border-secondary);

    &:hover:not(:disabled) {
      background: var(--bg-neutral-subtle-hover);
    }

    &:disabled {
      color: var(--fg-disabled);
      cursor: not-allowed;
    }
  }
}

.briefing__empty {
  font-size: var(--font-size-text-sm);
  color: var(--fg-tertiary);
}

.briefing__error {
  display: flex;
  align-items: flex-start;
  gap: var(--spacing-2);
  padding: var(--spacing-2) var(--spacing-3);
  font-size: 12px;
  line-height: 1.7;
  color: var(--fg-error);
  background: var(--bg-error-subtle);
  border: 1px solid color-mix(in srgb, var(--down-900) 25%, transparent);
  border-radius: var(--radius-sm);
  overflow-wrap: anywhere;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
}

// header 时效标注：最近一次刷新完成时间
.briefing__updated {
  font-size: var(--font-size-text-xs);
  font-variant-numeric: tabular-nums;
  color: var(--fg-quaternary);
}

// 行情连接状态徽标：绿点实时 / 黄点等待推送 / 红点未连接
.briefing__live {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-1-5);
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.briefing__live-dot {
  flex-shrink: 0;
  width: 7px;
  height: 7px;
  background: var(--down-900);
  border-radius: var(--radius-full);
}

.briefing__live--on .briefing__live-dot {
  background: var(--up-900);
}

.briefing__live--connecting .briefing__live-dot {
  background: var(--fg-warning);
  animation: briefing-live-pulse 1.2s ease-in-out infinite;
}

@keyframes briefing-live-pulse {
  0%,
  100% {
    opacity: 1;
  }

  50% {
    opacity: 0.35;
  }
}

// 搜索按钮的快捷键徽标
.briefing__kbd {
  padding: 1px var(--spacing-1-5);
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  color: var(--fg-tertiary);
  background: var(--bg-tertiary);
  border-radius: var(--radius-xs);
}

// 回到顶部悬浮按钮：滚动超过一屏后出现
.briefing__backtop {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1500;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  color: var(--fg-secondary);
  background: var(--bg-surface-pop);
  border: 1px solid var(--border-secondary);
  border-radius: var(--radius-full);
  box-shadow: 0 6px 20px -6px color-mix(in srgb, var(--black-base) 30%, transparent);
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    transform 0.15s ease;

  &:hover {
    color: var(--fg-brand);
    border-color: var(--border-brand);
    transform: translateY(-2px);
  }
}

.briefing-backtop-enter-active,
.briefing-backtop-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.briefing-backtop-enter-from,
.briefing-backtop-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

// 窄屏：header 动作收缩为图标为主，文案辅助隐藏
@media (max-width: 640px) {
  .briefing__btn-text,
  .briefing__kbd,
  .briefing__updated {
    display: none;
  }

  .briefing__header-actions {
    width: 100%;
    justify-content: flex-end;
  }

  .briefing__layout-btn {
    padding: 3px var(--spacing-2);
  }

  .briefing__backtop {
    right: 16px;
    bottom: 16px;
  }
}

// 通用行（主题 / 机会）
.briefing__rows {
  display: flex;
  flex-direction: column;
}

.briefing__row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-4);
  width: 100%;
  padding-block: var(--spacing-3);
  border-bottom: 1px solid var(--border-tertiary);
  background: none;
  border-inline: none;
  text-align: inherit;

  &:last-child {
    border-bottom: none;
  }

  &--clickable {
    cursor: pointer;
    border-radius: var(--radius-sm);
    padding-inline: var(--spacing-2);
    margin-inline: calc(var(--spacing-2) * -1);
    transition: background 0.15s;

    &:hover {
      background: var(--bg-table-row-hover);
    }
  }
}

.briefing__row-main {
  display: flex;
  align-items: center;
  gap: var(--spacing-2);
  flex-wrap: wrap;
  min-width: 0;
}

.briefing__row-side {
  display: flex;
  align-items: baseline;
  gap: var(--spacing-3);
  flex-shrink: 0;
}

.briefing__coin-cell {
  display: flex;
  align-items: center;
  gap: var(--spacing-1-5);
  min-width: 0;
}

.briefing__coin-name {
  font-size: var(--font-size-text-sm);
  font-weight: 500;
  color: var(--fg-primary);
}

.briefing__coin-desc {
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
}

.briefing__coin-price {
  font-size: var(--font-size-text-sm);
  font-weight: 500;
  color: var(--fg-primary);
  font-variant-numeric: tabular-nums;
}

// 异动标签胶囊：OI 异动橙 / 资金费率蓝
.briefing__tag {
  padding: 1px var(--spacing-2);
  font-size: var(--font-size-text-xs);
  font-weight: 500;
  border-radius: var(--radius-xs);

  &--oi {
    color: var(--tag-warning-color);
    background: var(--bg-warning-subtle);
  }

  &--funding {
    color: var(--fg-brand);
    background: var(--bg-info);
  }
}

// 涨跌数字：等宽排版，涨绿跌红
.briefing__pct {
  font-size: var(--font-size-text-sm);
  font-variant-numeric: tabular-nums;
  color: var(--fg-primary);

  &--up {
    color: var(--fg-success);
  }

  &--down {
    color: var(--fg-error);
  }

  &--lg {
    font-size: var(--font-size-text-md);
    font-weight: 500;
  }
}

// 资金与持仓：四列网格
.briefing__sentiment {
  display: flex;
  flex-direction: column;
}

.briefing__sentiment-head,
.briefing__sentiment-row {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr 1fr;
  gap: var(--spacing-2);
  align-items: center;
  padding-block: var(--spacing-2-5);
}

.briefing__sentiment-head {
  font-size: var(--font-size-text-xs);
  color: var(--fg-secondary);
  border-bottom: 1px solid var(--border-tertiary);
}

.briefing__sentiment-row {
  width: 100%;
  font-size: var(--font-size-text-sm);
  border: none;
  border-bottom: 1px solid var(--border-tertiary);
  background: none;
  text-align: inherit;

  &:last-child {
    border-bottom: none;
  }

  &:disabled {
    cursor: default;
  }

  &:not(:disabled) {
    cursor: pointer;
    border-radius: var(--radius-sm);
    transition: background 0.15s;

    &:hover {
      background: var(--bg-table-row-hover);
    }
  }

  .briefing__coin-name {
    font-weight: 500;
  }
}

// 数字统一等宽排版，高频刷新不抖动
.briefing__num {
  font-variant-numeric: tabular-nums;
  text-align: right;
  color: var(--fg-primary);
}

.briefing__breadth {
  margin-bottom: var(--spacing-4);
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  font-variant-numeric: tabular-nums;
}

// AI 摘要分节
.briefing__points {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-3);
}

.briefing__point {
  padding-inline-start: var(--spacing-3);
  font-size: var(--font-size-text-sm);
  line-height: 1.7;
  color: var(--fg-primary);
  border-inline-start: 2px solid var(--border-brand);
}

.briefing__point-title {
  margin-inline-end: var(--spacing-2);
  font-size: var(--font-size-text-xs);
  font-weight: 600;
  color: var(--fg-brand);
}

// 摘要内可下钻币种符号
.briefing__token {
  padding: 0 2px;
  font-size: inherit;
  font-weight: 600;
  color: var(--fg-brand);
  background: none;
  border: none;
  border-bottom: 1px dashed var(--fg-brand);
  cursor: pointer;

  &:hover {
    background: var(--bg-selected);
    border-radius: var(--radius-xxs);
  }
}

.briefing__meta {
  margin-top: var(--spacing-4);
  font-size: var(--font-size-text-xs);
  color: var(--fg-tertiary);
  font-variant-numeric: tabular-nums;
}

.briefing__check {
  margin-top: var(--spacing-2);
  padding: var(--spacing-3);
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  border-radius: var(--radius-sm);
  overflow-wrap: anywhere;

  &--ok {
    color: var(--fg-success);
    background: var(--bg-success-subtle);
  }

  &--warn {
    color: var(--tag-warning-color);
    background: var(--bg-warning-subtle);
  }
}

.briefing__source {
  margin-top: var(--spacing-4);

  summary {
    font-size: var(--font-size-text-xs);
    color: var(--fg-link);
    cursor: pointer;
  }
}

.briefing__json {
  margin-top: var(--spacing-2);
  padding: var(--spacing-3);
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  color: var(--fg-secondary);
  background: var(--bg-secondary);
  border-radius: var(--radius-sm);
  overflow: auto;
  max-height: 320px;
}

.briefing__disclaimer {
  font-size: var(--font-size-text-xs);
  line-height: 1.6;
  color: var(--fg-quaternary);
}

// 骨架屏
.briefing__skeleton {
  border-radius: var(--radius-md);
  background: linear-gradient(
    90deg,
    var(--bg-tertiary) 25%,
    var(--bg-quaternary) 50%,
    var(--bg-tertiary) 75%
  );
  background-size: 200% 100%;
  animation: briefing-skeleton 1.2s infinite;

  &--row {
    height: 44px;
    margin-block: var(--spacing-2);
  }

  &--text {
    height: 120px;
  }
}

@keyframes briefing-skeleton {
  0% {
    background-position: 200% 0;
  }

  100% {
    background-position: -200% 0;
  }
}

// ==== 布局模式：经典 / 自定义拖拽 ====

// header 内的模式切换（紧凑分段选择器）
.briefing__layout-switch {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
}

.briefing__layout-btn {
  padding: 3px var(--spacing-3);
  font-size: 12px;
  font-weight: 600;
  color: var(--fg-tertiary);
  background: none;
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;

  &:hover {
    color: var(--fg-primary);
  }

  &--on {
    color: var(--fg-primary);
    background: var(--bg-surface);
    box-shadow: 0 1px 3px color-mix(in srgb, var(--black-base) 12%, transparent);
  }
}

// 自定义模式提示条
.briefing__layout-hint {
  margin: 0;
  font-size: 12px;
  color: var(--fg-tertiary);
  text-align: center;
}

// 可拖拽模块的承载区：顶部通栏区与双栏列共用
.briefing__zone {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-4);
  min-width: 0;
}

// 空分区提示：整列卡片被拖走后仍保留可投放的落点
.briefing__zone-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  font-size: var(--font-size-text-sm);
  color: var(--fg-quaternary);
  border: 1px dashed color-mix(in srgb, var(--fg-quaternary) 55%, transparent);
  border-radius: var(--radius-sm);
}

.briefing__module {
  position: relative;
  min-width: 0;
}

// 自定义模式下整卡可拖拽（子元素各自的光标规则优先级更高，不影响按钮/输入框）
.briefing--custom .briefing__module {
  cursor: grab;

  &:active {
    cursor: grabbing;
  }
}

// 拖拽手柄：悬浮显示，仅作可视提示（整卡均可发起拖拽）
.briefing__module-grip {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 3;
  display: flex;
  padding: 4px;
  color: var(--fg-quaternary);
  background: var(--bg-surface);
  border-radius: var(--radius-sm);
  box-shadow: 0 1px 4px color-mix(in srgb, var(--black-base) 18%, transparent);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.15s ease;

  .briefing--custom .briefing__module:hover & {
    opacity: 1;
  }
}

.briefing__module--dragging {
  opacity: 0.35;
}

// 插入位置指示线：落在目标模块上半部显示其上边线，下半部显示其下边线
.briefing__module--drop-before::before,
.briefing__module--drop-after::after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  z-index: 4;
  height: 2px;
  border-radius: var(--radius-full);
  background: var(--brand-500);
  pointer-events: none;
}

.briefing__module--drop-before::before {
  top: -9px;
}

.briefing__module--drop-after::after {
  bottom: -9px;
}
</style>
