import type { Component } from 'vue'
import type { ControlLabelPlacement } from './controlLabelPlacement'
import {
  BlockStyleControl, FontSizeControl, BoldButton, ItalicButton, UnderlineButton, SuperscriptButton, SubscriptButton,
  ParagraphAlignLeftButton, ParagraphAlignCenterButton, ParagraphAlignRightButton, ParagraphAlignJustifyButton,
  InsertTableButton, NumberedTableButton, TableColumnSettingsButton, TableBordersButton, TablePropertiesButton,
  SplitTableButton, MergeTableButton, CopyTableButton, CutTableButton, PasteTableButton,
  CellAlignTopLeftButton, CellAlignTopCenterButton, CellAlignTopRightButton,
  CellAlignMiddleLeftButton, CellAlignMiddleCenterButton, CellAlignMiddleRightButton,
  CellAlignBottomLeftButton, CellAlignBottomCenterButton, CellAlignBottomRightButton, ToggleCellAlignmentButton,
  CellLowerLineButton, CellUpperLineButton, CellDashedLineButton, CellDashSolidLineButton,
  CellDiagonalLineButton, CellDoubleLineButton, RemoveCellLineButton, ToggleGridlinesButton,
  RulerToggleButton, PageMarginsButton, PageOrientationButton, SectionMenuButton, DocumentComparisonButton,
  HeadingNumberHighlightButton, ParagraphMarksToggleButton, PaginationGroupsToggleButton, PageStartElementButton,
  ParagraphPropertiesButton,
} from './index'

type RibbonAbilityConfig = {
  id: string
  label: string
  component: Component
  multiRowLabelPlacement?: ControlLabelPlacement
  tooltipColumns?: { span: number; referenceSpan: number }
  iconText?: string
}

// Register new toolbar controls here so they appear in both the 能力 tab and the custom-area picker.
export const ribbonAbilities = [
  { id: 'block-style', label: '段落样式', component: BlockStyleControl, multiRowLabelPlacement: 'tooltip', tooltipColumns: { span: 4, referenceSpan: 3 }, iconText: '¶' },
  { id: 'font-size', label: '字号', component: FontSizeControl, multiRowLabelPlacement: 'tooltip', tooltipColumns: { span: 3, referenceSpan: 2 }, iconText: 'A↕' },
  { id: 'bold', label: '加粗', component: BoldButton },
  { id: 'italic', label: '斜体', component: ItalicButton },
  { id: 'underline', label: '下划线', component: UnderlineButton },
  { id: 'superscript', label: '上标', component: SuperscriptButton },
  { id: 'subscript', label: '下标', component: SubscriptButton },
  { id: 'align-left', label: '左对齐', component: ParagraphAlignLeftButton },
  { id: 'align-center', label: '居中对齐', component: ParagraphAlignCenterButton },
  { id: 'align-right', label: '右对齐', component: ParagraphAlignRightButton },
  { id: 'align-justify', label: '两端对齐', component: ParagraphAlignJustifyButton },
  { id: 'paragraph-properties', label: '段落属性', component: ParagraphPropertiesButton },
  { id: 'insert-table', label: '插入表格', component: InsertTableButton },
  { id: 'table-properties', label: '表格属性', component: TablePropertiesButton },
  { id: 'numbered-table', label: '序号表', component: NumberedTableButton },
  { id: 'table-columns', label: '列宽与缩进', component: TableColumnSettingsButton },
  { id: 'table-borders', label: '表格边框', component: TableBordersButton },
  { id: 'split-table', label: '拆分表格', component: SplitTableButton },
  { id: 'merge-table', label: '合并表格', component: MergeTableButton },
  { id: 'copy-table', label: '复制表格', component: CopyTableButton },
  { id: 'cut-table', label: '剪切表格', component: CutTableButton },
  { id: 'paste-table', label: '粘贴表格', component: PasteTableButton },
  { id: 'cell-align-top-left', label: '靠上左对齐', component: CellAlignTopLeftButton },
  { id: 'cell-align-top-center', label: '靠上居中对齐', component: CellAlignTopCenterButton },
  { id: 'cell-align-top-right', label: '靠上右对齐', component: CellAlignTopRightButton },
  { id: 'cell-align-middle-left', label: '中部左对齐', component: CellAlignMiddleLeftButton },
  { id: 'cell-align-middle-center', label: '中部居中对齐', component: CellAlignMiddleCenterButton },
  { id: 'cell-align-middle-right', label: '中部右对齐', component: CellAlignMiddleRightButton },
  { id: 'cell-align-bottom-left', label: '靠下左对齐', component: CellAlignBottomLeftButton },
  { id: 'cell-align-bottom-center', label: '靠下居中对齐', component: CellAlignBottomCenterButton },
  { id: 'cell-align-bottom-right', label: '靠下右对齐', component: CellAlignBottomRightButton },
  { id: 'cell-alignment-display', label: '显示/隐藏单元格对齐方式', component: ToggleCellAlignmentButton },
  { id: 'cell-lower-line', label: '单元格下划线', component: CellLowerLineButton },
  { id: 'cell-upper-line', label: '上实线', component: CellUpperLineButton },
  { id: 'cell-dashed-line', label: '虚线', component: CellDashedLineButton },
  { id: 'cell-dash-solid-line', label: '虚实线', component: CellDashSolidLineButton },
  { id: 'cell-diagonal-line', label: '斜线', component: CellDiagonalLineButton },
  { id: 'cell-double-line', label: '双实线', component: CellDoubleLineButton },
  { id: 'remove-cell-line', label: '删除线', component: RemoveCellLineButton },
  { id: 'gridlines', label: '显示/隐藏网格线', component: ToggleGridlinesButton },
  { id: 'ruler', label: '标尺', component: RulerToggleButton },
  { id: 'page-margins', label: '页边距', component: PageMarginsButton },
  { id: 'page-orientation', label: '纸张方向', component: PageOrientationButton },
  { id: 'sections', label: '分节', component: SectionMenuButton },
  { id: 'document-comparison', label: '变动比对', component: DocumentComparisonButton },
  { id: 'highlight-heading-numbers', label: '高亮标题序号', component: HeadingNumberHighlightButton },
  { id: 'paragraph-marks', label: '显示/隐藏段落标记', component: ParagraphMarksToggleButton },
  { id: 'pagination-groups', label: '显示/隐藏组合', component: PaginationGroupsToggleButton },
  { id: 'page-start-element', label: '页首节点', component: PageStartElementButton },
] as const satisfies readonly RibbonAbilityConfig[]

export type RibbonAbilityId = (typeof ribbonAbilities)[number]['id']
export type RibbonAbility = RibbonAbilityConfig & { id: RibbonAbilityId }

const abilitiesById = new Map<string, RibbonAbility>(ribbonAbilities.map(ability => [ability.id, ability]))

export const isRibbonAbilityId = (value: unknown): value is RibbonAbilityId =>
  typeof value === 'string' && abilitiesById.has(value)

export const getRibbonAbility = (id: RibbonAbilityId) => abilitiesById.get(id)

export const resolveRibbonAbilities = (ids: readonly RibbonAbilityId[]): RibbonAbility[] =>
  ids.flatMap(id => {
    const ability = getRibbonAbility(id)
    return ability ? [ability] : []
  })
