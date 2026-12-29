import type { Facility } from './types'
import { calculateAreaPower, drawRarity, getThemePortForFacility, shuffle } from './arenaLogic'
import { ARENA_RULES, ARENA_THEME_PORTS, type ArenaCardRef, type ArenaDifficulty, type ArenaMatchResult, type ArenaPlacement, type ArenaThemePort } from './arenaTypes'

export type ArenaMatchState = {
  matchId: string
  areas: ArenaThemePort[]
  first: 'player' | 'cpu'
  turn: 'player' | 'cpu'
  playerHand: ArenaCardRef[]
  cpuHand: ArenaCardRef[]
  playerDeck: ArenaCardRef[]
  cpuDeck: ArenaCardRef[]
  placements: ArenaPlacement[]
  finished: boolean
  result: ArenaMatchResult | null
}
export type CpuDeckStrategy = 'port-focus' | 'two-port' | 'distributed' | 'related' | 'balanced'

export const selectMatchAreas = (random = Math.random): ArenaThemePort[] => shuffle(ARENA_THEME_PORTS, random).slice(0, 3)

export const chooseCpuDeckStrategy = (random = Math.random): CpuDeckStrategy => ['port-focus', 'two-port', 'distributed', 'related', 'balanced'][Math.floor(random() * 5)] as CpuDeckStrategy

export const generateCpuDeck = (facilities: readonly Facility[], random = Math.random, strategy: CpuDeckStrategy = chooseCpuDeckStrategy(random)): ArenaCardRef[] => {
  const shuffled = shuffle([...facilities], random)
  const focus = ARENA_THEME_PORTS[Math.floor(random() * ARENA_THEME_PORTS.length)]
  const second = ARENA_THEME_PORTS[Math.floor(random() * ARENA_THEME_PORTS.length)]
  const score = (facility: Facility) => {
    const port = getThemePortForFacility(facility)
    if (strategy === 'port-focus') return port === focus ? 100 : 0
    if (strategy === 'two-port') return port === focus || port === second ? 80 : 0
    if (strategy === 'distributed') return port ? 20 : 0
    if (strategy === 'related') return facility.relatedFacilityIds.length * 10
    return (port ? 10 : 0) + facility.relatedFacilityIds.length * 5
  }
  const candidates = shuffled.sort((a, b) => score(b) - score(a)).slice(0, ARENA_RULES.deckSize)
  return candidates.length < ARENA_RULES.deckSize ? [] : candidates.map((facility) => ({ facilityId: facility.id, rarity: drawRarity(random) }))
}

export const createMatch = (playerDeck: readonly ArenaCardRef[], facilities: readonly Facility[], difficulty: ArenaDifficulty = 'NORMAL', random = Math.random): ArenaMatchState | null => {
  const cpuDeck = generateCpuDeck(facilities, random)
  if (playerDeck.length !== ARENA_RULES.deckSize || cpuDeck.length !== ARENA_RULES.deckSize) return null
  const player = shuffle(playerDeck, random)
  const cpu = shuffle(cpuDeck, random)
  const first = random() < .5 ? 'player' : 'cpu'
  return { matchId: crypto.randomUUID(), areas: selectMatchAreas(random), first, turn: first, playerHand: player.slice(0, 4), cpuHand: cpu.slice(0, 4), playerDeck: player.slice(4), cpuDeck: cpu.slice(4), placements: [], finished: false, result: null }
}

export const placeCard = (state: ArenaMatchState, side: 'player' | 'cpu', card: ArenaCardRef, area: ArenaThemePort): ArenaMatchState => {
  if (state.finished || state.turn !== side || !state.areas.includes(area)) return state
  const hand = side === 'player' ? state.playerHand : state.cpuHand
  const index = hand.findIndex((item) => item.facilityId === card.facilityId && item.rarity === card.rarity)
  if (index < 0) return state
  const nextHand = hand.filter((_, itemIndex) => itemIndex !== index)
  const deck = side === 'player' ? state.playerDeck : state.cpuDeck
  const drawn = deck[0]
  const next = [...nextHand, ...(drawn ? [drawn] : [])]
  const placements = [...state.placements, { ...card, side, area }]
  const placedCount = placements.filter((item) => item.side === side).length
  const finished = placedCount >= 6 && placements.filter((item) => item.side !== side).length >= 6
  return { ...state, turn: side === 'player' ? 'cpu' : 'player', placements, finished, result: finished ? null : state.result, ...(side === 'player' ? { playerHand: next, playerDeck: deck.slice(drawn ? 1 : 0) } : { cpuHand: next, cpuDeck: deck.slice(drawn ? 1 : 0) }) }
}

export const finishMatch = (state: ArenaMatchState, facilities: readonly Facility[]): ArenaMatchState => {
  if (!state.finished) return state
  const areaScores = state.areas.map((area) => ({ area, playerPower: calculateAreaPower(state.placements.filter((item) => item.side === 'player'), area, facilities), cpuPower: calculateAreaPower(state.placements.filter((item) => item.side === 'cpu'), area, facilities), winner: 'draw' as const }))
  const normalized = areaScores.map((score) => ({ ...score, winner: score.playerPower === score.cpuPower ? 'draw' : score.playerPower > score.cpuPower ? 'player' : 'cpu' } as const))
  const playerAreasWon = normalized.filter((score) => score.winner === 'player').length
  const cpuAreasWon = normalized.filter((score) => score.winner === 'cpu').length
  const playerTie = normalized.filter((score) => score.winner === 'player').reduce((sum, score) => sum + score.playerPower, 0)
  const cpuTie = normalized.filter((score) => score.winner === 'cpu').reduce((sum, score) => sum + score.cpuPower, 0)
  const winner = playerAreasWon !== cpuAreasWon ? (playerAreasWon > cpuAreasWon ? 'player' : 'cpu') : playerTie === cpuTie ? 'draw' : playerTie > cpuTie ? 'player' : 'cpu'
  return { ...state, result: { areaScores: normalized, playerAreasWon, cpuAreasWon, winner } }
}

export const getCpuMove = (state: ArenaMatchState, facilities: readonly Facility[], difficulty: ArenaDifficulty, random = Math.random) => {
  const candidates = state.cpuHand.flatMap((card) => state.areas.map((area) => {
    const simulated = placeCard({ ...state, turn: 'cpu' }, 'cpu', card, area)
    const own = calculateAreaPower(simulated.placements.filter((item) => item.side === 'cpu'), area, facilities)
    const opponent = calculateAreaPower(simulated.placements.filter((item) => item.side === 'player'), area, facilities)
    const spread = state.areas.reduce((sum, item) => sum + calculateAreaPower(simulated.placements.filter((entry) => entry.side === 'cpu'), item, facilities), 0)
    const lead = own - opponent
    const score = difficulty === 'EASY' ? own + random() * 5 : difficulty === 'NORMAL' ? lead * 3 + spread + random() : lead * 4 + spread * .5 + (state.cpuHand.length * 2) + (own > opponent ? 8 : 0) + random()
    return { card, area, score }
  }))
  return candidates.sort((a, b) => b.score - a.score)[0] ?? null
}
