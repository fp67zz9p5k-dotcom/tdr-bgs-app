import { useEffect, useMemo, useState } from 'react'
import { getArenaProgress, getFacilities, initializeArenaProgress, openArenaPack, purchaseArenaPack, saveArenaProgress, settleArenaMatchReward } from './db'
import { calculateAreaPower, getArenaBattleDeckDecision, getThemePortForFacility, validateDeck } from './arenaLogic'
import { ARENA_RARITY_WEIGHTS, ARENA_THEME_PORTS, type ArenaCardRef, type ArenaProgress, type ArenaRarity } from './arenaTypes'
import type { Facility } from './types'
import { createMatch, finishMatch, getCpuMove, placeCard, type ArenaMatchState } from './arenaMatch'

type Props = { onBack: () => void; onOpenFacility: (facility: Facility) => void }
const rarities: ArenaRarity[] = ['COMMON', 'RARE', 'SUPER_RARE', 'LEGENDARY']
const rarityLabels: Record<ArenaRarity, string> = { COMMON: 'COMMON', RARE: 'RARE', SUPER_RARE: 'SUPER RARE', LEGENDARY: 'LEGENDARY' }

const keyOf = (card: ArenaCardRef) => `${card.facilityId}:${card.rarity}`
const themeClass = (facility?: Facility) => {
  const port = facility ? getThemePortForFacility(facility) : null
  return port ? ` theme-${ARENA_THEME_PORTS.indexOf(port) + 1}` : ' theme-neutral'
}

