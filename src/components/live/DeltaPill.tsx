/** 増加／減少の色分けプレビューピル */
export function DeltaPill({
  value,
  label,
  suffix = '',
  emphasize = false,
}: {
  value: number
  label?: string
  suffix?: string
  emphasize?: boolean
}) {
  if (value === 0) return null
  const positive = value > 0
  const text = `${label ? `${label} ` : ''}${positive ? '+' : ''}${value.toLocaleString('ja-JP')}${suffix}`
  return (
    <span
      className={[
        'inline-flex shrink-0 items-center rounded-full px-1.5 py-0.5 text-[9px] font-black tabular-nums ring-1',
        emphasize ? 'text-[10px] shadow-md' : '',
        positive
          ? 'bg-cyan-400/25 text-cyan-100 ring-cyan-300/50'
          : 'bg-orange-500/30 text-orange-100 ring-orange-300/50',
      ].join(' ')}
    >
      {text}
    </span>
  )
}
