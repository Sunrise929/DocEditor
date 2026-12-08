import { Extension, InputRule, mergeAttributes, Node } from '@tiptap/core'
import Paragraph from '@tiptap/extension-paragraph'
import { closeHistory } from '@tiptap/pm/history'
import type { Attrs, Node as ProseMirrorNode, NodeType, ResolvedPos } from '@tiptap/pm/model'
import { Plugin, PluginKey, TextSelection, type Transaction } from '@tiptap/pm/state'
import { canSplit, Mapping } from '@tiptap/pm/transform'
import type { EditorView } from '@tiptap/pm/view'
import { hangingNumberAttributes, headingNumberType, isHeadingLevel } from './documentHeading'
import { documentLayout, forEachDocumentPage, newSectionId, pageAtPosition } from './documentSections'
import {
  formatNumberLabel, isNumberFormat, isNumberSuffix, isNumberWrapper, isPositiveInteger,
  numberPrefixPattern, parseNumberPrefix, type NumberStyle,
} from './numberFormats'
import { createNumberMarkerView } from './numberMarkerView'
import { hangingIndentCm } from './paragraphProperties'

type Numbering = NumberStyle & {
  listId: string
  level: number
  label: string
  widthCm?: number
  prefix?: string
  startAt?: number
  restartAt?: number
  continueAfter?: true
}

const numberedBlockTypes = ['paragraph', 'heading']
const defaultHeadingIndentCm = 1
const defaultParagraphIndentCm = 0.75
const initializeNumberWidthsKey = new PluginKey('initializeNumberWidths')

const readNumbering = (value: unknown, label: string): Numbering | null => {
  if (!value || typeof value !== 'object' || !('listId' in value) || !('level' in value) ||
      typeof value.listId !== 'string' || !value.listId || !isPositiveInteger(value.level) ||
      !('format' in value) || !isNumberFormat(value.format) || !('suffix' in value) || !isNumberSuffix(value.suffix) ||
      !('wrapper' in value) || !isNumberWrapper(value.wrapper) ||
      !('uppercase' in value) || typeof value.uppercase !== 'boolean') return null
  const { listId, level, format, suffix, wrapper, uppercase } = value
  const numbering: Numbering = { listId, level, format, suffix, wrapper, uppercase, label }
  if ('widthCm' in value && typeof value.widthCm === 'number' && Number.isFinite(value.widthCm) && value.widthCm >= 0) {
    numbering.widthCm = value.widthCm
  }
  if ('prefix' in value && typeof value.prefix === 'string' && value.prefix) numbering.prefix = value.prefix
  if ('startAt' in value && isPositiveInteger(value.startAt)) numbering.startAt = value.startAt
  if ('restartAt' in value && isPositiveInteger(value.restartAt)) numbering.restartAt = value.restartAt
  if ('continueAfter' in value && value.continueAfter === true) numbering.continueAfter = true
  return numbering
}

const parseNumbering = (attribute: string | null, label: string): Numbering | null => {
  if (!attribute) return null
  try {
    return readNumbering(JSON.parse(attribute), label)
  } catch {
    return null
  }
}

const blockNumber = (block: ProseMirrorNode) =>
  block.firstChild?.type.name === headingNumberType ? block.firstChild : null

const afterNumber = ($pos: ResolvedPos) => {
  const marker = $pos.parentOffset === 0 ? blockNumber($pos.parent) : null
  return marker ? $pos.pos + marker.nodeSize : null
}

export const readBlockNumbering = (block: ProseMirrorNode) => {
  const marker = blockNumber(block)
  return marker ? readNumbering(marker.attrs, marker.textContent) : null
}

export const NumberedParagraph = Paragraph.extend({
  content: `${headingNumberType}? inline*`,
  renderHTML({ node, HTMLAttributes }) {
    return ['p', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes, hangingNumberAttributes(node)), 0]
  },
})

