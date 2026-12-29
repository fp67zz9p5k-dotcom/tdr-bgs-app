import type { Facility } from './types'

export const ARENA_THEME_PORTS = [
  'メディテレーニアンハーバー',
  'アメリカンウォーターフロント',
  'ポートディスカバリー',
  'ロストリバーデルタ',
  'アラビアンコースト',
  'マーメイドラグーン',
  'ミステリアスアイランド',
  'ファンタジースプリングス',
] as const

export type ArenaThemePort = typeof ARENA_THEME_PORTS[number]
export type ArenaRarity = 'COMMON' | 'RARE' | 'SUPER_RARE' | 'LEGENDARY'
export type ArenaDifficulty = 'EASY' | 'NORMAL' | 'HARD'

export type ArenaCardRef = { facilityId: string; rarity: ArenaRarity }
export type ArenaOwnedCard = ArenaCardRef

export type ArenaProgress = {
  initialized: boolean
  points: number
  packCount: number
  ownedCards: ArenaOwnedCard[]
  deck: ArenaCardRef[]
  initialDeck: ArenaCardRef[]
  unlockedDifficulties: ArenaDifficulty[]
  rewardedMatchIds: string[]
}

export type ArenaPlacement = ArenaCardRef & {
  side: 'player' | 'cpu'
  area: ArenaThemePort
}

export type ArenaAreaScore = {
  area: ArenaThemePort
  playerPower: number
  cpuPower: number
  winner: 'player' | 'cpu' | 'draw'
}

export type ArenaMatchResult = {
  areaScores: ArenaAreaScore[]
  playerAreasWon: number
  cpuAreasWon: number
  winner: 'player' | 'cpu' | 'draw'
}

export const ARENA_RULES = {
  cardPower: 3,
  affiliationBonus: 1,
  relatedPairBonus: 1,
  deckSize: 12,
  initialHandSize: 4,
  packSize: 3,
  packPrice: 30,
  startingPackCount: 3,
  startingCardCount: 12,
} as const

export const ARENA_RARITY_WEIGHTS: Readonly<Record<ArenaRarity, number>> = {
  COMMON: 60,
  RARE: 27,
  SUPER_RARE: 10,
  LEGENDARY: 3,
}

export const ARENA_DUPLICATE_POINTS: Readonly<Record<ArenaRarity, number>> = {
  COMMON: 1,
  RARE: 2,
  SUPER_RARE: 5,
  LEGENDARY: 10,
}

export const ARENA_MATCH_REWARDS = {
  EASY: { win: 10, draw: 7, loss: 5 },
  NORMAL: { win: 15, draw: 10, loss: 5 },
  HARD: { win: 20, draw: 15, loss: 5 },
} as const

export type ArenaFacilityLookup = (facilityId: string) => Facility | undefined