export function ArenaPage({ onBack, onOpenFacility }: Props) {
  const [facilities, setFacilities] = useState<Facility[]>([])
  const [progress, setProgress] = useState<ArenaProgress | null>(null)
  const [tab, setTab] = useState<'cards' | 'collection' | 'packs' | 'deck' | 'battle'>('cards')
  const [park, setPark] = useState('all')
  const [rarity, setRarity] = useState<ArenaRarity | 'all'>('all')
  const [sort, setSort] = useState<'name' | 'rarity'>('name')
  const [selected, setSelected] = useState<ArenaCardRef | null>(null)
  const [error, setError] = useState('')
  const [packResults, setPackResults] = useState<Array<ArenaCardRef & { duplicatePoints: number; acquired: boolean }>>([])
  const [busy, setBusy] = useState(false)
  const [revealIndex, setRevealIndex] = useState(3)
  const [editingDeck, setEditingDeck] = useState<ArenaCardRef[]>([])
  const [match, setMatch] = useState<ArenaMatchState | null>(null)
  const [difficulty, setDifficulty] = useState<'EASY' | 'NORMAL' | 'HARD'>('NORMAL')
  const [selectedCard, setSelectedCard] = useState<ArenaCardRef | null>(null)
  const [reward, setReward] = useState<{ points: number; balance: number; unlocked: string | null } | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const [loadedFacilities, loadedProgress] = await Promise.all([getFacilities(), initializeArenaProgress()])
        setFacilities(loadedFacilities)
        setProgress(loadedProgress ?? await getArenaProgress())
        setEditingDeck((loadedProgress ?? await getArenaProgress())?.deck ?? [])
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'ARENAデータを読み込めませんでした。') }
    })()
  }, [])

  const facilityMap = useMemo(() => new Map(facilities.map((facility) => [facility.id, facility])), [facilities])
  const ownedCards = progress?.ownedCards ?? []
  const deckErrors = progress ? validateDeck(editingDeck, ownedCards, facilities) : ['not-loaded']
  const toggleDeckCard = (card: ArenaCardRef) => {
    if (editingDeck.some((item) => keyOf(item) === keyOf(card))) setEditingDeck((current) => current.filter((item) => keyOf(item) !== keyOf(card)))
    else if (editingDeck.length < 12 && !editingDeck.some((item) => item.facilityId === card.facilityId) && facilityMap.has(card.facilityId)) setEditingDeck((current) => [...current, card])
  }
  const visibleCards = useMemo(() => ownedCards
    .filter((card) => rarity === 'all' || card.rarity === rarity)
    .filter((card) => park === 'all' || (facilityMap.get(card.facilityId) && getThemePortForFacility(facilityMap.get(card.facilityId)!) === park))
    .sort((left, right) => {
      if (sort === 'rarity') return rarities.indexOf(left.rarity) - rarities.indexOf(right.rarity)
      return (facilityMap.get(left.facilityId)?.name ?? '削除済み施設').localeCompare(facilityMap.get(right.facilityId)?.name ?? '削除済み施設', 'ja')
    }), [ownedCards, rarity, park, sort, facilityMap])

  const renderCard = (card: ArenaCardRef, owned = true) => {
    const facility = facilityMap.get(card.facilityId)
    return <button type="button" className={`arena-card arena-card-${card.rarity.toLowerCase()}${themeClass(facility)}${owned ? '' : ' is-locked'}`} key={keyOf(card)} onClick={() => owned && setSelected(card)}>
      <span className="arena-card-image">{facility?.photos[0] ? <img src={facility.photos[0].dataUrl} alt="" /> : <span className="arena-card-placeholder">◇</span>}</span>
      <strong className="arena-card-name">{owned ? (facility?.name ?? '削除済み施設') : '未所有カード'}</strong>
      <span className="arena-card-meta"><small>{facility ? (getThemePortForFacility(facility) ?? (facility.area || facility.park)) : '参照先なし'}</small><small>{rarityLabels[card.rarity]}</small></span>
      <span className="arena-card-power">3</span>
    </button>
  }

  return <main className="app-shell arena-page">
    <header className="arena-header"><button type="button" onClick={() => { if (tab !== 'cards') setTab('cards'); else onBack() }}>← 戻る</button><div><span className="eyebrow">BGS ARENA</span><h1>{tab === 'battle' ? '対戦フィールド' : tab === 'deck' ? 'デッキ編集' : tab === 'packs' ? 'パック' : tab === 'collection' ? '収集図鑑' : 'カードアーカイブ'}</h1></div></header>
    {error && <p role="alert" className="settings-message">{error}</p>}
    <nav className="arena-tabs" aria-label="ARENAメニュー"><button className={tab === 'cards' ? 'active' : ''} onClick={() => setTab('cards')}>カード</button><button className={tab === 'collection' ? 'active' : ''} onClick={() => setTab('collection')}>収集図鑑</button><button className={tab === 'packs' ? 'active' : ''} onClick={() => setTab('packs')}>パック</button><button className={tab === 'deck' ? 'active' : ''} onClick={() => { setEditingDeck(progress?.deck ?? []); setTab('deck') }}>デッキ編集</button><button className={tab === 'battle' ? 'active' : ''} onClick={() => setTab('battle')}>対戦</button></nav>
    {tab === 'battle' && <section className="arena-battle"><h2>BGS ARENA 対戦</h2>{!match && <><select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}><option value="EASY">EASY</option><option value="NORMAL" disabled={!progress?.unlockedDifficulties.includes('NORMAL')}>NORMAL</option><option value="HARD" disabled={!progress?.unlockedDifficulties.includes('HARD')}>HARD</option></select><button type="button" onClick={() => { const decision = progress ? getArenaBattleDeckDecision(progress, facilities) : null; if (!decision?.deck) { setError(decision?.source === 'invalid-saved' ? '保存済みデッキが無効です。デッキ編集で修正してください。' : '初期デッキを12枚に補完できません。'); return } const created = createMatch(decision.deck, facilities, difficulty); if (created) setMatch(created); else setError('CPU対戦に必要な施設数が不足しています。') }}>対戦開始</button></>}{match && !match.finished && <><p>{match.turn === 'player' ? 'あなたのターン' : 'CPUのターン'}　先攻：{match.first === 'player' ? 'あなた' : 'CPU'}</p><div className="arena-battle-areas">{match.areas.map((area) => <div className="arena-battle-area" key={area}><h3>{area}</h3><p>あなた {calculateAreaPower(match.placements.filter((item) => item.side === 'player'), area, facilities)} / CPU {calculateAreaPower(match.placements.filter((item) => item.side === 'cpu'), area, facilities)}</p><button type="button" disabled={!selectedCard || match.turn !== 'player'} onClick={() => { if (selectedCard) { const afterPlayer = placeCard(match, 'player', selectedCard, area); setSelectedCard(null); const move = getCpuMove(afterPlayer, facilities, difficulty); const afterCpu = move ? placeCard(afterPlayer, 'cpu', move.card, move.area) : afterPlayer; if (afterCpu.finished) { const ended = finishMatch(afterCpu, facilities); setMatch(ended); const outcome = ended.result?.winner === 'player' ? 'win' : ended.result?.winner === 'cpu' ? 'loss' : 'draw'; void settleArenaMatchReward(match.matchId, difficulty, outcome).then((value) => { setReward({ points: value.points, balance: value.progress.points, unlocked: value.unlockedDifficulty }); setProgress(value.progress) }).catch((cause) => setError(cause instanceof Error ? cause.message : '報酬を保存できませんでした。')) } else setMatch(afterCpu) } }}>ここへ配置</button></div>)}</div><div className="arena-hand">{match.playerHand.map((card) => <button type="button" className={selectedCard && keyOf(selectedCard) === keyOf(card) ? 'is-selected' : ''} key={keyOf(card)} onClick={() => setSelectedCard(card)}>{facilityMap.get(card.facilityId)?.name ?? '削除済み施設'} / {rarityLabels[card.rarity]}</button>)}</div></>}{match?.finished && <><p className="arena-battle-result">{(match.result?.winner ?? finishMatch(match, facilities).result!.winner) === 'player' ? '勝利' : (match.result?.winner ?? finishMatch(match, facilities).result!.winner) === 'cpu' ? '敗北' : '引き分け'}</p>{reward && <p>獲得ポイント：{reward.points}pt / 残高：{reward.balance}pt{reward.unlocked ? ` / ${reward.unlocked}を解放` : ''}</p>}<button type="button" onClick={() => { setMatch(null); setReward(null) }}>ARENAに戻る</button></>}</section>}
    {tab === 'deck' && <section className="arena-deck-editor"><h2>デッキ構成 <em>{editingDeck.length} / 12</em></h2><div className="arena-deck-grid">{editingDeck.map((card) => <button type="button" className={`arena-card${themeClass(facilityMap.get(card.facilityId))}`} key={keyOf(card)} onClick={() => toggleDeckCard(card)}><strong>{facilityMap.get(card.facilityId)?.name ?? '削除済み施設'}</strong><small>{rarityLabels[card.rarity]}</small></button>)}</div><h2>所有カード</h2><div className="arena-card-grid">{ownedCards.map((card) => { const selectedCard = editingDeck.some((item) => item.facilityId === card.facilityId); const unavailable = !facilityMap.has(card.facilityId) || (!selectedCard && (editingDeck.length >= 12 || editingDeck.some((item) => item.facilityId === card.facilityId))); return <button type="button" key={keyOf(card)} className={`arena-card${themeClass(facilityMap.get(card.facilityId))}${selectedCard ? ' is-selected' : ''}`} disabled={unavailable} onClick={() => toggleDeckCard(card)}><strong className="arena-card-name">{facilityMap.get(card.facilityId)?.name ?? '削除済み施設'}</strong><small>{rarityLabels[card.rarity]} / {getThemePortForFacility(facilityMap.get(card.facilityId)!) ?? '参照先なし'}</small><small>{selectedCard ? '選択済み' : unavailable ? '追加不可' : '追加'}</small></button>})}</div><div className="arena-deck-actions"><button type="button" onClick={() => { setEditingDeck(progress?.deck ?? []); setTab('cards') }}>編集をキャンセル</button><button type="button" onClick={() => setEditingDeck(progress?.initialDeck ?? [])}>初期デッキに戻す</button><button type="button" disabled={deckErrors.length > 0 || !progress} onClick={() => { if (!progress || deckErrors.length > 0) return; void saveArenaProgress({ ...progress, deck: editingDeck }).then(() => { setProgress({ ...progress, deck: editingDeck }); setTab('cards') }).catch((cause) => setError(cause instanceof Error ? cause.message : 'デッキを保存できませんでした。')) }}>保存</button></div></section>}
    {tab === 'packs' && <section className="arena-pack-panel"><p>ポイント：<strong>{progress?.points ?? 0}</strong>pt　所持パック：<strong>{progress?.packCount ?? 0}</strong>個</p><div className="arena-pack-art">NORMAL PACK</div><div className="arena-pack-actions"><button type="button" disabled={busy || (progress?.points ?? 0) < 30} onClick={() => { setBusy(true); void purchaseArenaPack().then(setProgress).catch((cause) => setError(cause instanceof Error ? cause.message : '購入できませんでした。')).finally(() => setBusy(false)) }}>購入（30pt）</button><button type="button" disabled={busy || (progress?.packCount ?? 0) < 1} onClick={() => { setBusy(true); void openArenaPack().then(({ progress: next, results }) => { setProgress(next); setPackResults(results.resolved); setRevealIndex(0) }).catch((cause) => setError(cause instanceof Error ? cause.message : '開封できませんでした。')).finally(() => setBusy(false)) }}>開封する</button></div>{packResults.length > 0 && <div className={`arena-pack-results${revealIndex < 3 ? ' is-revealing' : ''}`}><h2>{revealIndex < 3 ? `カード ${revealIndex + 1} / 3` : '開封結果'}</h2>{(revealIndex < 3 ? packResults.slice(revealIndex, revealIndex + 1) : packResults).map((card, index) => <button type="button" key={`${keyOf(card)}-${index}`} className={`arena-pack-result arena-card-${card.rarity.toLowerCase()}${card.rarity === 'LEGENDARY' ? ' is-legendary-reveal' : ''}`} onClick={() => { const facility = facilityMap.get(card.facilityId); if (facility) onOpenFacility(facility) }}>{revealIndex < 3 ? <><strong>{card.rarity === 'LEGENDARY' ? 'LEGENDARY' : '公開済み'}</strong><span>{card.acquired ? `${facilityMap.get(card.facilityId)?.name ?? '削除済み施設'} / ${rarityLabels[card.rarity]} / NEW` : `重複変換 +${card.duplicatePoints}pt`}</span></> : card.acquired ? <><strong>{facilityMap.get(card.facilityId)?.name ?? '削除済み施設'}</strong><span>{rarityLabels[card.rarity]} / NEW</span></> : <span>重複変換 +{card.duplicatePoints}pt</span>}</button>)}{revealIndex < 3 ? <div><button type="button" onClick={() => setRevealIndex((value) => value >= 2 ? 3 : value + 1)}>次のカードを公開</button><button type="button" onClick={() => setRevealIndex(3)}>スキップ</button></div> : <><p>重複変換合計：{packResults.reduce((sum, card) => sum + card.duplicatePoints, 0)}pt</p><button type="button" onClick={() => setTab('cards')}>カードを見る</button><button type="button" disabled={(progress?.packCount ?? 0) < 1} onClick={() => { setRevealIndex(3); setPackResults([]) }}>もう一度開封</button><button type="button" onClick={() => setPackResults([])}>パック画面へ戻る</button></>}</div>}</section>}
    {tab === 'cards' ? <>
      <div className="arena-filters"><select value={park} onChange={(event) => setPark(event.target.value)}><option value="all">テーマポート：すべて</option>{ARENA_THEME_PORTS.map((item) => <option key={item} value={item}>{item}</option>)}</select><select value={rarity} onChange={(event) => setRarity(event.target.value as ArenaRarity | 'all')}><option value="all">レアリティ：すべて</option>{rarities.map((item) => <option key={item} value={item}>{rarityLabels[item]}</option>)}</select><select value={sort} onChange={(event) => setSort(event.target.value as 'name' | 'rarity')}><option value="name">施設名順</option><option value="rarity">レアリティ順</option></select></div>
      <section className="arena-card-grid" aria-label="所有カード">{visibleCards.map((card) => renderCard(card))}</section>
    </> : <section className="arena-collection"><p>収集率：{ownedCards.length} / {facilities.length * rarities.length}</p>{facilities.flatMap((facility) => rarities.map((item) => ({ facility, rarity: item }))).map(({ facility, rarity: item }) => renderCard({ facilityId: facility.id, rarity: item }, ownedCards.some((card) => card.facilityId === facility.id && card.rarity === item)))}</section>}
    {selected && facilityMap.get(selected.facilityId) && <section className="arena-card-detail"><button type="button" onClick={() => setSelected(null)}>×</button><h2>{facilityMap.get(selected.facilityId)!.name}</h2><p>{rarityLabels[selected.rarity]} / {getThemePortForFacility(facilityMap.get(selected.facilityId)!) ?? facilityMap.get(selected.facilityId)!.area}</p><h3>BGS</h3>{facilityMap.get(selected.facilityId)!.bgs.map((entry) => <p key={entry.id}>{entry.text}</p>)}<h3>トリビア</h3>{facilityMap.get(selected.facilityId)!.trivia.map((entry) => <p key={entry.id}>{entry.text}</p>)}<button type="button" onClick={() => onOpenFacility(facilityMap.get(selected.facilityId)!)}>施設詳細を開く</button></section>}
  </main>
}




