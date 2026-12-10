<template>
  <canvas
    v-if="hasData"
    ref="canvasRef"
    class="briefing-sparkline"
    :style="sizeStyle"
    aria-hidden="true"
  />
  <div
    v-else
    class="briefing-sparkline briefing-sparkline--empty"
    :style="sizeStyle"
    aria-hidden="true"
  />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { renderSparkline } from "@/utils/sparkline";

defineOptions({ name: "BriefingSparkline" });

const props = withDefaults(
  defineProps<{
    /** 数据序列（非有限值会被忽略） */
    data: number[];
    /** 涨跌方向：线条与渐变同色，涨绿跌红、持平灰 */
    direction?: "up" | "down" | "flat";
    /** 画布 CSS 宽高 */
    width?: number;
    height?: number;
    /** 是否平滑曲线 */
    smooth?: boolean;
  }>(),
  {
    direction: "flat",
    width: 0,
    height: 0,
    smooth: true,
  },
);

const canvasRef = ref<HTMLCanvasElement | null>(null);

const hasData = computed(() => props.data.filter(Number.isFinite).length >= 2);

const sizeStyle = computed(() => ({
  width: props.width ? `${props.width}px` : undefined,
  height: props.height ? `${props.height}px` : undefined,
}));

/** Canvas 无法直接引用 CSS 变量，绘制前解析语义色（黑白双模式同值） */
function lineColor(): string {
  const name =
    props.direction === "down"
      ? "--down-900"
      : props.direction === "flat"
        ? "--fg-quaternary"
        : "--up-900";
  const color = getComputedStyle(
    canvasRef.value ?? document.documentElement,
  )
    .getPropertyValue(name)
    .trim();
  return color || "#19bf86";
}

function draw() {
  const canvas = canvasRef.value;
  if (!canvas) return;
  renderSparkline(canvas, props.data, {
    color: lineColor(),
    smooth: props.smooth,
  });
}

// 父容器在抽屉动画期间尺寸变化，观察重绘
let resizeObserver: ResizeObserver | undefined;

watch([() => props.data, hasData, () => props.direction], draw, {
  flush: "post",
});

watch(canvasRef, (canvas, prev) => {
  if (prev) resizeObserver?.unobserve(prev);
  if (canvas) resizeObserver?.observe(canvas);
});

onMounted(() => {
  resizeObserver = new ResizeObserver(draw);
  if (canvasRef.value) resizeObserver.observe(canvasRef.value);
  draw();
});

onBeforeUnmount(() => resizeObserver?.disconnect());
</script>

<style scoped lang="scss">
.briefing-sparkline {
  display: block;
  width: 100%;
  height: 48px;

  // 无数据态：垂直居中 1px 横线 + 下方渐隐面积（与行情列表迷你图同视觉）
  &--empty {
    position: relative;

    &::before {
      content: "";
      position: absolute;
      top: 50%;
      right: 0;
      left: 0;
      height: 1px;
      background: var(--fg-quaternary);
    }

    &::after {
      content: "";
      position: absolute;
      top: calc(50% + 1px);
      right: 0;
      bottom: 0;
      left: 0;
      background: linear-gradient(
        to bottom,
        color-mix(in srgb, var(--fg-primary) 12%, transparent),
        transparent
      );
    }
  }
}
</style>
