/** 倍率を画面用の短い数値にする */
export function formatMult(value: number): string {
  return Number(value.toFixed(2)).toString()
}
