<template>
  <div class="market-heatmap">
    <!-- 面积口径切换：市值 / 交易量（同一批币，重排矩形） -->
    <div class="market-heatmap__bar">
      <div class="market-heatmap__metric">
        <button
          type="button"
          class="market-heatmap__metric-btn"
          :class="{ 'market-heatmap__metric-btn--on': metric === 'marketCap' }"
          @click="metric = 'marketCap'"
        >
          市值
        </button>
        <button
          type="button"
          class="market-heatmap__metric-btn"
          :class="{ 'market-heatmap__metric-btn--on': metric === 'volume24h' }"
          @click="metric = 'volume24h'"
        >
          交易量
        </button>
      </div>
      <div
        class="market-heatmap__legend"
        title="面积 = 市值或 24h 成交额（左侧切换）· 颜色 = 24h 涨跌强度，超过 ±8% 为最深色"
      >
        <span class="market-heatmap__legend-label">-8%</span>
        <span class="market-heatmap__legend-bar" />
        <span class="market-heatmap__legend-label">+8%</span>
      </div>
    </div>
    <div
      ref="mapEl"
      class="market-heatmap__map"
    >
      <template v-if="tiles.length">
        <div
          v-for="tile in tiles"
          :key="tile.coin.symbol"
          class="market-heatmap__wrap"
          :style="wrapStyle(tile)"
        >
          <button
            type="button"
            class="market-heatmap__tile"
            :class="cellClass(tile.coin)"
            :disabled="!jumpable.has(tile.coin.symbol)"
            :title="cellTitle(tile.coin)"
            @click="emit('jump', tile.coin.symbol)"
          >
            <CoinIcon
              v-if="tile.showIcon"
              :symbol="tile.coin.symbol"
              :size="String(tileIconSize(tile))"
            />
            <span
              v-if="tile.showTicker"
              class="market-heatmap__symbol"
              :style="{ fontSize: `${tileFontSize(tile)}px` }"
            >{{ tile.coin.symbol }}</span>
            <span
              v-if="tile.showPct"
              class="market-heatmap__pct"
              :style="{ fontSize: `${pctFontSize(tile)}px` }"
            >{{ tile.coin.changePct }}</span>
          </button>
          <button
            type="button"
            class="market-heatmap__star"
            :class="{ 'market-heatmap__star--on': watchHas(tile.coin.symbol) }"
            :title="watchHas(tile.coin.symbol) ? `取消关注 ${tile.coin.symbol}` : `关注 ${tile.coin.symbol}（加入右下自选卡）`"
            @click="toggleWatch(tile.coin.symbol)"
          >
            <SvgIcon
              name="star"
              size="12"
            />
          </button>
        </div>
      </template>
      <p
        v-else
        class="market-heatmap__empty"
      >
        {{ emptyText }}
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import CoinIcon from "@/components/ui/coin-icon/index.vue";
import SvgIcon from "@/components/ui/svg-icon/index.vue";
import { useWatchlist } from "@/composables/useWatchlist";

import type { MarketMover } from "../market-data";

defineOptions({ name: "MarketHeatmap" });

const props = defineProps<{
  /** 热力数据：市值前 24 币（symbol/price/changePct/marketCap/volume24h） */
  coins: MarketMover[];
  /** 站内可跳现货的 base 集合（大写） */
  jumpable: Set<string>;
  /** 空态文案（区分加载中与加载失败） */
  emptyText?: string;
}>();

const emit = defineEmits<{
  /** 点击站内可交易的币种请求跳现货页 */
  jump: [base: string];
}>();

const { has: watchHas, toggle: toggleWatch } = useWatchlist();

/** 面积口径：市值（默认）或 24h 成交额 */
const metric = ref<"marketCap" | "volume24h">("marketCap");

/** 单个树图块：坐标/尺寸为容器百分比（0-100），wPx/hPx 为实测像素 */
interface HeatTile {
  coin: MarketMover;
  x: number;
  y: number;
  w: number;
  h: number;
  wPx: number;
  hPx: number;
  /** 块够大时才显示 symbol */
  showTicker: boolean;
  /** 更大时才显示涨跌幅 */
  showPct: boolean;
  /** 大块才显示币种图标（太小会挤压文字） */
  showIcon: boolean;
}

interface TreeMapItem {
  coin: MarketMover;
  /** 归一化后的面积 */
  value: number;
}

