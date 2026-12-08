import { Fragment, Mark, Node, type Attrs } from '@tiptap/pm/model'
import { TableMap } from '@tiptap/pm/tables'
import { diffArrays } from 'diff'
import { comparisonBlockStyleLabel, describeComparisonMarks } from './comparisonValueLabels'
import { cellAlignmentLabel } from './alignmentLabels'
import { tablePropertyLabels } from './tableProperties'

export type ChangeKind = 'insert' | 'delete' | 'edit' | 'format' | 'move'
export type ChangeAnchor = { from: number; to: number; inline?: boolean }
export type ChangeDetail = {
  kind: ChangeKind
  label: string
  before?: unknown
  after?: unknown
  sample?: string
  attribute?: string
  nodeType?: string
}
export type DocumentChange = { label: string; anchors: ChangeAnchor[]; details: ChangeDetail[] }

type Entry = { node: Node; pos: number }
type CursorChange = { detail: ChangeDetail; anchor: ChangeAnchor }

const normalizedNodes = new WeakMap<Node, Node>()
const normalize = (node: Node): Node => {
  const cached = normalizedNodes.get(node)
  if (cached) return cached

  // Removing comment marks can bring adjacent runs with identical formatting back together.
  const marks = node.marks.some(mark => mark.type.name === 'comment')
    ? node.marks.filter(mark => mark.type.name !== 'comment') : node.marks
  const children: Node[] = []
  if (!node.isLeaf) node.forEach(child => children.push(normalize(child)))
  const content = children.some((child, index) => child !== node.child(index))
    ? Fragment.fromArray(children) : node.content
  let result = node.copy(content).mark(marks)
  if (node.type.name === 'doc' && 'commentThreads' in node.attrs) {
    const { commentThreads: _threads, ...attrs } = node.attrs
    result = node.type.create(attrs, content, marks)
  }

  normalizedNodes.set(node, result)
  return result
}

const equalValue = (before: unknown, after: unknown): boolean => {
  if (before === after) return true
  if (Array.isArray(before) || Array.isArray(after)) {
    return Array.isArray(before) && Array.isArray(after) && before.length === after.length
      && before.every((value, index) => equalValue(value, after[index]))
  }
  if (before === null || after === null || typeof before !== 'object' || typeof after !== 'object') return false
  const a = before as Record<string, unknown>
  const b = after as Record<string, unknown>
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equalValue(a[key], b[key]))
}

const nodeLabels: Record<string, string> = {
  doc: '文档', section: '节', page: '页面', paragraph: '段落', heading: '标题', headingNumber: '编号',
  table: '表格', tableRow: '表格行', tableCell: '单元格', blockquote: '引用',
  hardBreak: '换行符', horizontalRule: '分隔线', codeBlock: '代码块', image: '图片',
  bulletList: '项目符号列表', orderedList: '编号列表', listItem: '列表项',
}
const attributeLabels: Record<string, string> = {
  name: '名称', level: '级别', orientation: '纸张方向',
  marginTopCm: '上页边距', marginBottomCm: '下页边距', marginLeftCm: '左页边距', marginRightCm: '右页边距',
  textAlign: '水平对齐', verticalAlign: '垂直对齐', fontSize: '字号', indentLeft: '左缩进',
  indentRight: '右缩进', firstLineOffset: '特殊缩进', lineSpacing: '行距', colwidth: '列宽', widthCm: '序号宽度',
  colspan: '横跨列数', rowspan: '纵跨行数', height: '高度',
  borders: '边框', isNumbered: '序号表', isHeader: '表头', cellLine: '单元格划线',
  paginationGroupId: '组合',
  hidden: '显示状态',
  pageStartElement: '页首节点',
  ...tablePropertyLabels,
}

