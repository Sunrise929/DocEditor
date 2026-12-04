import { h, type VNode } from 'vue'
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import { cellLineImages, cellLineLabels, type CellLine } from '../WordEditor/cellLines'
import type { ControlLabelPlacement } from './controlLabelPlacement'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './cellLineButtons.css'

const withTooltip = (label: string, placement: ControlLabelPlacement, button: () => VNode) =>
  h(ElTooltip, {
    content: label, disabled: placement !== 'tooltip', placement: 'top', popperClass: 'word-cell-line-tooltip', showAfter: 200, enterable: false,
  }, { default: () => h('span', { class: 'word-cell-line-control' }, [button()]) })

const lineButton = (name: string, line: CellLine | null) => {
  const label = line ? cellLineLabels[line] : '删除线'
  return defineWordControl(name, ({ state, editor }, { labelPlacement: placement, buttonHeight }) => withTooltip(label, placement, () => h(ElButton, {
    text: true,
    style: buttonHeightStyle(buttonHeight),
    class: 'word-control-button',
    'aria-label': label,
    'aria-pressed': line ? state.tableCellLine.line === line : undefined,
    disabled: line ? !state.tableCellLine.available : !state.tableCellLine.canRemove,
    onMousedown: preserveEditorSelection,
    onClick: () => editor.value?.setTableCellLine(line),
  }, {
    default: () => h(ControlLabel, { label, placement }, {
      icon: () => h('span', {
        class: ['word-cell-line-icon', !line && 'word-cell-line-remove-icon has-remove-mark'],
        style: line ? { backgroundImage: cellLineImages[line] } : undefined,
        'aria-hidden': 'true',
      }),
    }),
  })))
}

export const CellLowerLineButton = lineButton('CellLowerLineButton', 'lower')
export const CellUpperLineButton = lineButton('CellUpperLineButton', 'upper')
export const CellDashedLineButton = lineButton('CellDashedLineButton', 'dashed')
export const CellDashSolidLineButton = lineButton('CellDashSolidLineButton', 'dashSolid')
export const CellDiagonalLineButton = lineButton('CellDiagonalLineButton', 'diagonal')
export const CellDoubleLineButton = lineButton('CellDoubleLineButton', 'double')
export const RemoveCellLineButton = lineButton('RemoveCellLineButton', null)

export const cellLineButtons = [
  CellLowerLineButton, CellUpperLineButton, CellDashedLineButton, CellDashSolidLineButton,
  CellDiagonalLineButton, CellDoubleLineButton, RemoveCellLineButton,
]

export const ToggleGridlinesButton = defineWordControl('ToggleGridlinesButton', ({ state }, { labelPlacement: placement, buttonHeight }) => {
  const label = state.showTableGridlines ? '隐藏网格线' : '显示网格线'
  return withTooltip(label, placement, () => h(ElButton, {
    text: true,
    style: buttonHeightStyle(buttonHeight),
    class: 'word-control-button',
    'aria-label': label,
    'aria-pressed': state.showTableGridlines,
    onMousedown: preserveEditorSelection,
    onClick: () => { state.showTableGridlines = !state.showTableGridlines },
  }, {
    default: () => h(ControlLabel, { label, placement }, {
      icon: () => h('span', {
        class: ['word-cell-line-icon word-gridline-icon', { 'has-remove-mark': state.showTableGridlines }],
        'aria-hidden': 'true',
      }),
    }),
  }))
})
