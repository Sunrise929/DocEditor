import { h } from 'vue'
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import type { TableCellAlignment } from '../WordEditor/documentTable'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './cellAlignmentButtons.css'

const verticalLabels = { top: '靠上', middle: '中部', bottom: '靠下' }
const horizontalLabels = { left: '左对齐', center: '居中对齐', right: '右对齐' }
const verticalPosition = { top: 'start', middle: 'center', bottom: 'end' }
const horizontalPosition = { left: 'start', center: 'center', right: 'end' }

const alignmentButton = (
  name: string, verticalAlign: TableCellAlignment['verticalAlign'], textAlign: TableCellAlignment['textAlign'],
) => {
  const label = verticalLabels[verticalAlign] + horizontalLabels[textAlign]
  const style = { alignContent: verticalPosition[verticalAlign], justifyItems: horizontalPosition[textAlign] }
  return defineWordControl(name, ({ state, editor }, { labelPlacement: placement, buttonHeight }) => h(ElButton, {
    text: true,
    style: buttonHeightStyle(buttonHeight),
    class: 'word-cell-alignment-button word-compact-control',
    'aria-label': label,
    title: placement === 'tooltip' ? label : undefined,
    'aria-pressed': state.tableCellAlignment.alignment?.textAlign === textAlign
      && state.tableCellAlignment.alignment?.verticalAlign === verticalAlign,
    disabled: !state.tableCellAlignment.available,
    onMousedown: preserveEditorSelection,
    onClick: () => editor.value?.alignTableCells({ verticalAlign, textAlign }),
  }, {
    default: () => h(ControlLabel, { label, placement }, {
      default: () => h('span', {
        class: 'word-cell-alignment-icon', style, 'aria-hidden': 'true',
      }, Array.from({ length: 3 }, () => h('span'))),
    }),
  }))
}

export const CellAlignTopLeftButton = alignmentButton('CellAlignTopLeftButton', 'top', 'left')
export const CellAlignTopCenterButton = alignmentButton('CellAlignTopCenterButton', 'top', 'center')
export const CellAlignTopRightButton = alignmentButton('CellAlignTopRightButton', 'top', 'right')
export const CellAlignMiddleLeftButton = alignmentButton('CellAlignMiddleLeftButton', 'middle', 'left')
export const CellAlignMiddleCenterButton = alignmentButton('CellAlignMiddleCenterButton', 'middle', 'center')
export const CellAlignMiddleRightButton = alignmentButton('CellAlignMiddleRightButton', 'middle', 'right')
export const CellAlignBottomLeftButton = alignmentButton('CellAlignBottomLeftButton', 'bottom', 'left')
export const CellAlignBottomCenterButton = alignmentButton('CellAlignBottomCenterButton', 'bottom', 'center')
export const CellAlignBottomRightButton = alignmentButton('CellAlignBottomRightButton', 'bottom', 'right')

export const cellAlignmentButtons = [
  CellAlignTopLeftButton, CellAlignTopCenterButton, CellAlignTopRightButton,
  CellAlignMiddleLeftButton, CellAlignMiddleCenterButton, CellAlignMiddleRightButton,
  CellAlignBottomLeftButton, CellAlignBottomCenterButton, CellAlignBottomRightButton,
]

export const ToggleCellAlignmentButton = defineWordControl('ToggleCellAlignmentButton', ({ state }, { labelPlacement: placement, buttonHeight }) => {
  const label = state.showCellAlignment ? '隐藏单元格对齐方式' : '显示单元格对齐方式'
  return h(ElTooltip, {
    content: label, disabled: placement !== 'tooltip', placement: 'top', showAfter: 200, enterable: false,
  }, {
    default: () => h('span', { class: 'word-cell-alignment-display-control' }, [h(ElButton, {
      text: true,
      style: buttonHeightStyle(buttonHeight),
      class: 'word-cell-alignment-display-button word-compact-control',
      'aria-label': '显示单元格对齐方式',
      'aria-pressed': state.showCellAlignment,
      onMousedown: preserveEditorSelection,
      onClick: () => { state.showCellAlignment = !state.showCellAlignment },
    }, {
      default: () => h(ControlLabel, { label, placement }, {
        default: () => h('span', { class: 'word-cell-alignment-display-icon', 'aria-hidden': 'true' }),
      }),
    })]),
  })
})
