<template>
  <svg
    aria-hidden="true"
    pointer-events="none"
    :height="size"
    :width="size"
    viewBox="0 0 32 32"
  >
    <!-- BTC -->
    <template v-if="coin === 'BTC'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#F7931A"
      />
      <path
        fill="#fff"
        d="M23.189 14.02c.314-2.096-1.283-3.223-3.465-3.975l.708-2.84-1.728-.43-.69 2.765-1.382-.345.69-2.765-1.727-.43-.709 2.84c-.352-.08-.7-.16-1.042-.24l.001-.002-2.386-.595-.46 1.846s1.283.294 1.256.312c.7.175.827.638.806 1.006l-.807 3.235c.048.012.11.03.179.057l-.181-.045-1.131 4.532c-.086.213-.303.533-.793.412.018.026-1.256-.313-1.256-.313l-.858 1.978 2.252.561c.366.092.724.188 1.076.28l-.716 2.872 1.727.43.708-2.84c.434.118.855.227 1.267.329l-.705 2.829 1.728.43.716-2.866c2.95.558 5.17.333 6.105-2.333.753-2.152-.037-3.392-1.59-4.2 1.13-.26 1.98-1.003 2.206-2.537zm-3.96 5.537c-.533 2.152-4.148.989-5.32.697l.95-3.805c1.172.293 4.925.874 4.37 3.108zm.535-5.567c-.487 1.953-3.495.96-4.47.717l.861-3.45c.975.243 4.114.699 3.609 2.733z"
      />
    </template>
    <!-- ETH -->
    <template v-else-if="coin === 'ETH'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#627EEA"
      />
      <g fill="#fff">
        <path
          fill-opacity=".602"
          d="M16.498 4v8.87l7.497 3.35z"
        />
        <path d="M16.498 4L9 16.22l7.498-3.35z" />
        <path
          fill-opacity=".602"
          d="M16.498 21.968v6.027L24 17.616z"
        />
        <path d="M16.498 27.995v-6.028L9 17.616z" />
        <path
          fill-opacity=".2"
          d="M16.498 20.573l7.497-4.353-7.497-3.348z"
        />
        <path
          fill-opacity=".602"
          d="M9 16.22l7.498 4.353v-7.701z"
        />
      </g>
    </template>
    <!-- USDT -->
    <template v-else-if="coin === 'USDT'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#26A17B"
      />
      <path
        fill="#fff"
        d="M17.922 17.383c-.11.008-.677.042-1.942.042-1.01 0-1.72-.03-1.871-.042v.006c-2.295.101-4.01.5-4.01.978 0 .478 1.715.877 4.01.978v1.557c.151.012.871.042 1.88.042 1.255 0 1.822-.035 1.933-.043v-1.556c2.294-.101 4.006-.5 4.006-.978 0-.478-1.712-.877-4.006-.978z"
      />
      <path
        fill="#fff"
        d="M17.922 15.996v-1.322h3.194v-2.18H10.88v2.18h3.193v1.321c-2.596.119-4.55.633-4.55 1.249 0 .615 1.954 1.129 4.55 1.249v4.483h1.848v-4.484c2.594-.119 4.545-.633 4.545-1.248 0-.616-1.951-1.129-4.544-1.248z"
      />
    </template>
    <!-- USDC -->
    <template v-else-if="coin === 'USDC'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#2775CA"
      />
      <g
        fill="none"
        stroke="#fff"
        stroke-width="2"
      >
        <circle
          cx="16"
          cy="16"
          r="7.6"
        />
        <path
          stroke-linecap="round"
          d="M16 9.6v12.8"
        />
        <path
          stroke-linecap="round"
          d="M18.7 12.7c-.4-1-1.5-1.6-2.7-1.6-1.5 0-2.7.9-2.7 2.2 0 1.3 1.1 1.8 2.7 2.2 1.6.4 2.7.9 2.7 2.2 0 1.3-1.2 2.2-2.7 2.2-1.4 0-2.5-.7-2.9-1.8"
        />
      </g>
    </template>
    <!-- BNB -->
    <template v-else-if="coin === 'BNB'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#F3BA2F"
      />
      <path
        fill="#fff"
        d="M12.116 14.404L16 10.52l3.886 3.886 2.26-2.26L16 6l-6.144 6.144 2.26 2.26zM6 16l2.26-2.26L10.52 16l-2.26 2.26L6 16zm6.116 1.596L16 21.48l3.886-3.886 2.26 2.259L16 26l-6.144-6.144-.002-.002 2.262-2.258zM21.48 16l2.26-2.26L26 16l-2.26 2.26L21.48 16zm-3.188-.002h.002V16L16 18.294l-2.293-2.293-.001-.001.001-.001L16 13.707l2.293 2.292z"
      />
    </template>
    <!-- SOL -->
    <template v-else-if="coin === 'SOL'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#fff"
      />
      <defs>
        <linearGradient
          id="coin-sol-grad"
          gradientUnits="userSpaceOnUse"
          x1="7"
          x2="25"
          y1="22"
          y2="10"
        >
          <stop
            offset="0"
            stop-color="#00FFA3"
          />
          <stop
            offset="1"
            stop-color="#DC1FFF"
          />
        </linearGradient>
      </defs>
      <g fill="url(#coin-sol-grad)">
        <path d="M11.6 9.6h13L20.2 12.9h-13z" />
        <path d="M7.2 14.4h13l4.4 3.3h-13z" />
        <path d="M11.6 19.1h13l-4.4 3.3h-13z" />
      </g>
    </template>
    <!-- XRP -->
    <template v-else-if="coin === 'XRP'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#fff"
      />
      <g fill="#23292F">
        <path d="M23.08 8h3.29l-6.86 6.78a4.21 4.21 0 0 1-5.89 0L6.75 8h3.3l4.6 4.54a1.35 1.35 0 0 0 1.89 0L23.08 8z" />
        <path d="M8.75 24h-3.3l6.86-6.77a4.21 4.21 0 0 1 5.89 0L25.06 24h-3.3l-4.6-4.54a1.35 1.35 0 0 0-1.89 0L8.75 24z" />
      </g>
    </template>
    <!-- DOGE -->
    <template v-else-if="coin === 'DOGE'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#C2A633"
      />
      <path
        fill="#fff"
        d="M16.3 15.69h-3.2v3.2h3.2v3.21h-3.2v3.2h3.2a9.61 9.61 0 1 0 0-19.21h-3.2v3.2h3.2v3.2zm-6.4-6.4v-3.21A12.81 12.81 0 0 0 3.2 16a12.81 12.81 0 0 0 6.7 11.92v-3.21A9.61 9.61 0 0 1 6.4 16a9.61 9.61 0 0 1 3.5-6.71z"
      />
    </template>
    <!-- ADA -->
    <template v-else-if="coin === 'ADA'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#0033AD"
      />
      <g fill="#fff">
        <circle
          cx="16"
          cy="16"
          r="2.3"
        />
        <circle
          cx="16"
          cy="8.6"
          r="1.7"
        />
        <circle
          cx="22.4"
          cy="12.3"
          r="1.7"
        />
        <circle
          cx="22.4"
          cy="19.7"
          r="1.7"
        />
        <circle
          cx="16"
          cy="23.4"
          r="1.7"
        />
        <circle
          cx="9.6"
          cy="19.7"
          r="1.7"
        />
        <circle
          cx="9.6"
          cy="12.3"
          r="1.7"
        />
        <circle
          cx="21.2"
          cy="7.4"
          r="1"
        />
        <circle
          cx="10.8"
          cy="7.4"
          r="1"
        />
        <circle
          cx="25"
          cy="14.6"
          r="1"
        />
        <circle
          cx="25"
          cy="17.4"
          r="1"
        />
        <circle
          cx="21.2"
          cy="24.6"
          r="1"
        />
        <circle
          cx="10.8"
          cy="24.6"
          r="1"
        />
        <circle
          cx="7"
          cy="17.4"
          r="1"
        />
        <circle
          cx="7"
          cy="14.6"
          r="1"
        />
      </g>
    </template>
    <!-- AVAX -->
    <template v-else-if="coin === 'AVAX'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#E84142"
      />
      <g fill="#fff">
        <path d="M16.5 8.6L25.2 23.4H12.6z" />
        <path d="M7.2 23.4h4.4l-2.2-3.6z" />
      </g>
    </template>
    <!-- DOT -->
    <template v-else-if="coin === 'DOT'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#E6007A"
      />
      <g fill="#fff">
        <ellipse
          cx="16"
          cy="9.8"
          rx="4.6"
          ry="2.3"
        />
        <ellipse
          cx="16"
          cy="22.2"
          rx="4.6"
          ry="2.3"
        />
        <circle
          cx="10"
          cy="13.6"
          r="2.4"
        />
        <circle
          cx="22"
          cy="13.6"
          r="2.4"
        />
        <circle
          cx="10"
          cy="18.4"
          r="2.4"
        />
        <circle
          cx="22"
          cy="18.4"
          r="2.4"
        />
      </g>
    </template>
    <!-- LINK -->
    <template v-else-if="coin === 'LINK'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#2A5ADA"
      />
      <path
        fill="none"
        stroke="#fff"
        stroke-width="3.6"
        d="M16 8.2l6.7 3.9v7.8L16 23.8l-6.7-3.9v-7.8z"
      />
    </template>
    <!-- TON -->
    <template v-else-if="coin === 'TON'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#0098EA"
      />
      <path
        fill="#fff"
        d="M9.4 8.8h13.2c1.7 0 2.8 1.9 2 3.4l-7 12.4c-.7 1.3-2.5 1.3-3.2 0l-7-12.4c-.8-1.5.3-3.4 2-3.4z"
      />
    </template>
    <!-- LTC -->
    <template v-else-if="coin === 'LTC'">
      <circle
        cx="16"
        cy="16"
        r="16"
        fill="#345D9D"
      />
      <g
        fill="none"
        stroke="#fff"
        stroke-linecap="round"
        stroke-width="2.6"
      >
        <path d="M13.9 8.6v14.8h6.3" />
        <path d="M10.6 15.9l6.6-3.6" />
      </g>
    </template>
    <!-- 未收录币种：品牌色/哈希色圆 + 首字母 -->
    <template v-else>
      <circle
        cx="16"
        cy="16"
        r="16"
        :fill="fallbackBg"
      />
      <text
        x="16"
        y="21"
        fill="#fff"
        font-size="14"
        font-weight="700"
        text-anchor="middle"
      >{{ letter }}</text>
    </template>
  </svg>