interface TreeMapRect {
  coin: MarketMover;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 矩形树图布局（squarified treemap，Bruls 贪心算法）
 *  面积按占比归一化到 100×100，块尽量接近正方形 */
function squarify(items: TreeMapItem[], width: number, height: number): TreeMapRect[] {
  const total = items.reduce((sum, it) => sum + it.value, 0);
  if (total <= 0) return [];
  const rest = items
    .map((it) => ({ coin: it.coin, value: (it.value / total) * (width * height) }))
    .sort((a, b) => b.value - a.value);
  const rects: TreeMapRect[] = [];
  let x = 0;
  let y = 0;
  let w = width;
  let h = height;
  // 一行块的最差长宽比：值越小说明行内块越接近正方形
  const worst = (row: TreeMapItem[], side: number): number => {
    const sum = row.reduce((acc, it) => acc + it.value, 0);
    const thick = sum / side;
    return Math.max(
      ...row.map((it) => Math.max((thick * thick) / it.value, it.value / (thick * thick))),
    );
  };
  while (rest.length) {
    const side = Math.min(w, h);
    if (side <= 0) break;
    const first = rest.shift();
    if (!first) break;
    const row: TreeMapItem[] = [first];
    // 贪心并入：只要最差长宽比不变差就继续
    while (rest.length) {
      const candidate = rest[0];
      if (!candidate) break;
      if (worst([...row, candidate], side) <= worst(row, side)) {
        row.push(rest.shift() as TreeMapItem);
      } else {
        break;
      }
    }
    const sum = row.reduce((acc, it) => acc + it.value, 0);
    if (w >= h) {
      // 剩余区更宽：整行竖排在左侧
      const colW = sum / h;
      if (!Number.isFinite(colW) || colW <= 0) break;
      let cy = y;
      for (const it of row) {
        const ih = it.value / colW;
        rects.push({ coin: it.coin, x, y: cy, w: colW, h: ih });
        cy += ih;
      }
      x += colW;
      w -= colW;
    } else {
      // 剩余区更高：整行横排在顶部
      const rowH = sum / w;
      if (!Number.isFinite(rowH) || rowH <= 0) break;
      let cx = x;
      for (const it of row) {
        const iw = it.value / rowH;
        rects.push({ coin: it.coin, x: cx, y, w: iw, h: rowH });
        cx += iw;
      }
      y += rowH;
      h -= rowH;
    }
  }
  return rects;
}

/** 容器实测尺寸：字号与文字裁剪阈值都按像素算，不同屏幕下比例一致 */
const mapEl = ref<HTMLElement | null>(null);
const mapSize = ref({ w: 0, h: 0 });
let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  if (!mapEl.value) return;
  resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    mapSize.value = { w: entry.contentRect.width, h: entry.contentRect.height };
  });
  resizeObserver.observe(mapEl.value);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  resizeObserver = null;
});

const tiles = computed<HeatTile[]>(() => {
  const items = props.coins
    .map((coin) => ({ coin, value: metric.value === "marketCap" ? coin.marketCap ?? 0 : coin.volume24h ?? 0 }))
    .filter((it) => Number.isFinite(it.value) && it.value > 0);
  return squarify(items, 100, 100).map((rect) => {
    const wPx = (rect.w / 100) * mapSize.value.w;
    const hPx = (rect.h / 100) * mapSize.value.h;
    return {
      ...rect,
      wPx,
      hPx,
      showTicker: wPx >= 46 && hPx >= 30,
      showPct: wPx >= 72 && hPx >= 56,
      showIcon: wPx >= 60 && hPx >= 60,
    };
  });
});

function wrapStyle(tile: HeatTile): Record<string, string> {
  return {
    left: `${tile.x}%`,
    top: `${tile.y}%`,
    width: `${tile.w}%`,
    height: `${tile.h}%`,
  };
}

/** 字号随块的最小边等比缩放（10-34px），大币大字、小币小字 */
function tileFontSize(tile: HeatTile): number {
  return Math.max(10, Math.min(34, Math.min(tile.wPx, tile.hPx) * 0.3));
}

/** 币种图标边长随块缩放（12-20px），只在 showIcon 的块上出现 */
function tileIconSize(tile: HeatTile): number {
  return Math.max(12, Math.min(20, Math.round(tileFontSize(tile) * 0.7)));
}

function pctFontSize(tile: HeatTile): number {
  return Math.max(9, Math.min(22, tileFontSize(tile) * 0.6));
}

/** 涨跌幅 → 强度分级（背景色深浅） */
function intensity(coin: MarketMover): number {
  const pct = Number(coin.changePct.replace("%", ""));
  if (!Number.isFinite(pct)) return 0;
  const abs = Math.abs(pct);
  if (abs < 0.5) return 0;
  if (abs < 2) return 1;
  if (abs < 4) return 2;
  if (abs < 8) return 3;
  return 4;
}

function cellClass(coin: MarketMover): string {
  const pct = Number(coin.changePct.replace("%", ""));
  if (!Number.isFinite(pct) || Math.abs(pct) < 0.5) return "market-heatmap__tile--flat";
  const level = intensity(coin);
  return pct > 0
    ? `market-heatmap__tile--up-${level}`
    : `market-heatmap__tile--down-${level}`;
}

