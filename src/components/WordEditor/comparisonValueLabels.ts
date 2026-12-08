import { Node, type Mark } from '@tiptap/pm/model'
import { horizontalAlignmentLabel } from './alignmentLabels'
import { cellLineLabels, readCellLine } from './cellLines'
import { blockStyleOptions } from './documentHeading'
import type { ChangeDetail } from './documentComparison'
import { readTableBorders, tableBorderEdges, type TableBorderLine } from './tableBorders'
import { tableReportTypeOptions, tableYearOptions } from './tableProperties'

const markLabels: Record<string, string> = {
  bold: '加粗', italic: '斜体', underline: '下划线', strike: '删除线', superscript: '上标',
  subscript: '下标', link: '链接', textStyle: '文字样式', code: '行内代码', highlight: '高亮',
}
const numberingLabels: Record<string, string> = {
  decimal: '阿拉伯数字', chinese: '中文数字', alpha: '英文字母', roman: '罗马数字', circled: '带圈数字',
}
const borderLabels = {
  top: '上边框', right: '右边框', bottom: '下边框', left: '左边框', horizontal: '横向内边框', vertical: '竖向内边框',
}
const borderStyleLabel = ({ style, width }: TableBorderLine) =>
  style === 'solid' ? ['细实线', '中实线', '粗实线', '特粗实线'][width - 1]
    : { dotted: '点线', dashed: '虚线', double: '双实线' }[style]

export const describeComparisonMarks = (marks: readonly Mark[]) => marks.map(mark => {
  if (mark.type.name === 'textStyle' && typeof mark.attrs.fontSize === 'number') return `字号 ${mark.attrs.fontSize} 磅`
  if (mark.type.name === 'link' && typeof mark.attrs.href === 'string') return `链接 ${mark.attrs.href}`
  return markLabels[mark.type.name] ?? '其他文字格式'
}).join('、') || '未设置'

export const comparisonBlockStyleLabel = (value: number | 'paragraph') =>
  blockStyleOptions.find(option => option.value === value)?.label ?? `${Number(value) - 1} 级标题`

const numberText = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4, useGrouping: false })
const withUnit = (value: number, unit: string) => `${numberText.format(value)} ${unit}`
const numberValue = (value: number, key: string) => {
  if (key === 'fontSize') return withUnit(value, '磅')
  if (['marginTopCm', 'marginRightCm', 'marginBottomCm', 'marginLeftCm'].includes(key)) return withUnit(value, '厘米')
  if (['indentLeft', 'indentRight', 'widthCm'].includes(key)) return withUnit(value, '厘米')
  if (key === 'firstLineOffset') return value === 0 ? '无' : `${value < 0 ? '悬挂' : '首行'} ${withUnit(Math.abs(value), '厘米')}`
  if (key === 'height') return withUnit(value, '像素')
  return numberText.format(value)
}

export const comparisonValueLabel = (detail: ChangeDetail, value: unknown): string => {
  if (value instanceof Node) return value.textBetween(0, value.content.size, '\n') || '空白'
  const key = detail.attribute
  if (key === 'textAlign') return horizontalAlignmentLabel(value) || '默认对齐'
  if (key === 'lineSpacing') return typeof value === 'number' ? `多倍行距 ${withUnit(value, '倍')}` : '单倍行距'
  if (key === 'hidden') return value === true ? '隐藏' : '显示'
  if (key === 'pageStartElement') return value === true ? '从页首开始' : '随内容排版'
  if (key === 'paginationGroupId') {
    if (typeof value !== 'string') return '未组合'
    if (typeof detail.before === 'string' && typeof detail.after === 'string') {
      return value === detail.before ? '原组合' : '新组合'
    }
    return '已组合'
  }
  if (key === 'cellLine') {
    const line = readCellLine(value)
    return line ? cellLineLabels[line] : '无划线'
  }
  if (value === undefined || value === null) return '未设置'
  if (!key && typeof value === 'string') return value
  if (key === 'orientation') return value === 'landscape' ? '横向' : '纵向'
  if (key === 'year') return tableYearOptions.find(option => option.value === value)?.label ?? '未设置'
  if (key === 'reportType') return tableReportTypeOptions.find(option => option.value === value)?.label ?? '未设置'
  if (key === 'level' && detail.nodeType === 'heading' && typeof value === 'number') {
    return comparisonBlockStyleLabel(value)
  }
  if (key === 'isNumbered') return value ? '序号表' : '普通表格'
  if (key === 'isHeader') return value ? '表头' : '正文行'
  if (key === 'uppercase') return value ? '大写' : '小写'
  if (key === 'format' && detail.nodeType === 'headingNumber' && typeof value === 'string') {
    return Object.hasOwn(numberingLabels, value) ? numberingLabels[value]! : '编号样式'
  }
  if (key === 'borders') {
    const { lines } = readTableBorders(value)
    return tableBorderEdges.flatMap(edge => {
      const line = lines[edge]
      return line ? [`${borderLabels[edge]} ${borderStyleLabel(line)} ${line.color}`] : []
    }).join('\n') || '无边框'
  }
  if (key && typeof value === 'number' && Number.isFinite(value)) return numberValue(value, key)
  if (typeof value === 'boolean') return value ? '启用' : '关闭'
  if (typeof value === 'string' && [
    'name', 'prefix', 'suffix', 'wrapper', 'language', 'tableName', 'tableNameEn', 'caseviewTableName', 'referenceNo',
  ].includes(key ?? '')) {
    return value || '无'
  }
  return value === detail.before ? '原设置' : '新设置'
}
