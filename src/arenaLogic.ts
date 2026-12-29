import type { Facility } from './types'
import { getBidirectionalRelatedFacilityIds } from './relationships'
import {
  ARENA_DUPLICATE_POINTS,
  ARENA_RARITY_WEIGHTS,
  ARENA_RULES,
  ARENA_THEME_PORTS,
  type ArenaAreaScore,
  type ArenaCardRef,
  type ArenaMatchResult,
  type ArenaOwnedCard,
  type ArenaPlacement,
  type ArenaProgress,
  type ArenaRarity,
  type ArenaThemePort,
} from './arenaTypes'

export { ARENA_THEME_PORTS }
export type RandomSource = () => number

const randomIndex = (length: number, rng: RandomSource): number => Math.floor(rng() * length)

export const getThemePortForFacility = (facility: Facility): ArenaThemePort | null => {
  if (facility.park !== '東京ディズニーシー') return null
  return ARENA_THEME_PORTS.includes(facility.area as ArenaThemePort)
    ? facility.area as ArenaThemePort
    : null
}

export const shuffle = <T>(items: readonly T[], rng: RandomSource = Math.random): T[] => {
  const result = [...items]
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1, rng)
    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }
  return result
}

export const drawRarity = (rng: RandomSource = Math.random): ArenaRarity => {
  const roll = rng() * 100
  let threshold = 0
  for (const rarity of Object.keys(ARENA_RARITY_WEIGHTS) as ArenaRarity[]) {
    threshold += ARENA_RARITY_WEIGHTS[rarity]
    if (roll < threshold) return rarity
  }
  return 'LEGENDARY'
}

const uniqueFacilities = (facilities: readonly Facility[]): Facility[] => {
  const seen = new Set<string>()
  return facilities.filter((facility) => {
    if (seen.has(facility.id)) return false
    seen.add(facility.id)
    return true
  })
}

export const selectInitialFacilities = (
  facilities: readonly Facility[],
  count = ARENA_RULES.startingCardCount,
  rng: RandomSource = Math.random,
): Facility[] => {
  const candidates = uniqueFacilities(facilities)
  const buckets = new Map<ArenaThemePort, Facility[]>()
  ARENA_THEME_PORTS.forEach((port) => buckets.set(port, shuffle(
    candidates.filter((facility) => getThemePortForFacility(facility) === port), rng,
  )))
  const selected: Facility[] = []
  while (selected.length < count) {
    let added = false
    for (const port of ARENA_THEME_PORTS) {
      const next = buckets.get(port)?.shift()
      if (next) {
        selected.push(next)
        added = true
        if (selected.length === count) break
      }
    }
    if (!added) break
  }
  if (selected.length < count) {
    const selectedIds = new Set(selected.map((facility) => facility.id))
    for (const facility of shuffle(candidates, rng)) {
      if (!selectedIds.has(facility.id)) selected.push(facility)
      if (selected.length === count) break
    }
  }
  return selected
}

export const createInitialArenaProgress = (
  facilities: readonly Facility[],
  rng: RandomSource = Math.random,
): ArenaProgress => {
  const initialDeck = selectInitialFacilities(facilities, ARENA_RULES.startingCardCount, rng)
    .map(({ id: facilityId }) => ({ facilityId, rarity: 'COMMON' as const }))
  return {
    initialized: true,
    points: 0,
    packCount: ARENA_RULES.startingPackCount,
    ownedCards: [...initialDeck],
    deck: [...initialDeck],
    initialDeck: [...initialDeck],
    unlockedDifficulties: ['EASY'],
    rewardedMatchIds: [],
  }
}

export const drawPack = (
  facilities: readonly Facility[],
  rng: RandomSource = Math.random,
): ArenaCardRef[] => {
  const candidates = uniqueFacilities(facilities)
  if (candidates.length === 0) return []
  return Array.from({ length: ARENA_RULES.packSize }, () => {
    const facility = candidates[randomIndex(candidates.length, rng)]
    return { facilityId: facility.id, rarity: drawRarity(rng) }
  })
}

const cardKey = ({ facilityId, rarity }: ArenaCardRef): string => `${facilityId}:${rarity}`

export const resolvePackResults = (
  results: readonly ArenaCardRef[],
  ownedCards: readonly ArenaOwnedCard[],
) => {
  const nextOwned = [...ownedCards]
  const ownedKeys = new Set(ownedCards.map(cardKey))
  let pointsEarned = 0
  const acquired: ArenaCardRef[] = []
  const resolved: Array<ArenaCardRef & { acquired: boolean; duplicatePoints: number }> = []
  for (const card of results) {
    if (ownedKeys.has(cardKey(card))) {
      const duplicatePoints = ARENA_DUPLICATE_POINTS[card.rarity]
      pointsEarned += duplicatePoints
      resolved.push({ ...card, acquired: false, duplicatePoints })
    }
    else {
      nextOwned.push(card)
      ownedKeys.add(cardKey(card))
      acquired.push(card)
      resolved.push({ ...card, acquired: true, duplicatePoints: 0 })
    }
  }
  return { ownedCards: nextOwned, acquired, pointsEarned, resolved }
}

