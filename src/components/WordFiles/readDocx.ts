import type { JSONContent } from '@tiptap/core'
import { unzipSync } from 'fflate'
import { newSectionId } from '../WordEditor/documentSections'
import {
  DEFAULT_PAGE_MARGINS, fitPageMargins, pageContentWidthCm, pageDimensions, type PageOrientation,
} from '../WordEditor/pageGeometry'
import { createParagraphReader, readStyles } from './readParagraph'
import { readTable } from './readTable'
import { attr, child, children, isWordElement, mmToTwips, numberAttr, parseXml, twipsToCm, type DocxWarnings } from './wordXml'

const sectionBreakStyle = 'DocEditorSectionBreak'
const maxArchiveSize = 64 * 1024 * 1024
const maxXmlSize = 32 * 1024 * 1024

const partsFrom = (bytes: ArrayBuffer) => {
  if (bytes.byteLength > maxArchiveSize) throw new Error('Word 文件大小不能超过 64 MB。')
  const input = new Uint8Array(bytes)
  const extract = (names: Set<string>) => {
    let total = 0
    return unzipSync(input, { filter({ name, originalSize }) {
      if (!names.has(name)) return false
      total += originalSize
      if (total > maxXmlSize) throw new Error('Word 文件正文或样式过大，无法导入。')
      return true
    } })
  }
  const roots = extract(new Set(['_rels/.rels', '[Content_Types].xml']))
  const relationship = (root: Element | undefined, name: string) => root && Array.from(root.children)
    .find(node => node.localName === 'Relationship' && node.getAttribute('Type')?.endsWith('/' + name)
      && node.getAttribute('TargetMode') !== 'External')?.getAttribute('Target')
  const partName = (target: string, relativeTo = '') => {
    if (/[:?#\\]/.test(target)) throw new Error('Word 文件包含无法读取的文件路径。')
    const name = new URL(target, 'https://docx.invalid/' + relativeTo).pathname.slice(1)
    return decodeURIComponent(name)
  }

  const main = relationship(parseXml(roots['_rels/.rels']), 'officeDocument')
  if (!main || !roots['[Content_Types].xml']) throw new Error('无法识别此 .docx 文件。')
  const documentPath = partName(main)
  const type = parseXml(roots['[Content_Types].xml'])
  const partType = type && Array.from(type.children).find(node => node.getAttribute('PartName') === '/' + documentPath)
    ?.getAttribute('ContentType')
  if (partType !== 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml') {
    throw new Error('请选择 Word 的 .docx 文档。')
  }
  const slash = documentPath.lastIndexOf('/') + 1
  const relPath = documentPath.slice(0, slash) + '_rels/' + documentPath.slice(slash) + '.rels'
  const rels = parseXml(extract(new Set([relPath]))[relPath])
  const path = (name: string) => {
    const target = relationship(rels, name)
    return target ? partName(target, documentPath) : undefined
  }
  const stylesPath = path('styles')
  const numberingPath = path('numbering')
  const parts = extract(new Set([documentPath, stylesPath, numberingPath].filter((key): key is string => Boolean(key))))
  return {
    document: parseXml(parts[documentPath]),
    styles: stylesPath ? parseXml(parts[stylesPath]) : undefined,
    numbering: numberingPath ? parseXml(parts[numberingPath]) : undefined,
    hasComments: Boolean(relationship(rels, 'comments')),
  }
}

const readLayout = (section: Element | undefined, warnings: DocxWarnings) => {
  const paper = child(section, 'pgSz')
  const width = numberAttr(paper, 'w')
  const height = numberAttr(paper, 'h')
  const orientation: PageOrientation = attr(paper, 'orient') === 'landscape' ||
    (width !== undefined && height !== undefined && width > height) ? 'landscape' : 'portrait'
  const a4 = pageDimensions(orientation)
  if ((width !== undefined && Math.abs(width - mmToTwips(a4.width)) > 2)
    || (height !== undefined && Math.abs(height - mmToTwips(a4.height)) > 2)) warnings.add('非 A4 纸型（已按 A4 排版）')
  const margins = child(section, 'pgMar')
  const readMargin = (side: string, fallback: number) => {
    const twips = numberAttr(margins, side)
    return twips === undefined ? fallback : twipsToCm(Math.max(0, twips))
  }
  if (child(section, 'headerReference') || child(section, 'footerReference')) warnings.add('页眉和页脚')
  if ((numberAttr(child(section, 'cols'), 'num') ?? 1) > 1) warnings.add('分栏')
  return { orientation, ...fitPageMargins({
    marginTopCm: readMargin('top', DEFAULT_PAGE_MARGINS.marginTopCm),
    marginRightCm: readMargin('right', DEFAULT_PAGE_MARGINS.marginRightCm),
    marginBottomCm: readMargin('bottom', DEFAULT_PAGE_MARGINS.marginBottomCm),
    marginLeftCm: readMargin('left', DEFAULT_PAGE_MARGINS.marginLeftCm) + readMargin('gutter', 0),
  }, orientation) }
}

const sectionBlocks = (body: Element, warnings: DocxWarnings) => {
  const blocks: { elements: Element[]; layout?: Element }[] = []
  let pending: Element[] = []
  let ending: Element | undefined
  const read = (element: Element) => {
    const name = element.localName
    if (name === 'p' || name === 'tbl') {
      pending.push(element)
      const layout = child(child(element, 'pPr'), 'sectPr')
      if (layout) {
        blocks.push({ elements: pending, layout })
        pending = []
      }
    } else if (name === 'sectPr') ending = element
    else if (['sdt', 'sdtContent', 'ins', 'moveTo', 'customXml'].includes(name)) children(element).forEach(read)
    else if (name === 'altChunk') warnings.add('嵌入的外部文档')
    else if (name === 'del' || name === 'moveFrom') warnings.add('修订标记')
  }
  children(body).forEach(read)
  blocks.push({ elements: pending, layout: ending })
  return blocks
}

export const readDocx = (bytes: ArrayBuffer) => {
  const parts = partsFrom(bytes)
  const root = parts.document
  const body = root && isWordElement(root, 'document') ? child(root, 'body') : undefined
  if (!body) throw new Error('此 .docx 文件没有可读取的正文。')

  const warnings: DocxWarnings = new Set()
  if (parts.hasComments) warnings.add('批注及回复')
  if (body.getElementsByTagNameNS('*', 'oMath').length) warnings.add('公式')
  const styles = readStyles(parts.styles)
  const readParagraph = createParagraphReader(styles, parts.numbering, warnings)
  const sections: JSONContent[] = []
  for (const { elements, layout } of sectionBlocks(body, warnings)) {
    const attrs = readLayout(layout, warnings)
    if (sections.length && ['continuous', 'evenPage', 'oddPage'].includes(attr(child(layout, 'type')) ?? '')) {
      warnings.add('连续分节或奇偶页分节（按下一页分节）')
    }
    const width = pageContentWidthCm(attrs)
    let blocks: JSONContent[] = []
    const finish = () => {
      sections.push({
        type: 'section',
        attrs: { id: newSectionId() },
        content: [{ type: 'page', attrs, content: blocks.length ? blocks : [{ type: 'paragraph' }] }],
      })
      blocks = []
    }
    let pageBreak = false
    for (const block of elements) {
      if (block.localName === 'tbl') {
        if (pageBreak && blocks.length) finish()
        blocks.push(readTable(block, styles, readParagraph, width, warnings))
        pageBreak = false
      } else {
        const { node, pageBreakBefore, pageBreakAfter, styleId } = readParagraph(block)
        if (styleId === sectionBreakStyle && !node.content?.length) continue
        if ((pageBreak || pageBreakBefore) && blocks.length) finish()
        // A paragraph containing only a page break is a boundary, without an extra blank line.
        if (node.content?.length || !pageBreakBefore) blocks.push(node)
        pageBreak = pageBreakAfter
      }
    }
    finish()
  }
  return { document: { type: 'doc', content: sections } satisfies JSONContent, warnings: [...warnings] }
}
