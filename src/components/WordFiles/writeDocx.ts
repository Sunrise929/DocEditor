import type { JSONContent } from '@tiptap/core'
import { zipSync } from 'fflate'
import { parseFontSize } from '../WordEditor/blockFontSize'
import { defaultParagraphAlignment } from '../WordEditor/paragraphAlignment'
import { readPageOrientation, readPageMargins, pageDimensions, samePageMargins } from '../WordEditor/pageGeometry'
import { readCellLine } from '../WordEditor/cellLines'
import { readTableBorders, type TableBorderEdge } from '../WordEditor/tableBorders'
import { cmToTwips, mmToTwips, word, textRun, xmlPart, wordNamespace, officeRelations, packageRelations, docxMime, type DocxWarnings } from './wordXml'

const sectionBreakStyle = 'DocEditorSectionBreak'
const blocksOf = (node: JSONContent) => node.content ?? []
const numeric = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : 0

const paragraph = (block: JSONContent, warnings: DocxWarnings, section = '', prefix = '', cellAlignment?: string) => {
  const attrs = block.attrs ?? {}
  const size = parseFontSize(attrs.fontSize)
  const paragraphSize = size === null ? '' : word('sz', { val: Math.round(size * 2) })
  const heading = block.type === 'heading' ? Math.max(1, Math.min(10, numeric(attrs.level))) : 0
  const indents: Record<string, number> = {
    left: cmToTwips(numeric(attrs.indentLeft)),
    right: cmToTwips(numeric(attrs.indentRight)),
  }
  const offset = cmToTwips(numeric(attrs.firstLineOffset))
  if (offset) indents[offset > 0 ? 'firstLine' : 'hanging'] = Math.abs(offset)
  const align = attrs.textAlign ?? cellAlignment ?? defaultParagraphAlignment
  const properties = word('pPr', {}, (heading ? word('pStyle', { val: heading === 1 ? 'Title' : `Heading${heading - 1}` }) : '')
    + word('keepLines')
    + word('ind', indents)
    + word('jc', { val: align === 'justify' ? 'both' : align })
    + (paragraphSize ? word('rPr', {}, paragraphSize) : '')
    + section)

  const content = blocksOf(block).map(run => {
    if (run.type === 'headingNumber') {
      warnings.add('自动编号（保留为文本）')
      const label = blocksOf(run).map(text => text.text ?? '').join('')
      return label ? textRun(label + '\t', paragraphSize ? word('rPr', {}, paragraphSize) : '') : ''
    }
    if (run.type !== 'text' && run.type !== 'hardBreak') return ''
    if (run.marks?.some(mark => mark.type === 'link')) warnings.add('超链接地址')
    const marks = new Map(run.marks?.map(mark => [mark.type, mark.attrs]))
    const size = parseFontSize(marks.get('textStyle')?.fontSize)
    const format = (marks.has('bold') ? word('b') : '')
      + (marks.has('italic') ? word('i') : '')
      + (marks.has('strike') ? word('strike') : '')
      + (size === null ? paragraphSize : word('sz', { val: Math.round(size * 2) }))
      + (marks.has('underline') ? word('u', { val: 'single' }) : '')
      + (marks.has('superscript') ? word('vertAlign', { val: 'superscript' })
        : marks.has('subscript') ? word('vertAlign', { val: 'subscript' }) : '')
    const properties = format ? word('rPr', {}, format) : ''
    return run.type === 'hardBreak' ? word('r', {}, properties + word('br')) : textRun(run.text ?? '', properties)
  }).join('')
  return word('p', {}, properties + (prefix ? textRun(prefix) : '') + content)
}

const borderNames: Record<TableBorderEdge, string> = {
  top: 'top', right: 'right', bottom: 'bottom', left: 'left', horizontal: 'insideH', vertical: 'insideV',
}

const writeBorders = (value: unknown) => {
  const { lines } = readTableBorders(value)
  return word('tblBorders', {}, Object.entries(borderNames).map(([edge, name]) => {
    const line = lines[edge as TableBorderEdge]
    if (!line) return word(name, { val: 'nil' })
    const hex = line.color.slice(1)
    const color = hex.length === 3 ? Array.from(hex, digit => digit + digit).join('') : hex
    return word(name, { val: line.style === 'solid' ? 'single' : line.style, sz: line.width * 6, color })
  }).join(''))
}