const nodeLabel = (node: Node) => nodeLabels[node.type.name] ?? node.type.name
const anchorFor = ({ node, pos }: Entry): ChangeAnchor => ({ from: pos, to: pos + node.nodeSize })
const childrenOf = ({ node, pos }: Entry): Entry[] => {
  const children: Entry[] = []
  node.forEach((child, offset) => children.push({ node: child, pos: pos + 1 + offset }))
  return children
}

const attrDetails = (before: Attrs, after: Attrs, nodeType?: string, skip: readonly string[] = []): ChangeDetail[] =>
  [...new Set([...Object.keys(before), ...Object.keys(after)])].flatMap(key =>
    skip.includes(key) || equalValue(before[key], after[key]) ? [] : [{
      kind: 'format', label: attributeLabels[key] ?? key, before: before[key], after: after[key], attribute: key, nodeType,
    }])

const nodeDetail = (kind: 'insert' | 'delete', node: Node): ChangeDetail => ({
  kind, label: nodeLabel(node), [kind === 'insert' ? 'after' : 'before']: node,
})

const addChange = (changes: DocumentChange[], label: string, items: CursorChange[]) => {
  if (items.length === 0) return
  const anchors: ChangeAnchor[] = []
  const ranges = new Set<string>()
  for (const { anchor } of items) {
    const key = `${anchor.from}:${anchor.to}:${Boolean(anchor.inline)}`
    if (!ranges.has(key)) anchors.push(anchor)
    ranges.add(key)
  }
  changes.push({ label, anchors, details: items.map(item => item.detail) })
}

// Exact matches establish stable neighbors. A bounded diff keeps a large replacement
// from monopolizing the UI, then the unmatched nodes can still be compared.
const diffSequence = <T>(before: T[], after: T[], equal: (a: T, b: T) => boolean) => {
  const chunks = diffArrays(before, after, { comparator: equal, maxEditLength: 192 })
  if (chunks) return chunks

  let start = 0
  let end = 0
  const total = Math.min(before.length, after.length)
  while (start < total && equal(before[start]!, after[start]!)) start++
  while (end < total - start && equal(before[before.length - end - 1]!, after[after.length - end - 1]!)) end++
  return [
    { count: start }, { count: before.length - start - end, removed: true },
    { count: after.length - start - end, added: true }, { count: end },
  ]
}

type Gap<T> = { before: T[]; after: T[]; next: T | undefined }
const sequenceGaps = <T>(before: T[], after: T[], equal: (a: T, b: T) => boolean) => {
  const gaps: Gap<T>[] = []
  const matches: [T, T][] = []
  let oldIndex = 0
  let newIndex = 0
  let gap: Gap<T> | undefined
  for (const chunk of diffSequence(before, after, equal)) {
    if (chunk.count === 0) continue
    if (chunk.added || chunk.removed) {
      gap ??= { before: [], after: [], next: undefined }
      if (chunk.removed) {
        gap.before = before.slice(oldIndex, oldIndex + chunk.count)
        oldIndex += chunk.count
      } else {
        gap.after = after.slice(newIndex, newIndex + chunk.count)
        newIndex += chunk.count
      }
      continue
    }
    if (gap) {
      gap.next = after[newIndex]
      gaps.push(gap)
      gap = undefined
    }
    for (let offset = 0; offset < chunk.count; offset++) {
      matches.push([before[oldIndex++]!, after[newIndex++]!])
    }
  }
  if (gap) gaps.push(gap)
  return { gaps, matches }
}

type InlineToken = {
  text: string
  pos: number
  end: number
  marks: readonly Mark[]
  entry?: Entry
}
const inlineTokens = (entry: Entry) => childrenOf(entry).flatMap(({ node, pos }): InlineToken[] => {
  if (!node.isText) return [{ text: '', marks: node.marks, pos, end: pos + node.nodeSize, entry: { node, pos } }]
  return Array.from(node.text!, text => {
    const start = pos
    pos += text.length
    return { text, pos: start, end: pos, marks: node.marks }
  })
})