export const validateDeck = (
  deck: readonly ArenaCardRef[],
  ownedCards: readonly ArenaOwnedCard[],
  facilities: readonly Facility[],
): string[] => {
  const ownedKeys = new Set(ownedCards.map(cardKey))
  const facilityIds = new Set(facilities.map((facility) => facility.id))
  const errors: string[] = []
  if (deck.length !== ARENA_RULES.deckSize) errors.push('deck-size')
  if (deck.some((card) => !ownedKeys.has(cardKey(card)))) errors.push('unowned-card')
  if (deck.some((card) => !facilityIds.has(card.facilityId))) errors.push('missing-facility')
  if (new Set(deck.map((card) => card.facilityId)).size !== deck.length) errors.push('duplicate-facility')
  return errors
}

const sameCardSet = (left: readonly ArenaCardRef[], right: readonly ArenaCardRef[]) => {
  if (left.length !== right.length) return false
  const rightKeys = right.map(cardKey).sort()
  return left.map(cardKey).sort().every((key, index) => key === rightKeys[index])
}

export const getArenaBattleDeck = (progress: Pick<ArenaProgress, 'deck' | 'initialDeck'> & Partial<Pick<ArenaProgress, 'ownedCards'>>, facilities: readonly Facility[]): ArenaCardRef[] | null => {
  return getArenaBattleDeckDecision(progress, facilities).deck
}

export const getArenaBattleDeckDecision = (
  progress: Pick<ArenaProgress, 'deck' | 'initialDeck'> & Partial<Pick<ArenaProgress, 'ownedCards'>>,
  facilities: readonly Facility[],
): { deck: ArenaCardRef[] | null; source: 'saved' | 'initial' | 'invalid-saved'; errors: string[] } => {
  const hasSavedDeck = progress.deck.length > 0 && !sameCardSet(progress.deck, progress.initialDeck)
  if (hasSavedDeck) {
    const errors = validateDeck(progress.deck, progress.ownedCards ?? progress.deck, facilities)
    return errors.length === 0 ? { deck: [...progress.deck], source: 'saved', errors: [] } : { deck: null, source: 'invalid-saved', errors }
  }
  const initial = repairInitialDeck(progress.initialDeck, facilities)
  return initial ? { deck: initial, source: 'initial', errors: [] } : { deck: null, source: 'initial', errors: ['initial-deck-unavailable'] }
}

export const repairInitialDeck = (
  initialDeck: readonly ArenaCardRef[],
  facilities: readonly Facility[],
): ArenaCardRef[] | null => {
  const existing = uniqueFacilities(facilities)
  const availableIds = new Set(existing.map((facility) => facility.id))
  const repaired = initialDeck.filter((card) => availableIds.has(card.facilityId))
  const usedIds = new Set(repaired.map((card) => card.facilityId))
  const missingCount = Math.max(0, ARENA_RULES.deckSize - repaired.length)
  const candidates = existing.filter((facility) => !usedIds.has(facility.id)).slice(0, missingCount)
  const result = [...repaired, ...candidates.map((facility) => ({ facilityId: facility.id, rarity: 'COMMON' as const }))]
  return result.length === ARENA_RULES.deckSize && validateDeck(result, result, existing).length === 0 ? result : null
}

export const calculateAreaPower = (
  placements: readonly ArenaPlacement[],
  area: ArenaThemePort,
  facilities: readonly Facility[],
): number => {
  const facilityMap = new Map(facilities.map((facility) => [facility.id, facility]))
  const placed = placements.filter((placement) => placement.area === area)
  let power = 0
  placed.forEach((placement) => {
    const facility = facilityMap.get(placement.facilityId)
    power += ARENA_RULES.cardPower
    if (facility && getThemePortForFacility(facility) === area) power += ARENA_RULES.affiliationBonus
  })
  for (let left = 0; left < placed.length; left += 1) {
    for (let right = left + 1; right < placed.length; right += 1) {
      const relatedIds = getBidirectionalRelatedFacilityIds([...facilities], placed[left].facilityId)
      if (relatedIds.includes(placed[right].facilityId)) power += ARENA_RULES.relatedPairBonus
    }
  }
  return power
}

export const resolveMatch = (
  placements: readonly ArenaPlacement[],
  areas: readonly ArenaThemePort[],
  facilities: readonly Facility[],
): ArenaMatchResult => {
  const areaScores: ArenaAreaScore[] = areas.map((area) => {
    const playerPower = calculateAreaPower(placements.filter(({ side }) => side === 'player'), area, facilities)
    const cpuPower = calculateAreaPower(placements.filter(({ side }) => side === 'cpu'), area, facilities)
    return { area, playerPower, cpuPower, winner: playerPower === cpuPower ? 'draw' : playerPower > cpuPower ? 'player' : 'cpu' }
  })
  const playerAreasWon = areaScores.filter(({ winner }) => winner === 'player').length
  const cpuAreasWon = areaScores.filter(({ winner }) => winner === 'cpu').length
  const playerTiebreak = areaScores.filter(({ winner }) => winner === 'player').reduce((sum, score) => sum + score.playerPower, 0)
  const cpuTiebreak = areaScores.filter(({ winner }) => winner === 'cpu').reduce((sum, score) => sum + score.cpuPower, 0)
  const winner = playerAreasWon !== cpuAreasWon ? (playerAreasWon > cpuAreasWon ? 'player' : 'cpu') : playerTiebreak === cpuTiebreak ? 'draw' : playerTiebreak > cpuTiebreak ? 'player' : 'cpu'
  return { areaScores, playerAreasWon, cpuAreasWon, winner }
}
