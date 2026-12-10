/**
 * Sparkline 迷你走势图渲染器（Canvas，零依赖）
 * 图片参考：折线 + 底部渐变填充的面积迷你图（行情列表/卡片趋势用）
 */

export interface SparklineOptions {
  /** 线条颜色（任意 CSS 颜色值）；渐变填充同源色。默认取项目涨绿 --green-900 的字面值 */
  color?: string;
  /** 渐变顶部色；缺省由 color 加透明度生成 */
  fillColor?: string;
  /** 渐变顶部不透明度，向下渐隐到 0，默认 0.25 */
  fillOpacity?: number;
  /** 线宽（CSS 像素），默认 1.5 */
  lineWidth?: number;
  /** 四周留白（CSS 像素），默认 2 */
  padding?: number;
  /** 是否绘制渐变填充，默认 true */
  fill?: boolean;
  /** 平滑曲线（二次贝塞尔），默认 false 折线 */
  smooth?: boolean;
  /** 画布 CSS 尺寸；缺省读 canvas.clientWidth/Height */
  width?: number;
  height?: number;
}

/** 默认颜色与 --green-900（#19bf86）一致；Canvas 无法直接引用 CSS 变量，改色时由调用方传入解析值 */
const DEFAULT_COLOR = "#19bf86";

/** 解析颜色为 [r, g, b]，仅支持 #rgb/#rrggbb/rgb()/rgba()，解析失败返回 null */
function parseRgb(color: string): [number, number, number] | null {
  const c = color.trim();
  const hex = /^#([0-9a-f]{3,8})$/i.exec(c)?.[1];
  if (hex) {
    if (hex.length === 3 || hex.length === 4) {
      return [0, 1, 2].map((i) => parseInt(hex[i]! + hex[i]!, 16)) as [
        number,
        number,
        number
      ];
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16),
      ];
    }
    return null;
  }
  const m = /^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i.exec(c);
  if (!m?.[1] || !m[2] || !m[3]) return null;
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * 在 canvas 上渲染带渐变填充的面积迷你图
 * @param {HTMLCanvasElement} canvas - 目标画布（内部按 devicePixelRatio 缩放，保证高清屏清晰）
 * @param {number[]} data - 数据序列；非有限值会被忽略
 * @param {SparklineOptions} options - 见 SparklineOptions
 */
export function renderSparkline(
  canvas: HTMLCanvasElement,
  data: number[],
  options: SparklineOptions = {}
): void {
  const {
    color = DEFAULT_COLOR,
    fillColor,
    fillOpacity = 0.25,
    lineWidth = 1.5,
    padding = 2,
    fill = true,
    smooth = false,
  } = options;

  const cssWidth = options.width ?? canvas.clientWidth;
  const cssHeight = options.height ?? canvas.clientHeight;
  const values = data.filter(Number.isFinite);

  // 尺寸不可用或有效点不足时清空画布直接返回
  if (cssWidth <= 0 || cssHeight <= 0 || values.length < 2) {
    canvas.width = Math.max(0, Math.round(cssWidth * devicePixelRatio));
    canvas.height = Math.max(0, Math.round(cssHeight * devicePixelRatio));
    return;
  }

  const dpr = devicePixelRatio || 1;
  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  // 值域过窄（横盘/等值）时给一个最小跨度，避免线贴边或退化成填充块
  const span = max - min || Math.abs(max) * 0.02 || 1;
  const innerW = Math.max(1, cssWidth - padding * 2);
  const innerH = Math.max(1, cssHeight - padding * 2);
  const stepX = innerW / (values.length - 1);
  const toX = (i: number) => padding + i * stepX;
  const toY = (v: number) => padding + (1 - (v - min) / span) * innerH;

  const bottom = cssHeight - padding;
  const line = new Path2D();
  line.moveTo(toX(0), toY(values[0] as number));

  // 折线：直线连接；平滑：经过相邻中点的二次贝塞尔（数据点作控制点，顶点近似、不过冲）
  for (let i = 1; i < values.length; i++) {
    const x = toX(i);
    const y = toY(values[i] as number);
    if (smooth && i < values.length - 1) {
      const midX = (x + toX(i + 1)) / 2;
      const midY = (y + toY(values[i + 1] as number)) / 2;
      line.quadraticCurveTo(x, y, midX, midY);
    } else {
      line.lineTo(x, y);
    }
  }

  // 描边样式先于绘制设置，避免默认样式闪现
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = color;

  if (fill) {
    // 面积路径：复用折线并延伸到底边闭合
    const area = new Path2D(line);
    area.lineTo(toX(values.length - 1), bottom);
    area.lineTo(toX(0), bottom);
    area.closePath();

    const rgb = parseRgb(fillColor ?? color);
    let fillStyle: string | CanvasGradient;
    if (rgb) {
      const [r, g, b] = rgb;
      const gradient = ctx.createLinearGradient(0, padding, 0, bottom);
      gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${fillOpacity})`);
      gradient.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      fillStyle = gradient;
    } else {
      // 非可解析色（如 CSS 变量名）兜底：用 globalAlpha 实现半透明纯色填充
      fillStyle = fillColor ?? color;
      ctx.globalAlpha = fillOpacity;
    }
    ctx.fillStyle = fillStyle;
    ctx.fill(area);
    ctx.globalAlpha = 1;
  }

  ctx.stroke(line);
}