const cellProperties = (width: number, span: number, merge: 'restart' | 'continue' | undefined, cell?: JSONContent) => {
  const line = readCellLine(cell?.attrs?.cellLine)
  const alignment = cell?.attrs?.verticalAlign
  return word('tcPr', {},
    word('tcW', { w: width, type: 'dxa' })
    + (span > 1 ? word('gridSpan', { val: span }) : '')
    + (merge ? word('vMerge', { val: merge }) : '')
    + (line === 'diagonal' ? word('tcBorders', {}, word('tr2bl', { val: 'single', sz: 6, color: '273142' })) : '')
    + (alignment ? word('vAlign', { val: alignment === 'middle' ? 'center' : alignment }) : ''))
}

const writeTable = (table: JSONContent, warnings: DocxWarnings) => {
  if (table.attrs?.isNumbered) warnings.add('序号表设置')
  const rows = blocksOf(table)
  const widths = (rows[0]?.content ?? []).flatMap(cell => Array.from({
    length: numeric(cell.attrs?.colspan) || 1,
  }, (_, index) => cmToTwips(numeric(cell.attrs?.colwidth?.[index]) || 1)))
  const width = widths.reduce((total, value) => total + value, 0)
  const indent = cmToTwips(numeric(table.attrs?.indentLeft))
  const margins = ['top', 'left', 'bottom', 'right'].map(edge => word(edge, { w: 0, type: 'dxa' })).join('')
  const properties = word('tblPr', {}, word('tblW', { w: width, type: 'dxa' })
    + word('jc', { val: 'left' }) + word('tblInd', { w: indent, type: 'dxa' })
    + writeBorders(table.attrs?.borders) + word('tblLayout', { type: 'fixed' })
    + word('tblCellMar', {}, margins))

  const merges = new Map<number, { span: number; until: number }>()
  let passedHeaders = false
  const tableRows = rows.map((row, rowIndex) => {
    const cells = blocksOf(row)
    let column = 0
    let cellIndex = 0
    let content = ''
    while (column < widths.length) {
      const active = merges.get(column)
      const continuation = active && active.until > rowIndex ? active : undefined
      const cell = continuation ? undefined : cells[cellIndex++]
      const span = continuation?.span ?? (numeric(cell?.attrs?.colspan) || 1)
      const rowspan = numeric(cell?.attrs?.rowspan) || 1
      const cellWidth = widths.slice(column, column + span).reduce((total, value) => total + value, 0)
      const merge = continuation ? 'continue' : rowspan > 1 ? 'restart' : undefined
      if (rowspan > 1) merges.set(column, { span, until: rowIndex + rowspan })
      const line = readCellLine(cell?.attrs?.cellLine)
      if (line && line !== 'diagonal') warnings.add('单元格内划线')
      const body = cell ? writeBlocks(blocksOf(cell), warnings, cell.attrs?.textAlign) : ''
      content += word('tc', {}, cellProperties(cellWidth, span, merge, cell) + (body || word('p')))
      column += span
    }
    const isHeader = row.attrs?.isHeader === true
    if (!isHeader) passedHeaders = true
    else if (passedHeaders) warnings.add('非顶部表头的跨页重复效果')
    const height = numeric(row.attrs?.height)
    const rowProperties = word('cantSplit')
      + (height ? word('trHeight', { val: Math.round(height * 15), hRule: 'atLeast' }) : '')
      + (isHeader ? word('tblHeader') : '')
    return word('tr', {}, word('trPr', {}, rowProperties) + content)
  }).join('')
  return word('tbl', {}, properties + word('tblGrid', {}, widths.map(w => word('gridCol', { w })).join('')) + tableRows)
}

const writeBlocks = (blocks: JSONContent[], warnings: DocxWarnings, cellAlignment?: string, section = ''): string =>
  blocks.map((block, index) => {
    const lastSection = index === blocks.length - 1 ? section : ''
    if (block.type === 'table') return writeTable(block, warnings)
    if (block.type === 'orderedList' || block.type === 'bulletList') {
      warnings.add('自动编号（保留为文本）')
      return blocksOf(block).map((item, itemIndex) => blocksOf(item).map((part, partIndex) => {
        const prefix = partIndex > 0 ? '' : block.type === 'bulletList' ? '•\t' : `${(numeric(block.attrs?.start) || 1) + itemIndex}.\t`
        return part.type === 'paragraph' || part.type === 'heading'
          ? paragraph(part, warnings, '', prefix, cellAlignment) : writeBlocks([part], warnings, cellAlignment)
      }).join('')).join('')
    }
    if (block.type === 'blockquote') return writeBlocks(blocksOf(block), warnings, cellAlignment)
    if (block.type === 'horizontalRule') return word('p', {}, word('pPr', {}, word('pBdr', {},
      word('bottom', { val: 'single', sz: 6, color: 'auto' }))))
    return paragraph(block, warnings, lastSection, '', cellAlignment)
  }).join('')