</template>

<script setup lang="ts">
import { computed } from "vue";

defineOptions({ name: "CoinIcon" });

const props = withDefaults(
  defineProps<{
    /** 币种符号（BTC / ETH，或 BTCUSDT 合约名，自动去 USDT 后缀） */
    symbol: string;
    /** 边长（px） */
    size?: string;
  }>(),
  { size: "16" },
);

/** 归一化符号：大写 + 去掉 USDT 计价后缀 */
const coin = computed(() => {
  const raw = props.symbol.trim().toUpperCase();
  return raw.length > 4 && raw.endsWith("USDT") ? raw.slice(0, -4) : raw;
});

const letter = computed(() => coin.value.slice(0, 1) || "?");

/** 已知但未画币标的币种品牌色 */
const BRAND_COLORS: Record<string, string> = {
  TRX: "#EF0027",
  SHIB: "#FFA409",
  PEPE: "#3D9E3D",
  XLM: "#141414",
  FIL: "#0090FF",
  ATOM: "#5064FB",
  NEAR: "#5F8AFA",
  APT: "#5A67DF",
  ARB: "#2D374B",
  OP: "#FF0420",
};

/** 兜底调色板：完全未知的符号按首字符哈希取色 */
const PALETTE = [
  "#6E7BFF",
  "#0EA5E9",
  "#F59E0B",
  "#10B981",
  "#EC4899",
  "#8B5CF6",
  "#F97316",
  "#14B8A6",
];

const fallbackBg = computed(() => {
  const brand = BRAND_COLORS[coin.value];
  if (brand) return brand;
  let hash = 0;
  for (const ch of coin.value) hash += ch.charCodeAt(0);
  return PALETTE[hash % PALETTE.length];
});
</script>
