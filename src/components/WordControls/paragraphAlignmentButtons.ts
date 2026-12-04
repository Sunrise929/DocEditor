import { h } from 'vue'
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import { horizontalAlignmentLabels } from '../WordEditor/alignmentLabels'
import type { ParagraphAlignment } from '../WordEditor/paragraphAlignment'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './paragraphAlignmentButtons.css'

const alignmentButton = (name: string, alignment: ParagraphAlignment) => {
  const label = horizontalAlignmentLabels[alignment]
  return defineWordControl(name, ({ state, editor }, { labelPlacement: placement, buttonHeight }) => h(ElTooltip, {
    content: label, disabled: placement !== 'tooltip', placement: 'top', showAfter: 200, enterable: false,
  }, {
    default: () => h('span', [h(ElButton, {
      text: true,
      style: buttonHeightStyle(buttonHeight),
      class: 'word-control-button',
      'aria-label': label,
      'aria-pressed': state.paragraphAlignment.alignment === alignment,
      disabled: !state.paragraphAlignment.available,
      onMousedown: preserveEditorSelection,
      onClick: () => editor.value?.setParagraphAlignment(alignment),
    }, {
      default: () => h(ControlLabel, { label, placement }, {
        icon: () => h('span', {
          class: ['word-paragraph-alignment-icon', 'is-' + alignment], 'aria-hidden': 'true',
        }, Array.from({ length: 4 }, () => h('span'))),
      }),
    })]),
  }))
}

export const ParagraphAlignLeftButton = alignmentButton('ParagraphAlignLeftButton', 'left')
export const ParagraphAlignCenterButton = alignmentButton('ParagraphAlignCenterButton', 'center')
export const ParagraphAlignRightButton = alignmentButton('ParagraphAlignRightButton', 'right')
export const ParagraphAlignJustifyButton = alignmentButton('ParagraphAlignJustifyButton', 'justify')

export const paragraphAlignmentButtons = [
  ParagraphAlignLeftButton, ParagraphAlignCenterButton, ParagraphAlignRightButton, ParagraphAlignJustifyButton,
]
