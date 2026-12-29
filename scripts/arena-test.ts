import assert from 'node:assert/strict'
import { createInitialArenaProgress, calculateAreaPower, resolveMatch, resolvePackResults, validateDeck, getThemePortForFacility, repairInitialDeck, getArenaBattleDeck, getArenaBattleDeckDecision } from '../src/arenaLogic'
import { type Facility } from '../src/types'
import { createMatch, selectMatchAreas, generateCpuDeck, placeCard, finishMatch, chooseCpuDeckStrategy, getCpuMove } from '../src/arenaMatch'
import { __setDatabaseNameForTests, getArenaProgress, initializeArenaProgress, saveArenaProgress, saveFacilities, getFacilities, purchaseArenaPack, openArenaPack, settleArenaMatchReward } from '../src/db'

export const arenaTestDatabaseName = `tdr-archive-arena-test-${crypto.randomUUID()}`

const facility = (id: string, area: string, relatedFacilityIds: string[] = []): Facility => ({
  schemaVersion: 10, id, name: id, area, category: 'その他', park: '東京ディズニーシー', latitude: null, longitude: null,
  favorite: false, bgs: [], trivia: [], props: [], relatedFacilityIds, photos: [], notes: '', createdAt: '', updatedAt: '',
})

export const runArenaTests = async () => {
  const a = facility('a', 'メディテレーニアンハーバー', ['b'])
  const b = facility('b', 'メディテレーニアンハーバー', ['a'])
  const c = facility('c', 'アメリカンウォーターフロント')
  const facilities = [a, b, c]
  assert.equal(getThemePortForFacility(a), 'メディテレーニアンハーバー')
  assert.equal(getThemePortForFacility({ ...a, park: '東京ディズニーランド' }), null)
  const progress = createInitialArenaProgress(facilities, () => 0.1)
  assert.equal(progress.initialized, true)
  assert.equal(progress.packCount, 3)
  assert.equal(new Set(progress.initialDeck.map((card) => card.facilityId)).size, progress.initialDeck.length)
  assert.deepEqual(resolvePackResults([{ facilityId: 'a', rarity: 'COMMON' }, { facilityId: 'a', rarity: 'RARE' }, { facilityId: 'a', rarity: 'COMMON' }], []).pointsEarned, 1)
  assert.deepEqual(validateDeck(progress.deck, progress.ownedCards, facilities).includes('deck-size'), true)
  const duplicateDeck = [{ facilityId: 'a', rarity: 'COMMON' as const }, { facilityId: 'a', rarity: 'RARE' as const }, ...Array.from({ length: 10 }, (_, index) => ({ facilityId: `facility-${index}`, rarity: 'COMMON' as const }))]
  assert.equal(validateDeck(duplicateDeck, [{ facilityId: 'a', rarity: 'COMMON' }, { facilityId: 'a', rarity: 'RARE' }], facilities).includes('duplicate-facility'), true)
  const placements = [
    { facilityId: 'a', rarity: 'COMMON' as const, side: 'player' as const, area: 'メディテレーニアンハーバー' as const },
    { facilityId: 'b', rarity: 'COMMON' as const, side: 'player' as const, area: 'メディテレーニアンハーバー' as const },
  ]
  assert.equal(calculateAreaPower(placements, 'メディテレーニアンハーバー', facilities), 9)
  assert.equal(resolveMatch(placements, ['メディテレーニアンハーバー', 'アメリカンウォーターフロント'], facilities).winner, 'player')
  const twelveFacilities = Array.from({ length: 12 }, (_, index) => facility(`facility-${index}`, 'メディテレーニアンハーバー'))
  const damagedInitial = [...twelveFacilities.slice(0, 11).map(({ id }) => ({ facilityId: id, rarity: 'COMMON' as const })), { facilityId: 'deleted', rarity: 'RARE' as const }]
  const repaired = repairInitialDeck(damagedInitial, twelveFacilities)
  assert.ok(repaired)
  assert.equal(repaired.length, 12)
  assert.equal(repaired.every((card) => card.rarity === 'COMMON'), true)
  assert.equal(new Set(repaired.map((card) => card.facilityId)).size, 12)
  assert.deepEqual(repairInitialDeck(repaired, twelveFacilities), repaired)
  assert.deepEqual(getArenaBattleDeck({ deck: [], initialDeck: damagedInitial }, twelveFacilities), repaired)
  assert.equal(getArenaBattleDeckDecision({ deck: damagedInitial, initialDeck: repaired }, twelveFacilities).source, 'invalid-saved')
  assert.equal(getArenaBattleDeckDecision({ deck: damagedInitial, initialDeck: repaired }, twelveFacilities).deck, null)
  const initialDecision = getArenaBattleDeckDecision({ deck: repaired, initialDeck: repaired, ownedCards: repaired }, twelveFacilities)
  assert.equal(initialDecision.source, 'initial')
  assert.equal(initialDecision.deck?.length, 12)
  const savedDecision = getArenaBattleDeckDecision({ deck: repaired, initialDeck: damagedInitial, ownedCards: repaired }, twelveFacilities)
  assert.equal(savedDecision.source, 'saved')
  assert.ok(createMatch(savedDecision.deck!, twelveFacilities, 'EASY', () => 0.1))
  const invalidSavedDecision = getArenaBattleDeckDecision({ deck: damagedInitial, initialDeck: repaired, ownedCards: repaired }, twelveFacilities)
  assert.equal(invalidSavedDecision.source, 'invalid-saved')
  assert.equal(invalidSavedDecision.deck, null)
  assert.equal(repairInitialDeck(damagedInitial, twelveFacilities.slice(0, 11)), null)
  assert.equal(selectMatchAreas(() => 0).length, 3)
  assert.equal(new Set(selectMatchAreas(() => 0)).size, 3)
  const match = createMatch(repaired, twelveFacilities, 'EASY', () => 0.1)
  assert.ok(match)
  assert.equal(match.matchId, match.matchId)
  assert.equal(match.playerHand.length, 4)
  assert.equal(match.cpuHand.length, 4)
  assert.equal(generateCpuDeck(twelveFacilities, () => 0.1).length, 12)
  assert.equal(new Set(generateCpuDeck(twelveFacilities, () => 0.1).map((card) => card.facilityId)).size, 12)
  assert.equal(chooseCpuDeckStrategy(() => 0.01), 'port-focus')
  assert.equal(chooseCpuDeckStrategy(() => 0.99), 'balanced')
  assert.ok(getCpuMove(match, twelveFacilities, 'EASY', () => 0.2))
  assert.ok(getCpuMove(match, twelveFacilities, 'NORMAL', () => 0.2))
  assert.ok(getCpuMove(match, twelveFacilities, 'HARD', () => 0.2))
  const afterPlacement = placeCard(match, 'player', match.playerHand[0], match.areas[0])
  assert.equal(afterPlacement.placements.length, 1)

  __setDatabaseNameForTests(arenaTestDatabaseName)
  await saveFacilities(facilities)
  const initialized = await initializeArenaProgress(() => 0.1)
  const initializedAgain = await initializeArenaProgress(() => 0.9)
  assert.deepEqual(initializedAgain, initialized)
  assert.equal((await getArenaProgress())?.packCount, 3)
  const updated = { ...initialized, points: 42, packCount: 1, unlockedDifficulties: ['EASY', 'NORMAL'] as const }
  await saveArenaProgress(updated)
  assert.deepEqual(await getArenaProgress(), updated)
  const purchased = await purchaseArenaPack()
  assert.equal(purchased.points, 12)
  assert.equal(purchased.packCount, 2)
  const opened = await openArenaPack(() => 0.1)
  assert.equal(opened.results.resolved.length, 3)
  assert.equal(opened.progress.packCount, 1)
  assert.equal((await getFacilities()).length, facilities.length)
  const reward = await settleArenaMatchReward('match-1', 'NORMAL', 'win')
  assert.equal(reward.points, 15)
  assert.equal(reward.unlockedDifficulty, 'HARD')
  const duplicateReward = await settleArenaMatchReward('match-1', 'NORMAL', 'win')
  assert.equal(duplicateReward.awarded, false)
  assert.equal(duplicateReward.points, 0)
}