export const HeadingNumber = Node.create({
  name: headingNumberType,
  inline: true,
  content: 'text*',
  marks: '',
  atom: true,
  selectable: false,

  addAttributes() {
    return {
      listId: { default: null, rendered: false },
      level: { default: 1, rendered: false },
      format: { default: 'decimal', rendered: false },
      suffix: { default: '.', rendered: false },
      wrapper: { default: '', rendered: false },
      uppercase: { default: false, rendered: false },
      prefix: { default: null, rendered: false },
      startAt: { default: null, rendered: false },
      restartAt: { default: null, rendered: false },
      continueAfter: { default: false, rendered: false },
      widthCm: { default: 0, rendered: false },
    }
  },

  parseHTML() {
    return [{
      tag: 'span[data-heading-number]',
      getAttrs: element => parseNumbering(element.getAttribute('data-heading-number'), element.textContent ?? '') ?? false,
    }]
  },

  renderHTML({ node }) {
    return ['span', {
      'data-heading-number': JSON.stringify(node.attrs),
      'data-number-marker': '',
      'data-number-label': node.textContent,
      contenteditable: 'false',
    }, 0]
  },

  addNodeView() {
    return ({ node, view, getPos }) => createNumberMarkerView(
      node,
      view,
      (text, focusBody) => {
        const pos = getPos()
        return pos !== undefined && commitNumberEdit(view, pos, text, focusBody)
      },
      () => {
        const pos = getPos()
        const end = pos === undefined ? undefined : endOfNumber(view.state.doc, pos)
        if (end === undefined) return
        view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)))
        view.focus()
      },
    )
  },
})

const numberingOffset = (value: unknown) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0

const readHeadingLevel = (block: ProseMirrorNode) => {
  if (block.type.name !== 'heading') return null
  return isHeadingLevel(block.attrs.level) ? block.attrs.level : 1
}

type NumberingEntry = {
  offset: number
  numbering: Numbering | null
  headingLevel: number | null
  block: ProseMirrorNode
}
const numberingByPage = new WeakMap<ProseMirrorNode, NumberingEntry[]>()

const numberingEntries = (page: ProseMirrorNode): NumberingEntry[] => {
  const cached = numberingByPage.get(page)
  if (cached) return cached
  const entries: NumberingEntry[] = []
  page.descendants((node, offset) => {
    if (!node.isTextblock) return true
    if (numberedBlockTypes.includes(node.type.name)) {
      const numbering = readBlockNumbering(node)
      const headingLevel = readHeadingLevel(node)
      if (numbering || headingLevel !== null) entries.push({ offset, numbering, headingLevel, block: node })
    }
    return false
  })
  numberingByPage.set(page, entries)
  return entries
}

const stopsRestart = (level: number | null, nextHeading: number) =>
  level === null || nextHeading < level

type NumberSequence = { value: number } & NumberStyle

const numberStyle = ({ format, suffix, wrapper, uppercase }: NumberStyle): NumberStyle =>
  ({ format, suffix, wrapper, uppercase })

const numberKey = ({ prefix, label, suffix }: Numbering) =>
  prefix ?? label.slice(0, label.length - suffix.length)

const previousHeadingKeys = (doc: ProseMirrorNode, transactions: readonly Transaction[]) => {
  const mapping = new Mapping()
  for (const transaction of transactions) mapping.appendMapping(transaction.mapping)

  const byPosition = new Map<number, Numbering>()
  const byNode = new WeakMap<ProseMirrorNode, Numbering>()
  forEachDocumentPage(doc, (page, pos) => {
    for (const { offset, headingLevel, numbering, block } of numberingEntries(page)) {
      if (headingLevel === null || !numbering) continue
      byNode.set(block, numbering)
      const mapped = mapping.mapResult(pos + offset + 2, -1)
      if (!mapped.deleted) byPosition.set(mapped.pos, numbering)
    }
  })
  return { byPosition, byNode }
}

type AncestorHeading = { level: number; before?: string; after?: string }

