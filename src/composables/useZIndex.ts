/**
 * 全局弹层 z-index 管理（参考 element-ui PopupManager）
 * 默认层级 2000，每次取号自增 1；后打开的弹层取到更大值，实现多层叠加时后开者在上
 */
let currentZIndex = 2000

export function nextZIndex(): number {
  return ++currentZIndex
}
