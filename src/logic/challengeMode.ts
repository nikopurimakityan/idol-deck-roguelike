import { members } from '../data/index.ts'
import type { MemberDefinition } from '../types/game.ts'

/** 挑戦モード。allstar かグループタグ */
export type ChallengeMode =
  | 'allstar'
  | 'group_muse'
  | 'group_aqours'
  | 'group_nijigasaki'
  | 'group_liella'
  | 'group_hasunosora'
  | 'group_musical'
  | 'group_ikizulive'

export interface ChallengeOption {
  id: ChallengeMode
  label: string
  shortLabel: string
}

export const CHALLENGE_OPTIONS: readonly ChallengeOption[] = [
  { id: 'allstar', label: 'オールスター（全76名）', shortLabel: 'オールスター' },
  { id: 'group_muse', label: "μ's", shortLabel: "μ's" },
  { id: 'group_aqours', label: 'Aqours', shortLabel: 'Aqours' },
  { id: 'group_nijigasaki', label: '虹ヶ咲学園スクールアイドル同好会', shortLabel: '虹ヶ咲' },
  { id: 'group_liella', label: 'Liella!', shortLabel: 'Liella!' },
  { id: 'group_hasunosora', label: '蓮ノ空女学院スクールアイドルクラブ', shortLabel: '蓮ノ空' },
  { id: 'group_musical', label: 'スクールアイドルミュージカル', shortLabel: 'ミュージカル' },
  { id: 'group_ikizulive', label: 'イキヅライブ！', shortLabel: 'イキヅライブ' },
]

/** 選択モードに対応するメンバープール */
export function resolveMemberPool(mode: ChallengeMode): MemberDefinition[] {
  if (mode === 'allstar') {
    return [...members]
  }
  return members.filter((member) => member.group === mode)
}

/** @deprecated resolveMemberPool を使う */
export function resolveCardPool(mode: ChallengeMode): MemberDefinition[] {
  return resolveMemberPool(mode)
}

export function challengeLabel(mode: ChallengeMode): string {
  return CHALLENGE_OPTIONS.find((option) => option.id === mode)?.shortLabel ?? mode
}
