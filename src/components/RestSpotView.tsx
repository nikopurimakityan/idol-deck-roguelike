import { REST_RECOVER_AMOUNT } from '../logic/explorationActions.ts'
import { listDeck } from '../logic/explorationActions.ts'
import type { ExplorationState } from '../types/game.ts'

interface RestSpotViewProps {
  state: ExplorationState
  onRecoverStamina: () => void
  onRecoverMental: () => void
  onRemoveCurse: () => void
  onContinue: () => void
  resolved: boolean
}

/** 安全地帯。回復かお邪魔除去を1つ選んで次へ */
export function RestSpotView({
  state,
  onRecoverStamina,
  onRecoverMental,
  onRemoveCurse,
  onContinue,
  resolved,
}: RestSpotViewProps) {
  const curseCount = listDeck(state).filter((card) => card.definition.isCurse).length

  return (
    <section className="flex min-h-svh flex-col gap-4 p-3 pb-8" aria-labelledby="rest-title">
      <header>
        <p className="text-sm text-emerald-300">SAFE ZONE</p>
        <h1 id="rest-title" className="text-2xl font-black">
          B{state.floor}F 安全地帯
        </h1>
        <p className="mt-2 text-sm text-slate-300">
          ステージはありません。コンディションを整えて次の階層へ進もう。
        </p>
        <p className="mt-2 text-sm">
          スタミナ {state.stamina}/{state.maxStamina} / メンタル {state.mental}/{state.maxMental}
        </p>
      </header>

      {!resolved ? (
        <div className="space-y-3">
          <button
            type="button"
            className="min-h-12 w-full rounded-xl bg-emerald-600 font-bold text-white"
            onClick={onRecoverStamina}
          >
            スタミナ +{REST_RECOVER_AMOUNT}
          </button>
          <button
            type="button"
            className="min-h-12 w-full rounded-xl bg-sky-600 font-bold text-white"
            onClick={onRecoverMental}
          >
            メンタル +{REST_RECOVER_AMOUNT}
          </button>
          <button
            type="button"
            className="min-h-12 w-full rounded-xl bg-slate-700 font-bold text-white disabled:opacity-40"
            disabled={curseCount === 0}
            onClick={onRemoveCurse}
          >
            お邪魔カードを1枚除去（所持 {curseCount}）
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-slate-900 p-4">
          <p className="font-bold text-emerald-200">休息を取った。</p>
          <p className="mt-2 text-sm text-slate-300">
            スタミナ {state.stamina}/{state.maxStamina} / メンタル {state.mental}/{state.maxMental}
          </p>
          <button
            type="button"
            className="mt-4 min-h-12 w-full rounded-xl bg-amber-300 font-black text-slate-950"
            onClick={onContinue}
          >
            次の階層へ
          </button>
        </div>
      )}
    </section>
  )
}
