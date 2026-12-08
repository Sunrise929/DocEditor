import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { documentLayout, newSectionId, pageAtPosition, type PageEntry } from './documentSections'

const attribute = 'paginationGroupId'
const supportedBlocks = ['paragraph', 'heading', 'table']

export const PaginationGroups = Extension.create({
  name: 'paginationGroups',
  addGlobalAttributes() {
    return [{
      types: supportedBlocks,
      attributes: { [attribute]: { default: null, rendered: false } },
    }]
  },
})

export const readPaginationGroupId = (node: ProseMirrorNode | null | undefined): string | null => {
  const id = node?.attrs[attribute]
  return typeof id === 'string' && id.length > 0 ? id : null
}

export const samePaginationGroup = (left: ProseMirrorNode | null, right: ProseMirrorNode | null) => {
  const id = readPaginationGroupId(left)
  return id !== null && id === readPaginationGroupId(right)
}

export type PaginationBlockSpan = { page: PageEntry; from: number; to: number }

export const paginationGroupSpans = (
  pages: readonly PageEntry[], page: PageEntry, index: number,
): PaginationBlockSpan[] => {
  const id = readPaginationGroupId(page.node.maybeChild(index))
  if (!id) return []
  const matches = (entry: PageEntry, child: number) => readPaginationGroupId(entry.node.maybeChild(child)) === id

  const start = (entry: PageEntry, child: number) => {
    while (child > 0 && matches(entry, child - 1)) child--
    return child
  }
  const end = (entry: PageEntry, child: number) => {
    while (child < entry.node.childCount && matches(entry, child)) child++
    return child
  }

  const from = start(page, index)
  const to = end(page, index + 1)
  const before: PaginationBlockSpan[] = []
  if (from === 0) {
    for (let i = page.index - 1; i >= page.section.firstPage; i--) {
      const previous = pages[i]!
      const count = previous.node.childCount
      if (!count) continue
      if (!matches(previous, count - 1)) break
      const first = start(previous, count - 1)
      before.push({ page: previous, from: first, to: count })
      if (first !== 0) break
    }
  }
  const spans = [...before.reverse(), { page, from, to }]
  if (to === page.node.childCount) {
    const sectionEnd = page.section.firstPage + page.section.node.childCount
    for (let i = page.index + 1; i < sectionEnd; i++) {
      const next = pages[i]!
      if (next.node.childCount === 0) continue
      if (!matches(next, 0)) break
      const last = end(next, 1)
      spans.push({ page: next, from: 0, to: last })
      if (last !== next.node.childCount) break
    }
  }
  return spans
}

type SelectedPaginationBlock = { pos: number; index: number; page: PageEntry; groupId: string | null }

export const readPaginationGroupSelection = (doc: ProseMirrorNode, from: number, to: number) => {
  const start = pageAtPosition(doc, from)
  const end = pageAtPosition(doc, to)
  if (from >= to || !start || !end || start.section !== end.section) return null

  const { pages } = documentLayout(doc)
  const blocks: SelectedPaginationBlock[] = []
  let eligible = true
  for (let i = start.index; i <= end.index; i++) {
    const page = pages[i]!
    page.node.forEach((node, offset, index) => {
      const pos = page.pos + 1 + offset
      const after = pos + node.nodeSize
      if (to <= pos || from >= after) return
      if (node.isTextblock && (to <= pos + 1 || from >= after - 1)) return
      if (!supportedBlocks.includes(node.type.name) || (node.type.name === 'table' && (from > pos || to < after))) {
        eligible = false
        return
      }
      blocks.push({ pos, index, page, groupId: readPaginationGroupId(node) })
    })
  }
  if (!eligible || !blocks.length) return null

  const firstId = blocks[0]?.groupId
  const alreadyBound = firstId != null && blocks.every(block => block.groupId === firstId)
  return {
    blocks,
    canBind: blocks.length > 1 && !alreadyBound,
    canUnbind: blocks.some(block => block.groupId !== null),
  }
}

export type PaginationGroupSelection = NonNullable<ReturnType<typeof readPaginationGroupSelection>>

export const setPaginationGroup = (tr: Transaction, selection: PaginationGroupSelection, bind: boolean) => {
  if (bind) {
    if (selection.canBind) {
      const id = newSectionId()
      for (const block of selection.blocks) tr.setNodeAttribute(block.pos, attribute, id)
    }
    return tr
  }

  if (!selection.canUnbind) return tr
  const { pages } = documentLayout(tr.doc)
  const cleared = new Set<number>()
  for (const { page, index, pos, groupId } of selection.blocks) {
    if (!groupId || cleared.has(pos)) continue
    for (const span of paginationGroupSpans(pages, page, index)) {
      span.page.node.forEach((_, offset, child) => {
        if (child < span.from || child >= span.to) return
        const position = span.page.pos + 1 + offset
        tr.setNodeAttribute(position, attribute, null)
        cleared.add(position)
      })
    }
  }
  return tr
}