const compareInline = (before: Entry, after: Entry, changes: DocumentChange[]): CursorChange[] => {
  const oldTokens = inlineTokens(before)
  const newTokens = inlineTokens(after)
  const equal = (a: InlineToken, b: InlineToken) => a.entry || b.entry
    ? Boolean(a.entry && b.entry && a.entry.node.type === b.entry.node.type)
    : a.text === b.text
  const result: CursorChange[] = []
  let oldIndex = 0
  let newIndex = 0
  let removed: InlineToken[] = []
  let inserted: InlineToken[] = []
  const tokenAnchor = (tokens: InlineToken[]): ChangeAnchor =>
    tokens.length ? { from: tokens[0]!.pos, to: tokens.at(-1)!.end, inline: true } : anchorFor(after)
  const unavailable = () => newTokens[newIndex] ?? newTokens[newIndex - 1]
  const readTokens = (tokens: InlineToken[]) => {
    const runs: { text: string; marks: readonly Mark[] }[] = []
    let previous: InlineToken | undefined
    for (const token of tokens) {
      if (token.entry) runs.push({ text: token.entry.node.textContent || nodeLabel(token.entry.node), marks: token.marks })
      else if (previous && !previous.entry && Mark.sameSet(previous.marks, token.marks)) runs.at(-1)!.text += token.text
      else runs.push({ text: token.text, marks: token.marks })
      previous = token
    }
    return runs.map(run => run.marks.length ? `${run.text}（${describeComparisonMarks(run.marks)}）` : run.text).join('')
  }
  const flushText = () => {
    if (!removed.length && !inserted.length) return
    const nearest = unavailable()
    const selection = inserted.length ? inserted : nearest ? [nearest] : []
    result.push({
      detail: {
        kind: removed.length && inserted.length ? 'edit' : removed.length ? 'delete' : 'insert',
        label: '内容',
        before: removed.length ? readTokens(removed) : undefined,
        after: inserted.length ? readTokens(inserted) : undefined,
        sample: (inserted.length ? inserted : removed).map(token => token.text || (token.entry ? nodeLabel(token.entry.node) : '')).join(''),
      },
      anchor: tokenAnchor(selection),
    })
    removed = []
    inserted = []
  }
  for (const chunk of diffSequence(oldTokens, newTokens, equal)) {
    if (chunk.added) {
      inserted = newTokens.slice(newIndex, newIndex + chunk.count)
      newIndex += chunk.count
      continue
    }
    if (chunk.removed) {
      removed = oldTokens.slice(oldIndex, oldIndex + chunk.count)
      oldIndex += chunk.count
      continue
    }
    if (!chunk.count) continue
    flushText()
    const end = newIndex + chunk.count
    while (newIndex < end) {
      const a = oldTokens[oldIndex++]!
      const b = newTokens[newIndex++]!
      if (a.entry && b.entry) {
        compareNode(a.entry, b.entry, changes)
        continue
      }
      if (Mark.sameSet(a.marks, b.marks)) continue
      const start = newIndex - 1
      // Keep a single formatting detail for consecutive characters with the same change.
      while (newIndex < end && !newTokens[newIndex]!.entry
        && Mark.sameSet(a.marks, oldTokens[oldIndex]!.marks)
        && Mark.sameSet(b.marks, newTokens[newIndex]!.marks)) {
        oldIndex++
        newIndex++
      }
      const tokens = newTokens.slice(start, newIndex)
      result.push({
        detail: {
          kind: 'format', label: '局部文字格式', sample: tokens.map(token => token.text).join(''),
          before: describeComparisonMarks(a.marks), after: describeComparisonMarks(b.marks),
        },
        anchor: tokenAnchor(tokens),
      })
    }
  }
  flushText()
  return result
}

