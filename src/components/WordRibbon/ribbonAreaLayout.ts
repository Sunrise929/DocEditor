import type { ControlLabelPlacement } from '../WordControls/controlLabelPlacement'
import { getRibbonAbility, type RibbonAbilityId } from '../WordControls/ribbonAbilities'

export type RibbonAreaRows = 1 | 2 | 3

export type RibbonAreaLayout = {
  rows: RibbonAreaRows
  labelPlacement: ControlLabelPlacement
  rowSizes?: number[]
}

export const defaultRibbonAreaLayout: RibbonAreaLayout = { rows: 1, labelPlacement: 'bottom' }

export const visibleRibbonAreaLabel = (rows: RibbonAreaRows) => rows === 1 ? 'bottom' : 'right'

export const isRibbonAreaLayout = (value: unknown): value is RibbonAreaLayout =>
  typeof value === 'object' && value !== null
  && 'rows' in value && (value.rows === 1 || value.rows === 2 || value.rows === 3)
  && 'labelPlacement' in value
  && (value.labelPlacement === 'tooltip' || value.labelPlacement === visibleRibbonAreaLabel(value.rows))
  && (!('rowSizes' in value) || (
    value.rows > 1 && Array.isArray(value.rowSizes) && value.rowSizes.length === value.rows
    && value.rowSizes.every(size => Number.isInteger(size) && size >= 0)
  ))

const areaHeight = 70
const rowGap = 5

export const ribbonAreaLayoutStyle = {
  '--word-ribbon-area-height': `${areaHeight}px`,
  '--word-ribbon-area-row-gap': `${rowGap}px`,
}

export const ribbonAreaButtonHeight = (rows: RibbonAreaRows) =>
  (areaHeight - (rows - 1) * rowGap) / rows

export const arrangeRibbonAreaRows = <T>(controls: readonly T[], rows: RibbonAreaRows) => {
  const baseSize = Math.floor(controls.length / rows)
  const extra = controls.length % rows
  return Array.from({ length: rows }, (_, row) => {
    const start = row * baseSize + Math.min(row, extra)
    const size = baseSize + Number(row < extra)
    return controls.slice(start, start + size)
  })
}

export const ribbonAbilityColumnSpan = (id: RibbonAbilityId, layout: RibbonAreaLayout) =>
  layout.rows > 1 && layout.labelPlacement === 'tooltip' ? getRibbonAbility(id)?.tooltipColumns?.span ?? 1 : 1

const balanceRibbonRowSizes = (weights: readonly number[], rowCount: RibbonAreaRows) => {
  const prefix = [0]
  for (const weight of weights) prefix.push(prefix[prefix.length - 1]! + weight)

  const total = prefix[weights.length]!
  let bestScore = Infinity
  let bestSizes: number[] = []
  const squaredDeviation = (start: number, end: number) =>
    ((prefix[end]! - prefix[start]!) * rowCount - total) ** 2

  // Keep the ability order and give earlier rows the extra items when scores tie.
  const visit = (start: number, remaining: number, score: number, sizes: readonly number[]) => {
    if (remaining === 1) {
      const finalScore = score + squaredDeviation(start, weights.length)
      if (finalScore < bestScore) {
        bestScore = finalScore
        bestSizes = [...sizes, weights.length - start]
      }
      return
    }
    for (let end = weights.length - remaining + 1; end > start; end -= 1) {
      visit(end, remaining - 1, score + squaredDeviation(start, end), [...sizes, end - start])
    }
  }

  visit(0, rowCount, 0, [])
  return bestSizes
}

export const arrangeRibbonAbilityRows = (ids: readonly RibbonAbilityId[], layout: RibbonAreaLayout) => {
  let sizes = layout.rowSizes
  if (!sizes && layout.rows > 1 && ids.length > layout.rows) {
    const weights = ids.map(id => ribbonAbilityColumnSpan(id, layout))
    if (weights.some(weight => weight > 1)) sizes = balanceRibbonRowSizes(weights, layout.rows)
  }
  if (!sizes) return arrangeRibbonAreaRows(ids, layout.rows)

  let start = 0
  return sizes.map(size => {
    const end = start + size
    const row = ids.slice(start, end)
    start = end
    return row
  })
}
