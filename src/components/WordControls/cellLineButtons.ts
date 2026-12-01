import { h, type VNode } from 'vue'
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import { cellLineImages, type CellLine } from '../WordEditor/cellLines'
import type { ControlLabelPlacement } from './controlLabelPlacement'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './cellLineButtons.css'

const withTooltip = (label: string, placement: ControlLabelPlacement, button: () => VNode) =>
  h(ElTooltip, {
    content: label, disabled: placement !== 'tooltip', placement: 'top', popperClass: 'word-cell-line-tooltip', showAfter: 200, enterable: false,
  }, { default: () => h('span', { class: 'word-cell-line-control' }, [button()]) })

const lineButton = (name: string, line: CellLine | null, label: string) =>
  defineWordControl(name, ({ state, editor }, { labelPlacement: placement, buttonHeight }) => withTooltip(label, placement, () => h(ElButton, {
    text: true,
    style: buttonHeightStyle(buttonHeight),
    size: 'small',
    class: 'word-cell-line-button word-compact-control',
    'aria-label': label,
    'aria-pressed': line ? state.tableCellLine.line === line : undefined,
    disabled: line ? !state.tableCellLine.available : !state.tableCellLine.canRemove,
    onMousedown: preserveEditorSelection,
    onClick: () => editor.value?.setTableCellLine(line),
  }, {
    default: () => h(ControlLabel, { label, placement }, {
      default: () => h('span', {
        class: ['word-cell-line-icon', !line && 'word-cell-line-remove-icon has-remove-mark'],
        style: line ? { backgroundImage: cellLineImages[line] } : undefined,
        'aria-hidden': 'true',
      }),
    }),
  })))

export const CellLowerLineButton = lineButton('CellLowerLineButton', 'lower', '下划线')
export const CellUpperLineButton = lineButton('CellUpperLineButton', 'upper', '上实线')
export const CellDashedLineButton = lineButton('CellDashedLineButton', 'dashed', '虚线')
export const CellDashSolidLineButton = lineButton('CellDashSolidLineButton', 'dashSolid', '虚实线')
export const CellDiagonalLineButton = lineButton('CellDiagonalLineButton', 'diagonal', '斜线')
export const CellDoubleLineButton = lineButton('CellDoubleLineButton', 'double', '双实线')
export const RemoveCellLineButton = lineButton('RemoveCellLineButton', null, '删除线')

export const cellLineButtons = [
  CellLowerLineButton, CellUpperLineButton, CellDashedLineButton, CellDashSolidLineButton,
  CellDiagonalLineButton, CellDoubleLineButton, RemoveCellLineButton,
]

export const ToggleGridlinesButton = defineWordControl('ToggleGridlinesButton', ({ state }, { labelPlacement: placement, buttonHeight }) => {
  const label = state.showTableGridlines ? '隐藏网格线' : '显示网格线'
  return withTooltip(label, placement, () => h(ElButton, {
    text: true,
    style: buttonHeightStyle(buttonHeight),
    size: 'small',
    class: 'word-cell-line-button word-compact-control word-table-gridline-toggle',
    'aria-label': label,
    'aria-pressed': state.showTableGridlines,
    onMousedown: preserveEditorSelection,
    onClick: () => { state.showTableGridlines = !state.showTableGridlines },
  }, {
    default: () => h(ControlLabel, { label, placement }, {
      default: () => h('span', {
        class: ['word-cell-line-icon word-gridline-icon', { 'has-remove-mark': state.showTableGridlines }],
        'aria-hidden': 'true',
      }),
    }),
  }))
})