function cellTitle(coin: MarketMover): string {
  const tradeable = props.jumpable.has(coin.symbol);
  const hint = tradeable ? ` · 点击进入 ${coin.symbol}/USDT 现货` : " · 站内暂无该交易对";
  return `${coin.symbol} ${coin.price}（24h ${coin.changePct}）${hint}`;
}
</script>

<style scoped lang="scss">
.market-heatmap {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-2);
}

// 口径切换条：左侧分段选择器，右侧说明
.market-heatmap__bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-3);
}

.market-heatmap__metric {
  display: inline-flex;
  gap: 2px;
  padding: 2px;
  background: var(--bg-tertiary);
  border-radius: var(--radius-full);
}

.market-heatmap__metric-btn {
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
    box-shadow: 0 1px 3px color-mix(in srgb, var(--fg-primary) 12%, transparent);
  }
}

// 色阶图例：红→中性→绿渐变条，两端标注 ±8% 分级上限
.market-heatmap__legend {
  display: inline-flex;
  align-items: center;
  gap: var(--spacing-1-5);
}

.market-heatmap__legend-label {
  font-size: 10px;
  font-variant-numeric: tabular-nums;
  color: var(--fg-quaternary);
}

.market-heatmap__legend-bar {
  width: 72px;
  height: 8px;
  border-radius: var(--radius-full);
  background: linear-gradient(
    to right,
    var(--down-900),
    color-mix(in srgb, var(--fg-primary) 12%, var(--bg-surface)),
    var(--up-900)
  );
}

// 矩形树图容器：高度随视口自适应，块绝对定位铺满
.market-heatmap__map {
  position: relative;
  height: clamp(280px, 34vw, 420px);
}

// 块外框：绝对定位由布局算出，padding 充当块间缝隙（透出页面底色）
.market-heatmap__wrap {
  position: absolute;
  padding: 2px;

  &:hover {
    z-index: 2;
  }
}

.market-heatmap__tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border: none;
  border-radius: var(--radius-sm);
  cursor: default;
  transition:
    filter 0.18s ease,
    box-shadow 0.18s ease;

  .market-heatmap__wrap:hover & {
    filter: brightness(1.12);
    box-shadow: 0 6px 16px -6px color-mix(in srgb, var(--fg-primary) 30%, transparent);
  }

  &:disabled {
    cursor: default;
    opacity: 0.92;
  }
}

// 悬浮星标：hover 块时出现，已关注的常亮
.market-heatmap__star {
  position: absolute;
  top: 2px;
  right: 2px;
  display: flex;
  padding: 2px;
  color: var(--fg-quaternary);
  background: none;
  border: none;
  border-radius: var(--radius-xxs);
  cursor: pointer;
  opacity: 0;
  transition:
    opacity 0.15s ease,
    color 0.15s ease,
    transform 0.15s ease;

  .market-heatmap__wrap:hover & {
    opacity: 1;
  }

  &:hover {
    transform: scale(1.2);
  }

  &--on {
    color: var(--fg-warning);
    opacity: 1;
  }
}

// 强度分级：中性底色，涨跌色按级加深
.market-heatmap__tile--flat {
  background: var(--bg-tertiary);
}

.market-heatmap__tile--up-1 {
  background: color-mix(in srgb, var(--up-900) 12%, var(--bg-surface));
}

.market-heatmap__tile--up-2 {
  background: color-mix(in srgb, var(--up-900) 24%, var(--bg-surface));
}

.market-heatmap__tile--up-3 {
  background: color-mix(in srgb, var(--up-900) 40%, var(--bg-surface));
}

.market-heatmap__tile--up-4 {
  background: color-mix(in srgb, var(--up-900) 58%, var(--bg-surface));
}

.market-heatmap__tile--down-1 {
  background: color-mix(in srgb, var(--down-900) 12%, var(--bg-surface));
}

.market-heatmap__tile--down-2 {
  background: color-mix(in srgb, var(--down-900) 24%, var(--bg-surface));
}

.market-heatmap__tile--down-3 {
  background: color-mix(in srgb, var(--down-900) 40%, var(--bg-surface));
}

.market-heatmap__tile--down-4 {
  background: color-mix(in srgb, var(--down-900) 58%, var(--bg-surface));
}

.market-heatmap__symbol {
  max-width: 100%;
  padding: 0 var(--spacing-1);
  overflow: hidden;
  font-weight: 600;
  line-height: 1.15;
  color: var(--fg-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.market-heatmap__pct {
  max-width: 100%;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
  line-height: 1.15;
  color: color-mix(in srgb, var(--fg-primary) 82%, transparent);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.market-heatmap__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0 var(--spacing-4);
  font-size: var(--font-size-text-sm);
  color: var(--fg-tertiary);
  text-align: center;
}
</style>