const linkedPrefix = (prefix: string | undefined, level: number | null, ancestors: AncestorHeading[]) => {
  if (prefix === undefined) return prefix
  for (let index = ancestors.length - 1; index >= 0; index--) {
    const ancestor = ancestors[index]!
    if (ancestor.before === prefix) return ancestor.after ?? prefix
    if (level === null) break
  }
  return prefix
}

const updateNumberLabels = (
  tr: Transaction, previousDoc: ProseMirrorNode, transactions: readonly Transaction[],
) => {
  const headingCounters = new Map<number, Map<string | undefined, NumberSequence>>()
  const paragraphCounters = new Map<string, number>()
  const paragraphRestarts = new Map<string | undefined, NumberSequence>()
  const ancestors: AncestorHeading[] = []
  let previousHeadings: ReturnType<typeof previousHeadingKeys> | undefined
  const pages = documentLayout(tr.doc).pages
  let positionDelta = 0

  if (pages.some(({ node }) => numberingEntries(node).some(entry => entry.numbering?.prefix !== undefined))) {
    previousHeadings = previousHeadingKeys(previousDoc, transactions)
  }

  for (const { node, pos, localIndex } of pages) {
    if (localIndex === 0) {
      headingCounters.clear()
      ancestors.length = 0
    }
    for (const { offset, numbering, headingLevel, block } of numberingEntries(node)) {
      if (headingLevel !== null) {
        paragraphRestarts.clear()
        for (const level of headingCounters.keys()) {
          if (stopsRestart(level, headingLevel)) headingCounters.delete(level)
        }
        while (ancestors.length && ancestors[ancestors.length - 1]!.level >= headingLevel) ancestors.pop()
      }

      const marker = blockNumber(block)
      if (!numbering || !marker) {
        if (headingLevel !== null && previousHeadings) ancestors.push({ level: headingLevel })
        continue
      }

      const { prefix } = numbering
      let sequence: NumberSequence
      if (headingLevel !== null) {
        let counters = headingCounters.get(headingLevel)
        if (!counters) {
          counters = new Map()
          headingCounters.set(headingLevel, counters)
        }
        const previous = counters.get(prefix)
        sequence = numbering.restartAt === undefined && previous
          ? { ...previous, value: previous.value + 1 }
          : { ...numberStyle(numbering), value: numbering.restartAt ?? 1 }
        counters.set(prefix, sequence)
      } else {
        const key = JSON.stringify([numbering.listId, numbering.level, prefix])
        const previous = paragraphCounters.get(key)
        const normalValue = previous === undefined ? numbering.startAt ?? 1 : previous + 1
        paragraphCounters.set(key, normalValue)
        const restart = paragraphRestarts.get(prefix)
        sequence = numbering.restartAt === undefined && restart
          ? { ...restart, value: restart.value + 1 }
          : { ...numberStyle(numbering), value: numbering.restartAt ?? normalValue }
        if (numbering.restartAt !== undefined || restart || numbering.continueAfter) {
          paragraphRestarts.set(prefix, sequence)
        }
      }

      const markerPos = pos + offset + 2
      const nextPrefix = linkedPrefix(prefix, headingLevel, ancestors)
      const label = nextPrefix === undefined
        ? formatNumberLabel(sequence.value, sequence)
        : `${nextPrefix}.${sequence.value}`
      if (headingLevel !== null && previousHeadings) {
        const previous = previousHeadings.byNode.get(block) ?? previousHeadings.byPosition.get(markerPos)
        ancestors.push({
          level: headingLevel,
          before: previous?.listId === numbering.listId ? numberKey(previous) : undefined,
          after: numberKey({ ...numbering, ...numberStyle(sequence), prefix: nextPrefix, label }),
        })
      }

      const attrs = { ...numberStyle(sequence), prefix: nextPrefix ?? null, widthCm: hangingIndentCm(block.attrs.firstLineOffset) }
      const position = markerPos + positionDelta
      if (marker.textContent !== label || marker.marks.length) {
        const updated = createNumberMarker(marker.type, { ...marker.attrs, ...attrs }, label)
        tr.replaceWith(position, position + marker.nodeSize, updated)
        positionDelta += updated.nodeSize - marker.nodeSize
        continue
      }
      for (const [key, value] of Object.entries(attrs)) {
        if (marker.attrs[key] !== value) tr.setNodeAttribute(position, key, value)
      }
    }
  }
}

