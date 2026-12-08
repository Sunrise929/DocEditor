import type { Fragment, Node } from '@tiptap/pm/model'
import { headingNumberType, isHeadingLevel } from './documentHeading'
import { documentLayout } from './documentSections'
import { isHiddenBlock } from './hiddenBlocks'

type PageHeading = { offset: number; level: number; label: string }
export type OutlineEntry = Omit<PageHeading, 'offset'> & { index: number; page: number }

const headingsByContent = new WeakMap<Fragment, PageHeading[]>()
const headingsInPage = (page: Node) => {
  const cached = headingsByContent.get(page.content)
  if (cached) return cached

  const headings: PageHeading[] = []
  page.descendants((node, offset) => {
    if (isHiddenBlock(node)) return false
    if (node.type.name !== 'heading') return !node.isTextblock
    const number = node.firstChild?.type.name === headingNumberType ? node.firstChild : null
    const text = node.textBetween(number?.nodeSize ?? 0, node.content.size, ' ', ' ').replace(/\s+/g, ' ').trim()
    const label = [number?.textContent.trim(), text].filter(Boolean).join(' ') || '空标题'
    headings.push({ offset, label, level: isHeadingLevel(node.attrs.level) ? node.attrs.level : 1 })
    return false
  })
  headingsByContent.set(page.content, headings)
  return headings
}

export const readDocumentOutline = (doc: Node) => {
  const entries: OutlineEntry[] = []
  const positions: number[] = []
  for (const { node, pos, index } of documentLayout(doc).pages) {
    for (const { offset, label, level } of headingsInPage(node)) {
      positions.push(pos + 2 + offset)
      entries.push({ index: entries.length, page: index + 1, label, level })
    }
  }
  return { entries, positions }
}
