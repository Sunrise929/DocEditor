export const tableYearOptions = [
  { label: '今年', value: 'currentYear' },
  { label: '去年', value: 'lastYear' },
  { label: '前年', value: 'beforeLastYear' },
] as const

export const tableReportTypeOptions = [
  { label: '本集团', value: 'group' },
  { label: '本公司', value: 'company' },
] as const

export type TableProperties = {
  tableName: string
  tableNameEn: string
  caseviewTableName: string
  year: typeof tableYearOptions[number]['value'] | null
  reportType: typeof tableReportTypeOptions[number]['value'] | null
  referenceNo: string
  keepOriginalDataUnits: boolean
  decrease: boolean
  autoDeleteEmptyColumns: boolean
}

export const tablePropertyLabels = {
  tableName: '表名（中文）',
  tableNameEn: '表名（英文）',
  caseviewTableName: 'Caseview表名（中文）',
  year: '年份',
  reportType: '报告类型',
  referenceNo: '底稿索引号',
  keepOriginalDataUnits: '保持原数据单位',
  decrease: '减值',
  autoDeleteEmptyColumns: '是否自动删除空列',
} satisfies Record<keyof TableProperties, string>

export const defaultTableProperties: Readonly<TableProperties> = {
  tableName: '',
  tableNameEn: '',
  caseviewTableName: '',
  year: null,
  reportType: null,
  referenceNo: '',
  keepOriginalDataUnits: false,
  decrease: false,
  autoDeleteEmptyColumns: false,
}

export const tablePropertyAttributes = Object.fromEntries(
  Object.entries(defaultTableProperties).map(([key, value]) => [key, { default: value, rendered: false }]),
)

export const MAX_TABLE_NAME_LENGTH = 20
const graphemes = new Intl.Segmenter('zh', { granularity: 'grapheme' })
export const countTableNameCharacters = (value: string) => Array.from(graphemes.segment(value)).length

const readText = (value: unknown) => typeof value === 'string' ? value : ''

export const readTableProperties = (attrs: Record<string, unknown>): TableProperties => ({
  tableName: readText(attrs.tableName),
  tableNameEn: readText(attrs.tableNameEn),
  caseviewTableName: readText(attrs.caseviewTableName),
  year: tableYearOptions.find(option => option.value === attrs.year)?.value ?? null,
  reportType: tableReportTypeOptions.find(option => option.value === attrs.reportType)?.value ?? null,
  referenceNo: readText(attrs.referenceNo),
  keepOriginalDataUnits: attrs.keepOriginalDataUnits === true,
  decrease: attrs.decrease === true,
  autoDeleteEmptyColumns: attrs.autoDeleteEmptyColumns === true,
})