const createNumberMarker = (type: NodeType, attrs: Attrs, label: string) =>
  type.create(attrs, label ? type.schema.text(label) : undefined)

const endOfNumber = (doc: ProseMirrorNode, pos: number) => {
  const marker = doc.nodeAt(pos)
  return marker?.type.name === headingNumberType ? pos + marker.nodeSize : undefined
}

const setNumbering = (tr: Transaction, pos: number, numbering: Numbering) => {
  const block = tr.doc.nodeAt(pos)
  if (!block) return tr
  const type = tr.doc.type.schema.nodes[headingNumberType]!
  const attrs = { ...numbering, widthCm: hangingIndentCm(block.attrs.firstLineOffset) }
  const marker = createNumberMarker(type, attrs, numbering.label)
  const previous = blockNumber(block)
  const start = pos + 1
  tr.replaceWith(start, start + (previous?.nodeSize ?? 0), marker)
  if (!previous) tr.setSelection(TextSelection.create(tr.doc, start + marker.nodeSize))
  return tr
}

const numberingPages = (doc: ProseMirrorNode, position: number, scope: number | null) => {
  const { pages } = documentLayout(doc)
  if (scope === null) return pages

  const section = pageAtPosition(doc, position)?.section
  return section ? pages.slice(section.firstPage, section.firstPage + section.node.childCount) : []
}

const clearFollowingRestarts = (tr: Transaction, position: number, scope: number | null, prefix?: string) => {
  // Supersede older manual restarts within the range affected by this edit.
  for (const { node, pos } of numberingPages(tr.doc, position, scope)) {
    if (pos + node.nodeSize <= position) continue
    for (const entry of numberingEntries(node)) {
      const nextPosition = pos + 1 + entry.offset
      if (nextPosition <= position) continue
      if (entry.headingLevel !== null && stopsRestart(scope, entry.headingLevel)) return
      if (entry.headingLevel !== scope || entry.numbering?.restartAt === undefined || entry.numbering.prefix !== prefix) continue

      const nextNumbering = { ...entry.numbering }
      delete nextNumbering.restartAt
      setNumbering(tr, nextPosition, nextNumbering)
    }
  }
}

const previousNumberFormat = (doc: ProseMirrorNode, position: number, scope: number | null) => {
  const pages = numberingPages(doc, position, scope)
  for (let pageIndex = pages.length - 1; pageIndex >= 0; pageIndex--) {
    const { node, pos } = pages[pageIndex]!
    if (pos >= position) continue
    const entries = numberingEntries(node)
    for (let index = entries.length - 1; index >= 0; index--) {
      const entry = entries[index]!
      if (pos + 1 + entry.offset >= position) continue
      if (entry.headingLevel !== null && stopsRestart(scope, entry.headingLevel)) return
      if (entry.headingLevel === scope && entry.numbering) return entry.numbering.format
    }
  }
}

const parseEnteredNumber = (
  match: RegExpMatchArray, doc: ProseMirrorNode, pos: number, scope: number | null,
) => {
  const token = match[1]!
  const parsed = parseNumberPrefix(token, () => previousNumberFormat(doc, pos, scope))
  if (!parsed) return null

  const tail = match[2]
  const prefix = tail === undefined ? undefined : token
  const startAt = tail === undefined ? parsed.value : Number(tail)
  if (!isPositiveInteger(startAt)) return null

  const suffix = match[3] ?? ''
  if (!isNumberSuffix(suffix)) return null
  const style: NumberStyle = tail === undefined
    ? { format: parsed.format, wrapper: parsed.wrapper, uppercase: parsed.uppercase, suffix }
    : { format: 'decimal', wrapper: '', uppercase: false, suffix: '' }
  const label = tail === undefined ? token + suffix : `${token}.${tail}`
  return { ...style, prefix, label, restartAt: startAt }
}

