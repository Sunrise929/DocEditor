import { Extension, type Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import type { Fragment, Node } from '@tiptap/pm/model'
import { NodeSelection, type Selection } from '@tiptap/pm/state'
import { documentLayout, type PageEntry } from './documentSections'
import { isHiddenBlock } from './hiddenBlocks'
import { paginationGroupSpans } from './paginationGroups'
import { paginationHistoryKey } from './paginationReflow'

const attribute = 'pageStartElement'
const types = ['paragraph', 'heading', 'table']

export const PageStartElements = Extension.create({
  name: 'pageStartElements',
  addGlobalAttributes() {
    return [{ types, attributes: { [attribute]: { default: false, rendered: false, keepOnSplit: false } } }]
  },
})

export const isPageStartElement = (node: Node) => node.attrs[attribute] === true && !isHiddenBlock(node)

export type PageStartElementTarget = { node: Node; pos: number }

export const pageStartSelection = (selection: Selection) => {
  if (selection instanceof NodeSelection && selection.$from.parent.type.name === 'page') {
    return types.includes(selection.node.type.name) && !isHiddenBlock(selection.node)
      ? { pos: selection.from, active: isPageStartElement(selection.node) }
      : null
  }
  const { $head } = selection
  for (let depth = $head.depth; depth > 1; depth--) {
    if ($head.node(depth - 1).type.name !== 'page') continue
    const node = $head.node(depth)
    return types.includes(node.type.name) && !isHiddenBlock(node)
      ? { pos: $head.before(depth), active: isPageStartElement(node) }
      : null
  }
  const node = $head.nodeAfter
  return $head.parent.type.name === 'page' && node?.type.name === 'table' && !isHiddenBlock(node)
    ? { pos: $head.pos, active: isPageStartElement(node) }
    : null
}

const setPageStartElement = (editor: Editor, pos: number, active: boolean) => {
  const { state, view } = editor
  const tr = closeHistory(state.tr.setNodeAttribute(pos, attribute, active))
  view.dispatch(tr.setMeta(paginationHistoryKey, true))
  view.focus()
}

export const togglePageStartElement = (editor: Editor) => {
  const target = pageStartSelection(editor.state.selection)
  if (target) setPageStartElement(editor, target.pos, !target.active)
}

export const clearPageStartElement = (editor: Editor, { node, pos }: PageStartElementTarget) => {
  if (editor.isDestroyed || !isPageStartElement(node) || editor.state.doc.nodeAt(pos) !== node) return
  setPageStartElement(editor, pos, false)
}

const flagsByPage = new WeakMap<Fragment, { index: number; offset: number }[]>()
export const pageStartFlags = (page: Node) => {
  const cached = flagsByPage.get(page.content)
  if (cached) return cached
  const flags: { index: number; offset: number }[] = []
  page.forEach((block, offset, index) => {
    if (isPageStartElement(block)) flags.push({ index, offset })
  })
  flagsByPage.set(page.content, flags)
  return flags
}

type PageStartBoundary = { from: number; firstVisible: number; group: boolean }
const boundariesByDocument = new WeakMap<Fragment, Map<number, PageStartBoundary[]>>()

export const pageStartBoundaries = (doc: Node) => {
  const cached = boundariesByDocument.get(doc.content)
  if (cached) return cached
  const boundaries = new Map<number, PageStartBoundary[]>()
  const add = (page: PageEntry, boundary: PageStartBoundary) => {
    const existing = boundaries.get(page.index)
    if (existing) existing.push(boundary)
    else boundaries.set(page.index, [boundary])
  }
  const { pages } = documentLayout(doc)
  let coveredThrough: { page: number; to: number } | undefined

  for (const page of pages) {
    for (const flag of pageStartFlags(page.node)) {
      if (coveredThrough && (page.index < coveredThrough.page
        || (page.index === coveredThrough.page && flag.index < coveredThrough.to))) continue
      const spans = paginationGroupSpans(pages, page, flag.index)
      if (!spans.length) {
        add(page, { from: flag.index, firstVisible: flag.index, group: false })
        continue
      }

      const last = spans.at(-1)!
      coveredThrough = { page: last.page.index, to: last.to }
      for (const span of spans) {
        let firstVisible = span.from
        while (firstVisible < span.to && isHiddenBlock(span.page.node.child(firstVisible))) firstVisible++
        if (firstVisible < span.to) {
          add(span.page, { from: span.from, firstVisible, group: true })
          break
        }
      }
    }
  }

  boundariesByDocument.set(doc.content, boundaries)
  return boundaries
}