const cellGeometry = ['colwidth', 'colspan', 'rowspan']
const compareNode = (before: Entry, after: Entry, changes: DocumentChange[]) => {
  if (before.node.eq(after.node)) return
  const type = after.node.type.name
  const oldType = before.node.type.name
  const isCell = type === 'tableCell' && oldType === type
  const blockStyleChanged = (type === 'paragraph' && oldType === 'heading') || (type === 'heading' && oldType === 'paragraph')
  const skip = isCell ? [...cellGeometry, 'textAlign', 'verticalAlign'] : blockStyleChanged ? ['level'] : []
  const details = attrDetails(before.node.attrs, after.node.attrs, type, skip)
  if (isCell && ['textAlign', 'verticalAlign'].some(key => before.node.attrs[key] !== after.node.attrs[key])) {
    const label = (node: Node) => cellAlignmentLabel(node.attrs.verticalAlign, node.attrs.textAlign)
    details.push({ kind: 'format', label: '单元格对齐', before: label(before.node), after: label(after.node) })
  }
  if (!Mark.sameSet(before.node.marks, after.node.marks)) {
    details.push({ kind: 'format', label: '节点格式', before: describeComparisonMarks(before.node.marks), after: describeComparisonMarks(after.node.marks) })
  }
  if (before.node.type !== after.node.type) {
    const style = (node: Node) => comparisonBlockStyleLabel(node.type.name === 'paragraph' ? 'paragraph' : node.attrs.level)
    const label = blockStyleChanged ? style : nodeLabel
    details.unshift({
      kind: 'format', label: blockStyleChanged ? '段落样式' : '节点类型', before: label(before.node), after: label(after.node),
    })
  }
  const items = details.map(detail => ({ detail, anchor: anchorFor(after) }))
  if (before.node.inlineContent && after.node.inlineContent) items.push(...compareInline(before, after, changes))
  else if (type === 'table' && before.node.type.name === type) compareTable(before, after, changes)
  else compareChildren(childrenOf(before), childrenOf(after), after, changes)
  addChange(changes, nodeLabel(after.node), items)
}

const tableGrid = (table: Entry) => {
  const map = TableMap.get(table.node)
  const rows = childrenOf(table)
  const cells = new Map(rows.flatMap(childrenOf).map(cell => [cell.pos - table.pos - 1, cell]))
  const texts = new Map([...cells.values()].map(cell => [cell, cell.node.textContent]))
  const at = (row: number, col: number) => cells.get(map.map[row * map.width + col]!)
  const axis = (alongRows: boolean) => Array.from({ length: alongRows ? map.height : map.width }, (_, index) => {
    const entries = Array.from({ length: alongRows ? map.width : map.height }, (_, cross) =>
      alongRows ? at(index, cross) : at(cross, index))
    // Ignore blank insertions in the other dimension and repeated slots of merged cells.
    const text = [...new Set(entries)].flatMap(cell => cell && texts.get(cell) ? [texts.get(cell)!] : [])
    return { index, key: JSON.stringify(text), text }
  })
  return { rows, map, at, axis }
}

type TableAxis = ReturnType<ReturnType<typeof tableGrid>['axis']>
const uniqueAxisText = (axis: TableAxis) => {
  const byText = new Map<string, number>()
  for (const item of axis) {
    for (const text of new Set(item.text)) byText.set(text, byText.has(text) ? -1 : item.index)
  }
  return byText
}

