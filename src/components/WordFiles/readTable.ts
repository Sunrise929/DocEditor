import type { JSONContent } from '@tiptap/core'
import { readTableBorders, tableBorderEdges, type TableBorders, type TableBorderEdge, type TableBorderStyle } from '../WordEditor/tableBorders'
import type { createParagraphReader, readStyles } from './readParagraph'
import { attr, child, children, numberAttr, on, twipsToCm, type DocxWarnings } from './wordXml'

const maxColumns = 63
const alignments = ['top', 'center', 'bottom']
const wordEdges: Record<TableBorderEdge, string> = {
  top: 'top', bottom: 'bottom', left: 'left', right: 'right', horizontal: 'insideH', vertical: 'insideV',
}
const borderStyles: Record<string, TableBorderStyle> = {
  single: 'solid', thick: 'solid', dotted: 'dotted', dashed: 'dashed', dashSmallGap: 'dashed', double: 'double',
}

const blankCell = (): JSONContent => ({ type: 'tableCell', content: [{ type: 'paragraph' }] })

const readBorders = (sources: (Element | undefined)[], warnings: DocxWarnings) => {
  const lines: TableBorders['lines'] = {}
  const borders = sources.map(source => child(source, 'tblBorders'))
  for (const edge of tableBorderEdges) {
    const name = wordEdges[edge]
    const edgeOverride = edge === 'left' ? 'start' : edge === 'right' ? 'end' : name
    const border = borders.map(node => child(node, edgeOverride) ?? child(node, name)).find(Boolean)
    const value = attr(border)
    if (!value || value === 'nil' || value === 'none') continue
    const style = borderStyles[value]
    if (!style) {
      warnings.add('部分表格边框样式')
      continue
    }
    const width = Math.min(4, Math.max(1, Math.round((numberAttr(border, 'sz') ?? 6) / 6)))
    const color = attr(border, 'color')
    lines[edge] = { style, width, color: color && /^[\da-f]{6}$/i.test(color) ? `#${color}` : '#000000' }
  }
  return readTableBorders({ lines })
}

const widthInTwips = (element?: Element) =>
  attr(element, 'type') === 'dxa' ? Math.max(0, numberAttr(element, 'w') ?? 0) : 0

export const readTable = (
  table: Element,
  styles: ReturnType<typeof readStyles>,
  readParagraph: ReturnType<typeof createParagraphReader>,
  pageWidthCm: number,
  warnings: DocxWarnings,
): JSONContent => {
  const tableProperties = child(table, 'tblPr')
  const styleId = attr(child(tableProperties, 'tblStyle')) ?? styles.defaultTableStyle
  const sources = [tableProperties, ...styles.chain(styleId).map(style => child(style, 'tblPr'))]
  const indentLeft = twipsToCm(widthInTwips(sources.map(node => child(node, 'tblInd')).find(Boolean)))
  const grid = children(child(table, 'tblGrid'), 'gridCol')
    .map(column => twipsToCm(Math.max(0, numberAttr(column, 'w') ?? 0)))
  let width = grid.length
  let previousMerges = new Map<number, JSONContent>()
  const rows = children(table, 'tr').map(row => {
    const rowProperties = child(row, 'trPr')
    let column = Math.max(0, numberAttr(child(rowProperties, 'gridBefore')) ?? 0)
    const cells = new Map<number, { node: JSONContent; continuation: boolean }>()
    const merges = new Map<number, JSONContent>()
    for (const item of children(row, 'tc')) {
      const properties = child(item, 'tcPr')
      const colspan = Math.max(1, numberAttr(child(properties, 'gridSpan')) ?? 1)
      if (column + colspan > maxColumns) throw new Error('此 Word 表格的列数超出当前可导入范围。')
      const verticalMerge = child(properties, 'vMerge')
      const parent = verticalMerge && attr(verticalMerge) !== 'restart' ? previousMerges.get(column) : undefined
      if (parent?.attrs?.colspan === colspan) {
        parent.attrs.rowspan += 1
        cells.set(column, { node: parent, continuation: true })
        merges.set(column, parent)
      } else {
        const content: JSONContent[] = []
        const readCellContent = (block: Element) => {
          if (block.localName === 'p') {
            const { node } = readParagraph(block)
            content.push(node)
          } else if (['tbl', 'sdt', 'sdtContent', 'tr', 'tc', 'customXml'].includes(block.localName)) {
            if (block.localName === 'tbl') warnings.add('嵌套表格（保留其中的文字）')
            children(block).forEach(readCellContent)
          }
        }
        children(item).forEach(readCellContent)
        const alignment = attr(child(properties, 'vAlign'))
        const verticalAlign = alignment && alignments.includes(alignment)
          ? alignment === 'center' ? 'middle' : alignment : null
        const borders = child(properties, 'tcBorders')
        const diagonal = child(borders, 'tr2bl')
        const cellLine = diagonal && !['none', 'nil'].includes(attr(diagonal) ?? '') && !content.some(block => block.content?.length) ? 'diagonal' : null
        if (children(borders).some(edge => edge.localName !== 'tr2bl' || !cellLine)) warnings.add('单元格专有边框')
        const node: JSONContent = {
          type: 'tableCell',
          attrs: { colspan, rowspan: 1, verticalAlign, cellLine },
          content: content.length ? content : blankCell().content,
        }
        if (cellLine) node.content = blankCell().content
        cells.set(column, { node, continuation: false })
        if (verticalMerge && attr(verticalMerge) === 'restart') merges.set(column, node)
      }
      const cellWidth = twipsToCm(widthInTwips(child(properties, 'tcW')))
      if (cellWidth > 0) {
        for (let offset = 0; offset < colspan; offset++) if (!grid[column + offset]) grid[column + offset] = cellWidth / colspan
      }
      column += colspan
    }
    previousMerges = merges
    width = Math.max(width, column + Math.max(0, numberAttr(child(rowProperties, 'gridAfter')) ?? 0))
    const height = numberAttr(child(rowProperties, 'trHeight'))
    return {
      cells,
      attrs: { isHeader: on(child(rowProperties, 'tblHeader')), height: height && height > 0 ? height / 15 : null },
    }
  })
  if (width > maxColumns) throw new Error('此 Word 表格的列数超出当前可导入范围。')
  if (!rows.length || !width) return { type: 'paragraph' }

  const preferredWidth = sources.map(source => child(source, 'tblW')).find(Boolean)
  const preferredPercent = attr(preferredWidth, 'type') === 'pct' ? (numberAttr(preferredWidth, 'w') ?? 0) / 5000 : 0
  const total = twipsToCm(widthInTwips(preferredWidth))
    || (preferredPercent ? preferredPercent * pageWidthCm : pageWidthCm - indentLeft)
  const missing = Array.from({ length: width }, (_, column) => !grid[column]).filter(Boolean).length
  const fallback = Math.max(0.01, (total - grid.reduce((sum, value) => sum + value, 0)) / Math.max(1, missing))
  const widths = Array.from({ length: width }, (_, column) => grid[column] || fallback)
  return {
    type: 'table',
    attrs: { indentLeft, borders: readBorders(sources, warnings) },
    content: rows.map(({ cells, attrs }) => {
      const content: JSONContent[] = []
      for (let column = 0; column < width;) {
        const slot = cells.get(column)
        const node = slot?.node ?? blankCell()
        const span = node.attrs?.colspan ?? 1
        if (!slot?.continuation) {
          node.attrs = { ...node.attrs, colwidth: widths.slice(column, column + span) }
          content.push(node)
        }
        column += span
      }
      return { type: 'tableRow', attrs, content }
    }),
  }
}