const commitNumberEdit = (view: EditorView, pos: number, label: string, focusBody: boolean) => {
  const { state } = view
  const { doc } = state
  const $pos = doc.resolve(pos)
  const block = $pos.parent
  const current = readBlockNumbering(block)
  if ($pos.parentOffset !== 0 || !current) return false

  const match = numberPrefixPattern.exec(label + ' ')
  if (!match || match.index !== 0) return false
  const scope = readHeadingLevel(block)
  const updated = parseEnteredNumber(match, doc, $pos.before(), scope)
  if (!updated) return false

  const tr = setNumbering(closeHistory(state.tr), $pos.before(), { ...current, ...updated })
  clearFollowingRestarts(tr, $pos.before(), scope, updated.prefix)
  const end = endOfNumber(tr.doc, pos)
  if (focusBody && end !== undefined) tr.setSelection(TextSelection.create(tr.doc, end))
  view.dispatch(tr)
  if (focusBody) view.focus()
  return true
}

export const DocumentNumbering = Extension.create({
  name: 'documentNumbering',
  priority: 150,

  onCreate({ editor }) {
    const { tr } = editor.state
    forEachDocumentPage(tr.doc, (page, pos) => {
      for (const { offset, block } of numberingEntries(page)) {
        const marker = blockNumber(block)
        const widthCm = hangingIndentCm(block.attrs.firstLineOffset)
        if (marker && marker.attrs.widthCm !== widthCm) {
          tr.setNodeAttribute(pos + offset + 2, 'widthCm', widthCm)
        }
      }
    })
    if (tr.docChanged) {
      editor.view.dispatch(tr.setMeta('addToHistory', false).setMeta(initializeNumberWidthsKey, true))
    }
  },

  addInputRules() {
    return [new InputRule({
      find: numberPrefixPattern,
      handler: ({ state, range, match }) => {
        const $start = state.doc.resolve(range.from)
        const block = $start.parent
        const prefixSize = blockNumber(block)?.nodeSize ?? 0
        if (!numberedBlockTypes.includes(block.type.name) || $start.parentOffset !== prefixSize) return null

        const pos = $start.before()
        const scope = readHeadingLevel(block)
        const updated = parseEnteredNumber(match, state.doc, pos, scope)
        if (!updated) return null

        const tr = state.tr.delete(range.from, range.to)
        const current = readBlockNumbering(block)
        if (current) {
          setNumbering(tr, pos, { ...current, ...updated })
          clearFollowingRestarts(tr, pos, scope, updated.prefix)
          return
        }

        const left = numberingOffset(block.attrs.indentLeft)
        const previousOffset = numberingOffset(block.attrs.firstLineOffset)
        const defaultIndentCm = scope === null ? defaultParagraphIndentCm : defaultHeadingIndentCm
        const firstLineOffset = Math.min(previousOffset, -defaultIndentCm)
        const numbering: Numbering = { ...updated, listId: newSectionId(), level: 1 }
        if (updated.restartAt !== 1) numbering.startAt = updated.restartAt
        tr.setNodeMarkup(pos, undefined, {
          ...block.attrs,
          indentLeft: left + (previousOffset - firstLineOffset),
          firstLineOffset,
        })
        setNumbering(tr, pos, numbering)
        clearFollowingRestarts(tr, pos, scope, updated.prefix)
      },
    })]
  },

  addKeyboardShortcuts() {
    const exitNumbering = (asParagraph: boolean) => {
      const { state, view } = this.editor
      const { selection } = state
      const { $from } = selection
      const block = $from.parent
      const prefixSize = blockNumber(block)?.nodeSize ?? 0
      if (!(selection instanceof TextSelection) || !selection.empty || $from.parentOffset > prefixSize ||
          !readBlockNumbering(block)) return false
      if (!asParagraph && this.editor.commands.undoInputRule()) return true
      const paragraph = state.schema.nodes.paragraph
      const parent = $from.node(-1)
      const index = $from.index(-1)
      const type = asParagraph && paragraph && parent.canReplaceWith(index, index + 1, paragraph)
        ? paragraph : block.type
      const tr = state.tr
      if (prefixSize) tr.delete($from.start(), $from.start() + prefixSize)
      const offset = numberingOffset(block.attrs.firstLineOffset)
      const attrs = offset < 0
        ? { ...block.attrs, indentLeft: numberingOffset(block.attrs.indentLeft) + offset, firstLineOffset: 0 }
        : block.attrs
      view.dispatch(tr.setNodeMarkup($from.before(), type, attrs).scrollIntoView())
      return true
    }

    return {
      Enter: () => {
        const { state, view, extensionManager } = this.editor
        const { selection } = state
        if (!(selection instanceof TextSelection) || !selection.$from.sameParent(selection.$to)) return false
        const { $from, $to } = selection
        const block = $from.parent
        const numbering = readBlockNumbering(block)
        if (!numbering) return false
        const atom = blockNumber(block)
        const start = $from.start() + (atom?.nodeSize ?? 0)
        if ($from.end() === start) return exitNumbering(true)

        const tr = state.tr
        const pos = Math.max($from.pos, start)
        if ($to.pos > pos) tr.delete(pos, $to.pos)
        const { listId, level, startAt, label, prefix } = numbering
        const nextNumbering: Numbering = { ...numberStyle(numbering), listId, level, label, prefix, continueAfter: true }
        if (startAt !== undefined) nextNumbering.startAt = startAt
        if (!canSplit(tr.doc, pos, 1)) return false
        const nextAttrs = { ...block.attrs, pageStartElement: false }
        tr.split(pos, 1, [{ type: block.type, attrs: nextAttrs }])
        const nextPosition = pos + 1
        if (!tr.doc.nodeAt(nextPosition)) return false
        setNumbering(tr, nextPosition, nextNumbering)
        clearFollowingRestarts(tr, nextPosition, readHeadingLevel(block), prefix)

        const marks = state.storedMarks ?? $from.marks()
        tr.ensureMarks(marks.filter(mark => extensionManager.splittableMarks.includes(mark.type.name)))
        view.dispatch(tr.scrollIntoView())
        return true
      },
      Backspace: () => exitNumbering(false),
    }
  },

  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction(transactions, oldState, { doc, selection, tr }) {
        if (selection instanceof TextSelection && selection.empty &&
            transactions.some(transaction => transaction.getMeta('pointer'))) {
          const position = afterNumber(selection.$head)
          if (position !== null) tr.setSelection(TextSelection.create(doc, position))
        }
        if (transactions.some(transaction => transaction.docChanged && !transaction.getMeta(initializeNumberWidthsKey))) {
          updateNumberLabels(tr, oldState.doc, transactions)
        }
        return tr.docChanged || tr.selectionSet ? tr : null
      },
      props: {
        handleClick(view, pos, event) {
          if (event.button !== 0 || event.shiftKey || event.metaKey || event.ctrlKey || event.altKey) return false
          const { doc, tr } = view.state
          const $hit = doc.resolve(pos)
          const marker = blockNumber($hit.parent)
          if (!marker || $hit.parentOffset > marker.nodeSize) return false

          const position = $hit.start() + marker.nodeSize
          view.dispatch(tr.setSelection(TextSelection.create(doc, position)).setMeta('pointer', true))
          view.focus()
          return true
        },
      },
    })]
  },
})
