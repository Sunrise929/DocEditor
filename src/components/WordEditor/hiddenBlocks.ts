import { Extension, type Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import type { Fragment, Node } from '@tiptap/pm/model'
import { Plugin, Selection, TextSelection, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import { documentLayout, pageAtPosition, type PageEntry, type SectionEntry } from './documentSections'
import { paginationHistoryKey } from './paginationReflow'

const blockTypes = ['paragraph', 'heading', 'table']
const placeholder = 'hiddenContentPlaceholder'

export const isHiddenBlock = (node: Node | null | undefined) => node?.attrs.hidden === true

export type HiddenBlockTarget = { node: Node; pos: number }
type HiddenRun = { from: number; to: number; blocks: HiddenBlockTarget[] }

const pageRuns = new WeakMap<Fragment, HiddenRun[]>()
export const hiddenRunsOnPage = (page: Node) => {
  const cached = pageRuns.get(page.content)
  if (cached) return cached
  const runs: HiddenRun[] = []
  page.forEach((node, pos, index) => {
    if (!isHiddenBlock(node)) return
    const previous = runs.at(-1)
    if (previous?.to === index) {
      previous.to += 1
      previous.blocks.push({ node, pos })
    } else runs.push({ from: index, to: index + 1, blocks: [{ node, pos }] })
  })
  pageRuns.set(page.content, runs)
  return runs
}

export const connectedHiddenRuns = (pages: readonly PageEntry[], page: PageEntry, run: HiddenRun) => {
  const before: { page: PageEntry; run: HiddenRun }[] = []
  if (run.from === 0) {
    for (let i = page.index - 1; i >= page.section.firstPage; i--) {
      const previous = pages[i]!
      if (!previous.node.childCount) continue
      const trailing = hiddenRunsOnPage(previous.node).at(-1)
      if (!trailing || trailing.to !== previous.node.childCount) break
      before.push({ page: previous, run: trailing })
      if (trailing.from !== 0) break
    }
  }
  const parts = [...before.reverse(), { page, run }]
  if (run.to === page.node.childCount) {
    const end = page.section.firstPage + page.section.node.childCount
    for (let i = page.index + 1; i < end; i++) {
      const next = pages[i]!
      if (!next.node.childCount) continue
      const leading = hiddenRunsOnPage(next.node)[0]
      if (!leading || leading.from !== 0) break
      parts.push({ page: next, run: leading })
      if (leading.to !== next.node.childCount) break
    }
  }
  return parts
}

export const visibleBlocksInSelection = (doc: Node, from: number, to: number) => {
  if (from >= to) return []
  const { pages } = documentLayout(doc)
  const first = pageAtPosition(doc, from)?.index ?? 0
  const last = pageAtPosition(doc, to)?.index ?? pages.length - 1
  const targets: HiddenBlockTarget[] = []
  for (let i = first; i <= last; i++) {
    const page = pages[i]!
    page.node.forEach((node, offset) => {
      if (isHiddenBlock(node) || !blockTypes.includes(node.type.name)
        || (node.attrs[placeholder] === true && !node.content.size)) return
      const pos = page.pos + 1 + offset
      const end = pos + node.nodeSize
      const selected = node.type.name === 'table' ? from <= pos && to >= end : from < end - 1 && to > pos + 1
      if (selected) targets.push({ node, pos })
    })
  }
  return targets
}

const sectionBlocks = (doc: Node, section: SectionEntry) => {
  const blocks: HiddenBlockTarget[] = []
  for (const page of documentLayout(doc).pages.slice(section.firstPage, section.firstPage + section.node.childCount)) {
    page.node.forEach((node, offset) => blocks.push({ node, pos: page.pos + 1 + offset }))
  }
  return blocks
}

const visibleSelection = (doc: Node, pos: number, direction: 1 | -1) => {
  const page = pageAtPosition(doc, pos)
  if (!page) return null
  const blocks = sectionBlocks(doc, page.section)
  if (direction === -1) blocks.reverse()
  for (const block of blocks) {
    if (isHiddenBlock(block.node) || (direction === 1 ? block.pos < pos : block.pos >= pos)) continue
    const end = block.pos + block.node.nodeSize
    const selection = Selection.findFrom(doc.resolve(direction === 1 ? block.pos : end), direction)
    if (selection && selection.from >= block.pos && selection.to <= end) return selection
  }
  return null
}

export const moveCaretOutOfHiddenBlock = (tr: Transaction) => {
  const { $head, empty } = tr.selection
  if (!empty || $head.depth < 3 || !isHiddenBlock($head.node(3))) return null
  const position = $head.before(3)
  const target = visibleSelection(tr.doc, position, 1) ?? visibleSelection(tr.doc, position, -1)
  return target ? tr.setSelection(target) : null
}

export const setBlocksHidden = (editor: Editor, blocks: readonly HiddenBlockTarget[], hidden: boolean) => {
  const { state, view } = editor
  if (!blocks.length || !blocks.every(({ pos, node }) => state.doc.nodeAt(pos) === node && isHiddenBlock(node) !== hidden)) return false

  const first = blocks[0]!.pos
  const sections = new Set<string>()
  const tr = closeHistory(state.tr).setMeta(paginationHistoryKey, true)
  for (const { pos } of blocks) {
    const page = pageAtPosition(state.doc, pos)
    if (!page || state.doc.resolve(pos).parent !== page.node) return false
    sections.add(page.section.id)
    tr.setNodeAttribute(pos, 'hidden', hidden)
  }

  for (const id of sections) {
    const section = documentLayout(tr.doc).byId.get(id)!
    const entries = sectionBlocks(tr.doc, section)
    if (hidden && entries.every(({ node }) => isHiddenBlock(node))) {
      const end = section.pos + section.node.nodeSize - 2
      const paragraph = state.schema.nodes.paragraph!.create({ [placeholder]: true })
      tr.insert(end, paragraph)
    } else if (!hidden) {
      // Only remove the empty paragraph created to keep an entirely hidden section editable.
      for (const { node, pos } of entries.reverse()) {
        if (node.attrs[placeholder] === true && !node.content.size) tr.delete(pos, pos + node.nodeSize)
      }
    }
  }

  if (hidden) {
    const selection = visibleSelection(tr.doc, first, 1) ?? visibleSelection(tr.doc, first, -1)
    if (selection) tr.setSelection(selection)
  }
  view.dispatch(tr)
  if (hidden) view.focus()
  return true
}

export const HiddenBlocks = Extension.create({
  name: 'hiddenBlocks',

  addGlobalAttributes() {
    return [
      { types: blockTypes, attributes: { hidden: { default: false, rendered: false, keepOnSplit: false } } },
      { types: ['paragraph'], attributes: { [placeholder]: { default: false, rendered: false, keepOnSplit: false } } },
    ]
  },

  addProseMirrorPlugins() {
    const cache = new WeakMap<Fragment, DecorationSet>()
    return [new Plugin({
      appendTransaction(_transactions, _previous, state) {
        return moveCaretOutOfHiddenBlock(state.tr)
      },
      props: {
        decorations({ doc }) {
          const cached = cache.get(doc.content)
          if (cached) return cached
          const ranges: Decoration[] = []
          for (const { node, pos } of documentLayout(doc).pages) {
            for (const run of hiddenRunsOnPage(node)) {
              for (const block of run.blocks) {
                const from = pos + 1 + block.pos
                ranges.push(Decoration.node(from, from + block.node.nodeSize, { 'data-hidden-block': '' }))
              }
            }
          }
          const result = DecorationSet.create(doc, ranges)
          cache.set(doc.content, result)
          return result
        },
        handleKeyDown(view, event) {
          if (event.isComposing || (event.key !== 'Backspace' && event.key !== 'Delete')) return false
          const { doc, selection } = view.state
          if (!(selection instanceof TextSelection) || !selection.empty) return false
          const { $head } = selection
          const backward = event.key === 'Backspace'
          const page = pageAtPosition(doc, $head.pos)
          if (!page || $head.depth !== 3 || !($head.parent.isTextblock &&
              $head.parentOffset === (backward ? 0 : $head.parent.content.size))) return false
          const boundary = backward ? $head.before() : $head.after()
          const sibling = backward ? doc.resolve(boundary).nodeBefore : doc.resolve(boundary).nodeAfter
          const nearby = documentLayout(doc).pages[page.index + (backward ? -1 : 1)]
          const adjacent = sibling ?? (nearby?.section === page.section
            ? backward ? nearby.node.lastChild : nearby.node.firstChild
            : null)
          if (!isHiddenBlock(adjacent)) return false
          const target = visibleSelection(doc, boundary, backward ? -1 : 1)
          if (target) view.dispatch(view.state.tr.setSelection(target).scrollIntoView())
          return true
        },
      },
    })]
  },
})