const matchTableAxis = (before: TableAxis, after: TableAxis) => {
  const sameCount = before.length === after.length
  const previousByKey = new Map(before.map(item => [item.key, item.index]))
  const keysAreDistinct = previousByKey.size === before.length && new Set(after.map(item => item.key)).size === after.length
  if (sameCount && keysAreDistinct && after.every(item => previousByKey.has(item.key))) {
    // A complete, unambiguous match can preserve a reorder even when the axis size is unchanged.
    return after.map(item => [previousByKey.get(item.key)!, item.index] as const)
  }
  // A surviving cell can identify its row or column even when a change on the other axis
  // makes the full row or column signature different.
  const oldTexts = sameCount ? undefined : uniqueAxisText(before)
  const newTexts = sameCount ? undefined : uniqueAxisText(after)
  const { matches, gaps } = sequenceGaps(before, after, (a, b) =>
    a.key === b.key || Boolean(oldTexts && b.text.some(text => oldTexts.get(text) === a.index && newTexts?.get(text) === b.index)))
  if (sameCount && !(keysAreDistinct
    && matches.some(([a, b]) => a.index !== b.index && a.text.length)
    && gaps.some(gap => gap.before.length !== gap.after.length))) {
    return after.map(item => [item.index, item.index] as const)
  }
  for (const gap of gaps) {
    for (let index = 0; index < Math.min(gap.before.length, gap.after.length); index++) {
      matches.push([gap.before[index]!, gap.after[index]!])
    }
  }
  return matches.sort((a, b) => a[1].index - b[1].index).map(([a, b]) => [a.index, b.index] as const)
}

const compareTable = (before: Entry, after: Entry, changes: DocumentChange[]) => {
  const oldGrid = tableGrid(before)
  const grid = tableGrid(after)
  const rowPairs = matchTableAxis(oldGrid.axis(true), grid.axis(true))
  const colPairs = matchTableAxis(oldGrid.axis(false), grid.axis(false))
  const seenBefore = new Set<Entry>()
  const seenAfter = new Set<Entry>()
  let widthChanged = false
  let spanChanged = false
  for (const [oldRow, row] of rowPairs) {
    const oldEntry = oldGrid.rows[oldRow]!
    const entry = grid.rows[row]!
    const details = attrDetails(oldEntry.node.attrs, entry.node.attrs, 'tableRow')
    addChange(changes, '表格行', details.map(detail => ({ detail, anchor: anchorFor(entry) })))
    for (const [oldCol, col] of colPairs) {
      const oldCell = oldGrid.at(oldRow, oldCol)
      const cell = grid.at(row, col)
      if (!oldCell || !cell || seenBefore.has(oldCell) || seenAfter.has(cell)) continue
      seenBefore.add(oldCell)
      seenAfter.add(cell)
      const previous = oldCell.node.attrs
      const current = cell.node.attrs
      widthChanged ||= !equalValue(previous.colwidth, current.colwidth)
      spanChanged ||= previous.colspan !== current.colspan || previous.rowspan !== current.rowspan
      compareNode(oldCell, cell, changes)
    }
  }

  const summary: string[] = []
  const addedRows = grid.map.height - rowPairs.length
  const removedRows = oldGrid.map.height - rowPairs.length
  const addedCols = grid.map.width - colPairs.length
  const removedCols = oldGrid.map.width - colPairs.length
  if (addedRows) summary.push(`新增 ${addedRows} 行`)
  if (removedRows) summary.push(`删除 ${removedRows} 行`)
  if (addedCols) summary.push(`新增 ${addedCols} 列`)
  if (removedCols) summary.push(`删除 ${removedCols} 列`)
  const shapeChanged = summary.length > 0
  if (widthChanged) summary.push('调整列宽')
  if (spanChanged && !shapeChanged) summary.push('调整合并单元格')
  if (!addedRows && !removedRows && rowPairs.some(([old, row]) => old !== row)) summary.push('调整行顺序')
  if (!addedCols && !removedCols && colPairs.some(([old, col]) => old !== col)) summary.push('调整列顺序')
  if (summary.length) addChange(changes, '表格', [{
    detail: { kind: 'edit', label: '表格结构与列宽', sample: summary.join('、'), before: before.node },
    anchor: anchorFor(after),
  }])
}

