/** タイトル／スタート導線用のライブ会場風背景（操作を阻害しない） */
export function LiveStageBackdrop() {
  const sparkles = [
    { left: '8%', top: '18%', delay: '0s', char: '✦', size: 'text-sm' },
    { left: '22%', top: '8%', delay: '0.8s', char: '★', size: 'text-xs' },
    { left: '38%', top: '22%', delay: '1.4s', char: '♪', size: 'text-sm' },
    { left: '58%', top: '12%', delay: '0.3s', char: '✧', size: 'text-xs' },
    { left: '72%', top: '20%', delay: '1.1s', char: '★', size: 'text-sm' },
    { left: '88%', top: '10%', delay: '1.7s', char: '♪', size: 'text-xs' },
    { left: '14%', top: '42%', delay: '2.1s', char: '✦', size: 'text-xs' },
    { left: '46%', top: '36%', delay: '0.6s', char: '♪', size: 'text-sm' },
    { left: '80%', top: '40%', delay: '1.9s', char: '✧', size: 'text-xs' },
    { left: '30%', top: '58%', delay: '1.2s', char: '★', size: 'text-[10px]' },
    { left: '66%', top: '55%', delay: '2.4s', char: '✦', size: 'text-xs' },
    { left: '92%', top: '62%', delay: '0.5s', char: '♪', size: 'text-[10px]' },
  ] as const

  return (
    <div
      className="live-stage-backdrop pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden
    >
      <div className="live-stage-glow absolute inset-0" />
      <div className="live-stage-spotlight absolute -top-24 left-1/2 h-72 w-[120%] -translate-x-1/2" />
      {sparkles.map((sparkle, index) => (
        <span
          key={`${sparkle.char}-${index}`}
          className={`live-sparkle absolute ${sparkle.size}`}
          style={{
            left: sparkle.left,
            top: sparkle.top,
            animationDelay: sparkle.delay,
          }}
        >
          {sparkle.char}
        </span>
      ))}
      <div className="live-penlight-band absolute inset-x-0 bottom-0 h-28" />
    </div>
  )
}
