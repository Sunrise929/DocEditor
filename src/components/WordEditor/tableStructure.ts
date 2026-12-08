import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Selection, type EditorState } from '@tiptap/pm/state'
import { CellSelection, cellAround, TableMap } from '@tiptap/pm/tables'
import { documentLayout, pageAtPosition } from './documentSections'
import { retainCommentDraftOnMove } from './documentComments'
import { readTableColumnWidths, tableAtSelection } from './documentTable'
import { setTableColumnWidths } from './tableColumnLayout'

type TableBlock = { node: ProseMirrorNode; pos: number }
const spanAtSplit = '拆分位置有纵向合并的单元格，请先拆开该单元格或调整拆分位置。'
const headerBelowSplit = '拆分位置下方包含表头，请调整拆分位置或取消这些行的表头。'

const activeTable = ({ doc, selection }: EditorState) => {
  const table = tableAtSelection(selection)
  if (!table) return null

  const pos = table.start - 1
  if (doc.resolve(pos).parent.type.name !== 'page') return null
  const cell = selection instanceof CellSelection ? selection.$headCell : cellAround(selection.$head)
  const caret = selection instanceof CellSelection ? selection.$headCell.pos + 1 : selection.head
  return { pos, node: table.node, cell, caret }
}

const hasCellCrossing = ({ width, map }: TableMap, row: number) => {
  const boundary = row * width
  return map.slice(boundary, boundary + width).some((cell, column) => cell === map[boundary - width + column])
}

const hasHeaderBelow = (table: ProseMirrorNode, row: number) =>
  table.children.slice(row).some(node => node.attrs.isHeader === true)

export const readTableSplitDisabledReason = (state: EditorState) => {
  const table = activeTable(state)
  if (!table?.cell) return null
  const row = table.cell.index(-1)
  if (row <= 0 || !hasCellCrossing(TableMap.get(table.node), row)) return null
  return hasHeaderBelow(table.node, row) ? headerBelowSplit : spanAtSplit
}

export const planTableSplit = (state: EditorState) => {
  const table = activeTable(state)
  if (!table?.cell) return '请先将光标放在要拆分的单元格中。'

  const row = table.cell.index(-1)
  if (row === 0) return '请从表格第二行或之后的行开始拆分。'
  if (hasHeaderBelow(table.node, row)) return headerBelowSplit

  const map = TableMap.get(table.node)
  if (hasCellCrossing(map, row)) return spanAtSplit

  const upperRows = table.node.children.slice(0, row)
  const headers = upperRows.filter(node => node.attrs.isHeader === true)
  // The first row below the cut is known to be a body row.
  const canCopyHeaders = upperRows.every((node, i) =>
    i === 0 || node.attrs.isHeader === upperRows[i - 1]!.attrs.isHeader || !hasCellCrossing(map, i))
  const boundary = table.cell.posAtIndex(row, table.cell.depth - 1)
  return { table, boundary, headers, canCopyHeaders }
}

export type TableSplit = Exclude<ReturnType<typeof planTableSplit>, string>

export const splitTable = (state: EditorState, plan: TableSplit, copyHeaders: boolean) => {
  const { boundary, headers, table } = plan
  const tr = state.tr.split(boundary, 1, [{
    type: table.node.type, attrs: { ...table.node.attrs, pageStartElement: false },
  }])
  if (copyHeaders) tr.insert(boundary + 2, headers)
  tr.insert(boundary + 1, state.schema.nodes.paragraph!.create())
  return tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(table.caret))))
}

const adjacentTable = (doc: ProseMirrorNode, table: TableBlock, direction: -1 | 1) => {
  let page = pageAtPosition(doc, table.pos)
  if (!page) return null

  const { section } = page
  const { pages } = documentLayout(doc)
  let boundary = direction === -1 ? table.pos : table.pos + table.node.nodeSize
  let separator: TableBlock | undefined
  while (page?.section === section) {
    const $boundary = doc.resolve(boundary)
    const block = direction === -1 ? $boundary.nodeBefore : $boundary.nodeAfter
    if (!block) {
      page = pages[page.index + direction]
      if (page) boundary = page.pos + 1 + (direction === -1 ? page.node.content.size : 0)
      continue
    }
    const pos = direction === -1 ? boundary - block.nodeSize : boundary
    if (block.type.name === 'table') return { table: { node: block, pos }, separator }
    if (separator || block.type.name !== 'paragraph' || block.content.size !== 0) return null
    separator = { node: block, pos }
    boundary += direction * block.nodeSize
  }
  return null
}

export const mergeTable = (state: EditorState, direction: -1 | 1) => {
  const table = activeTable(state)
  if (!table?.cell) return '请先将光标放在表格中。'

  const adjacent = adjacentTable(state.doc, table, direction)
  if (!adjacent) return direction === -1
    ? '本节内没有相邻的上方表格。' : '本节内没有相邻的下方表格。'
  const { separator } = adjacent
  const [upper, lower] = direction === -1 ? [adjacent.table, table] : [table, adjacent.table]
  if (lower.node.children.some(row => row.attrs.isHeader === true)) {
    return '下方表格包含表头，请先取消表头再合并。'
  }
  if (TableMap.get(upper.node).width !== TableMap.get(lower.node).width) {
    return '两张表格的列数不同，无法合并。'
  }

  const lowerStart = lower.pos + 1
  const lowerEnd = lower.pos + lower.node.nodeSize
  const insertAt = upper.pos + upper.node.nodeSize - 1
  const tr = state.tr.delete(lower.pos, lowerEnd)
  if (separator) tr.delete(separator.pos, separator.pos + separator.node.nodeSize)
  tr.insert(insertAt, lower.node.content)
  const merged = tr.doc.nodeAt(upper.pos)!
  setTableColumnWidths(tr, upper.pos, merged, readTableColumnWidths(upper.node))
  retainCommentDraftOnMove(tr, lowerStart, lowerEnd - 1, insertAt)

  const caret = direction === -1 ? insertAt + table.caret - lowerStart : tr.mapping.map(table.caret)
  return tr.setSelection(Selection.near(tr.doc.resolve(caret)))
}
