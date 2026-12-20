import { canSuggest } from './advice'
import { type Finding, findingSamples, type Lesson, pairFinding, trioFinding } from './harmony'
import { samePiece } from './identity'
import { match } from './matching'
import type { Category, Piece, Wardrobe } from './types'
import { currentPieces } from './wardrobe'
import { angularDistance, type Sample, samples } from './wheel'

export function sampleId({ piece, accent }: Sample) {
  return piece.id + (accent ? ':accent' : ':main')
}

const order: Record<Category, number> = {
  top: 0,
  dress: 0,
  outerwear: 1,
  bottom: 2,
  shoes: 3,
  hat: 4,
}
export function styleColors(state: Wardrobe) {
  const current = currentPieces(state).sort((a, b) => order[a.category] - order[b.category])
  const rest = state.closet.filter(
    (piece) =>
      piece.colors?.length &&
      piece.id !== state.outfit[piece.category] &&
      canSuggest(
        state,
        current.find((p) => p.category === piece.category),
        piece,
      ),
  )
  rest.sort((a, b) => a.name.localeCompare(b.name))
  return samples([...current, ...rest])
}

export interface Pairing {
  finding: Finding
  changes: Piece[]
  before: Wardrobe['outfit']
  score: number
}

function isWorn(state: Wardrobe, { piece }: Sample) {
  return state.outfit[piece.category] === piece.id
}

// Find both corners of a triangle relative to the chosen swatch. For split
// complements the wearer can start on the base or either flanking color.
const splits = [
  [150, 210],
  [60, 210],
  [150, 300],
]
const triads = [[120, 240]]
function neighbors(
  state: Wardrobe,
  anchor: Sample,
  all: Sample[],
  target: number,
  tolerance: number,
) {
  const groups = new Map<Category, { sample: Sample; cost: number }[]>()
  for (const sample of all) {
    const { piece, shade, accent } = sample
    if (
      piece.category === anchor.piece.category ||
      (accent && anchor.accent) ||
      shade.angle === null ||
      shade.strength < 0.2
    )
      continue
    const distance = angularDistance(target, shade.angle)
    if (distance > tolerance) continue
    // Bound pair trials for large wardrobes while retaining each slot's
    // current piece, closest hues and a preference for a dominant swatch.
    const cost = distance + Number(accent) * 3 - Number(isWorn(state, sample)) * 30
    const group = groups.get(piece.category) ?? []
    const index = group.findIndex((item) => item.cost > cost)
    if (index !== -1) group.splice(index, 0, { sample, cost })
    else if (group.length < 6) group.push({ sample, cost })
    if (group.length > 6) group.pop()
    groups.set(piece.category, group)
  }
  return [...groups.values()].flatMap((group) => group.map((item) => item.sample))
}

export function guidePairings(
  state: Wardrobe,
  kind: Lesson,
  anchorId?: string,
  all = styleColors(state),
) {
  const worn = currentPieces(state)
  const anchors = anchorId
    ? all.filter((sample) => sampleId(sample) === anchorId)
    : all.filter((sample) => isWorn(state, sample))
  if (!anchors.length && !anchorId && all.length) anchors.push(all[0])
  const ideas = new Map<string, Pairing>()
  function consider(finding: Finding | null) {
    if (!finding || finding.kind !== kind) return
    const participants = findingSamples(finding).map((s) => s.piece)
    const key = participants
      .map((p) => p.id)
      .sort()
      .join('/')
    const existing = ideas.get(key)
    if (existing && existing.finding.rank >= finding.rank) return
    const changes = participants.filter((piece) => state.outfit[piece.category] !== piece.id)
    const future = worn.map(
      (piece) => changes.find((change) => change.category === piece.category) ?? piece,
    )
    const fit = match(future, state.preferences, state.profile)?.total ?? 0
    ideas.set(key, { finding, changes, before: state.outfit, score: fit + finding.rank * 3 })
  }
  for (const anchor of anchors) {
    if (kind !== 'triadic' && kind !== 'split') {
      for (const other of all)
        consider(pairFinding(anchor, other, state.preferences.palette ?? 'quiet', kind))
      continue
    }
    const angle = anchor.shade.angle
    if (angle === null || anchor.shade.strength < 0.2) continue
    const tolerance = kind === 'split' ? 22 : 24
    for (const [u, v] of kind === 'split' ? splits : triads) {
      const left = neighbors(state, anchor, all, angle + u, tolerance)
      if (!left.length) continue
      const right = neighbors(state, anchor, all, angle + v, tolerance)
      for (const a of left) for (const b of right) consider(trioFinding(anchor, a, b))
    }
  }
  return [...ideas.values()]
    .sort((a, b) => a.changes.length - b.changes.length || b.score - a.score)
    .slice(0, 8)
}

export function applyPairing(state: Wardrobe, idea: Pairing): Wardrobe {
  if (!idea.changes.length) return state
  const current = currentPieces(state)
  const outfit = { ...state.outfit }
  for (const { piece } of findingSamples(idea.finding)) {
    const slot = piece.category
    if (
      idea.before[slot] !== outfit[slot] ||
      !state.closet.some((p) => samePiece(p, piece)) ||
      !canSuggest(
        state,
        current.find((p) => p.category === slot),
        piece,
      )
    )
      return state
    outfit[slot] = piece.id
  }
  return { ...state, outfit }
}
