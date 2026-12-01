/** 扇状手札の1枚分レイアウト */
export interface FanCardLayout {
  rotate: number
  translateX: number
  translateY: number
  zIndex: number
}

/**
 * 手札枚数に応じた扇状配置を計算する。
 * 回転は浅め（最大±4deg）にし、1〜5枚は極力重ならず、6枚以上でも読みやすさ優先で配置する。
 * 選択中は正面（rotate 0）で手前に浮かせる。
 */
export function computeFanLayout(
  count: number,
  index: number,
  selected = false,
): FanCardLayout {
  if (count <= 0) {
    return { rotate: 0, translateX: 0, translateY: 0, zIndex: 1 }
  }
  if (count === 1) {
    return {
      rotate: 0,
      translateX: 0,
      translateY: selected ? -20 : 0,
      zIndex: selected ? 50 : 1,
    }
  }

  // 総角度を浅く（最大約 ±6deg）
  const maxSpread =
    count <= 3 ? 6 : count <= 5 ? 7 : count <= 7 ? 8 : count <= 10 ? 8 : 9
  const step = maxSpread / (count - 1)
  const rotate = selected ? 0 : -maxSpread / 2 + step * index

  // 6〜7枚までは広めの間隔
  const spacing =
    count <= 2 ? 92 : count <= 3 ? 86 : count <= 5 ? 78 : count <= 7 ? 66 : count <= 9 ? 56 : count <= 12 ? 46 : 38
  const center = (count - 1) / 2
  const translateX = (index - center) * spacing
  const arch = selected ? 0 : Math.abs(index - center) * (count <= 6 ? 1.1 : 0.9)
  const translateY = arch + (selected ? -26 : 0)

  return {
    rotate,
    translateX,
    translateY,
    zIndex: selected ? 50 : index + 1,
  }
}