const compareChildren = (before: Entry[], after: Entry[], parent: Entry, changes: DocumentChange[]) => {
  const { gaps } = sequenceGaps(before, after, (a, b) => a.node.eq(b.node))
  if (!gaps.length) return

  // Recognize a move when an unchanged node appears once on each side of the unmatched ranges.
  if (gaps.length > 1) {
    const candidates = (side: 'before' | 'after') => {
      const nodes = new Map<string, Entry[]>()
      for (const gap of gaps) {
        for (const entry of gap[side]) {
          const key = JSON.stringify(entry.node.toJSON())
          const entries = nodes.get(key)
          if (entries) entries.push(entry)
          else nodes.set(key, [entry])
        }
      }
      return nodes
    }
    const removed = candidates('before')
    const moved = new Set<Entry>()
    for (const [key, destinations] of candidates('after')) {
      const origins = removed.get(key)
      if (destinations.length !== 1 || origins?.length !== 1) continue
      const origin = origins[0]!
      const destination = destinations[0]!
      if (gaps.some(gap => gap.before.includes(origin) && gap.after.includes(destination))) continue
      moved.add(origin).add(destination)
      changes.push({
        label: nodeLabel(destination.node), anchors: [anchorFor(destination)],
        details: [{ kind: 'move', label: '移动位置', after: destination.node }],
      })
    }
    for (const gap of gaps) {
      gap.before = gap.before.filter(entry => !moved.has(entry))
      gap.after = gap.after.filter(entry => !moved.has(entry))
    }
  }

  const compatible = (a: Entry, b: Entry) => a.node.type === b.node.type
    || (a.node.isTextblock && b.node.isTextblock && a.node.inlineContent && b.node.inlineContent)
  for (const gap of gaps) {
    const anchor = gap.next ?? gap.after[0] ?? after.at(-1) ?? parent
    const report = ({ before: removed, after: added, next }: Gap<Entry>) => {
      for (const entry of added) addChange(changes, nodeLabel(entry.node), [
        { detail: nodeDetail('insert', entry.node), anchor: anchorFor(entry) },
      ])
      for (const entry of removed) addChange(changes, nodeLabel(entry.node), [
        { detail: nodeDetail('delete', entry.node), anchor: anchorFor(next ?? anchor) },
      ])
    }
    if (!gap.before.length || !gap.after.length) {
      report(gap)
      continue
    }
    const matching = sequenceGaps(gap.before, gap.after, (a, b) =>
      compatible(a, b) && (a.node.content === b.node.content || (
        a.node.isTextblock && b.node.isTextblock && a.node.textContent === b.node.textContent
      )))
    for (const [a, b] of matching.matches) compareNode(a, b, changes)
    for (const unmatched of matching.gaps) {
      const byType = sequenceGaps(unmatched.before, unmatched.after, compatible)
      for (const [a, b] of byType.matches) compareNode(a, b, changes)
      for (const remainder of byType.gaps) report(remainder)
    }
  }
}

