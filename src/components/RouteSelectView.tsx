import type { RouteOption } from '../logic/routeManager.ts'
import type { ExplorationState } from '../types/game.ts'

interface RouteSelectViewProps {
  state: ExplorationState
  options: readonly RouteOption[]
  onSelect: (optionId: string) => void
}

/** 次のルートを選ぶ画面。ボス階層は1択で警告表示 */
export function RouteSelectView({ state, options, onSelect }: RouteSelectViewProps) {
  const isBoss = options.length === 1 && options[0]?.routeType === 'boss'

  return (
    <section className="flex min-h-svh flex-col gap-4 p-3 pb-8" aria-labelledby="route-title">
      <header className="space-y-1">
        <p className="text-sm text-slate-400">B{state.floor}F</p>
        <h1 id="route-title" className="text-2xl font-black">
          {isBoss ? 'ボス階層' : '次のルートを選択'}
        </h1>
        <p className="text-sm text-slate-300">
          スタミナ {state.stamina}/{state.maxStamina} / メンタル {state.mental}/{state.maxMental} / トキメキ{' '}
          {state.tokimeki}
        </p>
      </header>

      <div className={`grid gap-3 ${options.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
        {options.map((option) => {
          const boss = option.routeType === 'boss'
          return (
            <button
              key={option.id}
              type="button"
              className={`rounded-2xl p-4 text-left touch-manipulation ring-1 active:scale-[0.99] ${
                boss
                  ? 'bg-gradient-to-br from-rose-950 via-violet-950 to-slate-950 ring-rose-400/60'
                  : 'bg-slate-900 ring-white/10'
              }`}
              onClick={() => onSelect(option.id)}
            >
              <p className={`text-xs font-bold tracking-wide ${boss ? 'text-rose-300' : 'text-pink-300'}`}>
                {routeBadge(option.routeType)}
              </p>
              <h2 className={`mt-1 text-xl font-black ${boss ? 'text-rose-100' : 'text-white'}`}>
                {option.title}
              </h2>
              <p className="mt-2 text-sm text-slate-300">
                <span className="font-bold text-rose-200">リスク</span> {option.risk}
              </p>
              <p className="mt-1 text-sm text-slate-300">
                <span className="font-bold text-amber-200">リターン</span> {option.reward}
              </p>
              <p
                className={`mt-4 min-h-11 rounded-xl px-3 py-2 text-center text-sm font-black ${
                  boss ? 'bg-rose-500 text-white' : 'bg-pink-500 text-white'
                }`}
              >
                {boss ? 'ボスに挑む' : 'このルートへ'}
              </p>
            </button>
          )
        })}
      </div>
    </section>
  )
}

function routeBadge(routeType: RouteOption['routeType']): string {
  if (routeType === 'boss') return 'BOSS WARNING'
  if (routeType === 'elite_stage') return 'ELITE'
  if (routeType === 'rest_spot') return 'SAFE'
  return 'EXPLORE'
}