const pageLayout = (page: JSONContent) => ({
  orientation: readPageOrientation(page.attrs?.orientation),
  margins: readPageMargins(page.attrs ?? {}),
})

const sectionProperties = ({ orientation, margins }: ReturnType<typeof pageLayout>) => {
  const { width, height } = pageDimensions(orientation)
  return word('sectPr', {}, word('type', { val: 'nextPage' })
    + word('pgSz', { w: mmToTwips(width), h: mmToTwips(height), orient: orientation })
    + word('pgMar', {
      top: cmToTwips(margins.marginTopCm), right: cmToTwips(margins.marginRightCm),
      bottom: cmToTwips(margins.marginBottomCm), left: cmToTwips(margins.marginLeftCm),
      header: 0, footer: 0, gutter: 0,
    }))
}

const styleDocument = `<w:styles xmlns:w="${wordNamespace}">`
  + word('docDefaults', {}, word('rPrDefault', {}, word('rPr', {}, word('rFonts', {
    ascii: 'Times New Roman', hAnsi: 'Times New Roman', eastAsia: 'SimSun',
  }) + word('sz', { val: 24 })))
  + word('pPrDefault', {}, word('pPr', {}, word('spacing', { before: 0, after: 0 }))))
  + word('style', { type: 'paragraph', styleId: 'Normal', default: 1 }, word('name', { val: 'Normal' }))
  + word('style', { type: 'paragraph', styleId: 'Title' },
    word('name', { val: 'Title' }) + word('basedOn', { val: 'Normal' }) + word('qFormat'))
  + Array.from({ length: 9 }, (_, i) => word('style', { type: 'paragraph', styleId: `Heading${i + 1}` },
    word('name', { val: `heading ${i + 1}` }) + word('basedOn', { val: 'Normal' })
    + word('qFormat') + word('pPr', {}, word('outlineLvl', { val: i })))).join('')
  + word('style', { type: 'paragraph', styleId: sectionBreakStyle },
    word('name', { val: 'DocEditor section break' })
    + word('pPr', {}, word('spacing', { before: 0, after: 0, line: 20, lineRule: 'exact' })))
  + '</w:styles>'

export const writeDocx = (document: JSONContent) => {
  const warnings: DocxWarnings = new Set()
  const sections = blocksOf(document).flatMap(section => {
    const runs: { layout: ReturnType<typeof pageLayout>; blocks: JSONContent[] }[] = []
    for (const page of blocksOf(section)) {
      const layout = pageLayout(page)
      let run = runs.at(-1)
      if (!run || run.layout.orientation !== layout.orientation || !samePageMargins(run.layout.margins, layout.margins)) {
        run = { layout, blocks: [] }
        runs.push(run)
      }
      for (const block of blocksOf(page)) run.blocks.push(block)
    }
    if (section.attrs?.name) warnings.add('自定义节名称')
    return runs
  })
  if (document.attrs?.commentThreads?.length) warnings.add('批注及回复')
  const body = sections.map(({ layout, blocks }, index) => {
    const properties = sectionProperties(layout)
    if (index === sections.length - 1) return (writeBlocks(blocks, warnings) || word('p')) + properties
    const tail = blocks.at(-1)?.type
    if (tail === 'paragraph' || tail === 'heading' || tail === 'codeBlock') {
      return writeBlocks(blocks, warnings, undefined, properties)
    }
    return writeBlocks(blocks, warnings) + word('p', {}, word('pPr', {},
      word('pStyle', { val: sectionBreakStyle }) + properties))
  }).join('')

  const bytes = zipSync({
    '[Content_Types].xml': xmlPart('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
      + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
      + '</Types>'),
    '_rels/.rels': xmlPart(`<Relationships xmlns="${packageRelations}"><Relationship Id="rId1" Type="${officeRelations}/officeDocument" Target="word/document.xml"/></Relationships>`),
    'word/document.xml': xmlPart(`<w:document xmlns:w="${wordNamespace}"><w:body>${body}</w:body></w:document>`),
    'word/_rels/document.xml.rels': xmlPart(`<Relationships xmlns="${packageRelations}"><Relationship Id="rId1" Type="${officeRelations}/styles" Target="styles.xml"/></Relationships>`),
    'word/styles.xml': xmlPart(styleDocument),
  })
  return { file: new Blob([new Uint8Array(bytes)], { type: docxMime }), warnings: [...warnings] }
}