const sectionResults = new WeakMap<Node, WeakMap<Node, DocumentChange[]>>()
const compareSection = (before: Node, after: Node) => {
  let results = sectionResults.get(before)
  if (!results) sectionResults.set(before, results = new WeakMap())
  const existing = results.get(after)
  if (existing) return existing

  const changes: DocumentChange[] = []
  const oldPages = childrenOf({ node: before, pos: 0 })
  const pages = childrenOf({ node: after, pos: 0 })
  const firstPage = pages[0]!
  const sectionAttributes = attrDetails(before.attrs, after.attrs, 'section')
  addChange(changes, '节', sectionAttributes.map(detail => ({ detail, anchor: anchorFor(firstPage) })))

  // Match unchanged pages when the page count shifts. Compare settings on retained pages
  // in order and ignore inherited settings on newly generated pages.
  const comparePage = (previous: Entry, current: Entry, inherited?: Entry) => {
    const beforeAttrs = previous.node.attrs
    const currentAttrs = current.node.attrs
    const baselineAttrs = inherited?.node.attrs
    // A generated page may have inherited its settings before the previous page was edited.
    const comparableAttrs = baselineAttrs ? Object.fromEntries(Object.entries(beforeAttrs).map(([key, value]) => [
      key, equalValue(baselineAttrs[key], currentAttrs[key]) ? currentAttrs[key] : value,
    ])) : beforeAttrs
    const details = attrDetails(comparableAttrs, currentAttrs, 'page')
    addChange(changes, '页面', details.map(detail => ({ detail, anchor: anchorFor(current) })))
  }
  if (oldPages.length === pages.length) {
    pages.forEach((page, index) => comparePage(oldPages[index]!, page))
  } else {
    const { gaps, matches } = sequenceGaps(oldPages, pages, (a, b) => a.node.eq(b.node))
    const counterparts = new Map(matches.map(([old, page]) => [page, old]))
    for (const { before: oldGap, after: newGap } of gaps) {
      for (let index = 0; index < Math.min(newGap.length, oldGap.length); index++) {
        counterparts.set(newGap[index]!, oldGap[index]!)
      }
    }
    let lastSaved: Entry | undefined
    let predecessor: Entry | undefined
    for (const page of pages) {
      const previous = counterparts.get(page)
      if (previous) {
        comparePage(previous, page)
        lastSaved = previous
      } else if (predecessor) {
        comparePage(predecessor, page, lastSaved)
      }
      predecessor = page
    }
  }
  // Pagination is presentation. Compare the block order across the entire section.
  compareChildren(oldPages.flatMap(childrenOf), pages.flatMap(childrenOf), firstPage, changes)
  results.set(after, changes)
  return changes
}

export const compareDocuments = (savedDocument: Node, document: Node): DocumentChange[] => {
  if (savedDocument === document) return []
  const before = normalize(savedDocument)
  const after = normalize(document)
  const oldSections = childrenOf({ node: before, pos: -1 })
  const sections = childrenOf({ node: after, pos: -1 })
  const byId = (entries: Entry[]) => new Map(entries.map(entry => [entry.node.attrs.id, entry]))
  const previous = byId(oldSections)
  const current = byId(sections)
  const sectionPage = (entry: Entry): Entry => ({ node: entry.node.firstChild!, pos: entry.pos + 1 })
  const changes: DocumentChange[] = []
  const rootAnchor = anchorFor(sectionPage(sections[0]!))
  addChange(changes, '文档', attrDetails(before.attrs, after.attrs).map(detail => ({ detail, anchor: rootAnchor })))
  const reordered = sequenceGaps(
    oldSections.filter(entry => current.has(entry.node.attrs.id)),
    sections.filter(entry => previous.has(entry.node.attrs.id)),
    (a, b) => a.node.attrs.id === b.node.attrs.id,
  ).gaps
  const moved = new Set(reordered.flatMap(gap => gap.after))
  for (const entry of sections) {
    const saved = previous.get(entry.node.attrs.id)
    const anchor = anchorFor(sectionPage(entry))
    if (!saved) {
      addChange(changes, '节', [{ detail: nodeDetail('insert', entry.node), anchor }])
      continue
    }
    if (moved.has(entry)) addChange(changes, '节', [{ detail: { kind: 'move', label: '移动位置' }, anchor }])
    if (saved.node === entry.node) continue
    for (const change of compareSection(saved.node, entry.node)) {
      changes.push({
        ...change,
        anchors: change.anchors.map(range => ({ ...range, from: range.from + entry.pos, to: range.to + entry.pos })),
      })
    }
  }
  let neighbor = sections.at(-1)!
  for (let index = oldSections.length - 1; index >= 0; index--) {
    const entry = oldSections[index]!
    const retained = current.get(entry.node.attrs.id)
    if (retained) neighbor = retained
    else addChange(changes, '节', [{ detail: nodeDetail('delete', entry.node), anchor: anchorFor(sectionPage(neighbor)) }])
  }
  return changes.sort((a, b) => a.anchors[0]!.from - b.anchors[0]!.from)
}
