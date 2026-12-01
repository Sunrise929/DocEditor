import { h } from 'vue'
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import type { ParagraphAlignment } from '../WordEditor/paragraphAlignment'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './paragraphAlignmentButtons.css'

const alignmentButton = (name: string, alignment: ParagraphAlignment, label: string) =>
  defineWordControl(name, ({ state, editor }, { labelPlacement: placement, buttonHeight }) => h(ElTooltip, {
    content: label, disabled: placement !== 'tooltip', placement: 'top', showAfter: 200, enterable: false,
  }, {
    default: () => h('span', [h(ElButton, {
      text: true,
      style: buttonHeightStyle(buttonHeight),
      class: 'word-paragraph-alignment-button word-compact-control',
      'aria-label': label,
      'aria-pressed': state.paragraphAlignment.alignment === alignment,
      disabled: !state.paragraphAlignment.available,
      onMousedown: preserveEditorSelection,
      onClick: () => editor.value?.setParagraphAlignment(alignment),
    }, {
      default: () => h(ControlLabel, { label, placement }, {
        default: () => h('span', {
          class: ['word-paragraph-alignment-icon', 'is-' + alignment], 'aria-hidden': 'true',
        }, Array.from({ length: 4 }, () => h('span'))),
      }),
    })]),
  }))

export const ParagraphAlignLeftButton = alignmentButton('ParagraphAlignLeftButton', 'left', '左对齐')
export const ParagraphAlignCenterButton = alignmentButton('ParagraphAlignCenterButton', 'center', '居中对齐')
export const ParagraphAlignRightButton = alignmentButton('ParagraphAlignRightButton', 'right', '右对齐')
export const ParagraphAlignJustifyButton = alignmentButton('ParagraphAlignJustifyButton', 'justify', '两端对齐')

export const paragraphAlignmentButtons = [
  ParagraphAlignLeftButton, ParagraphAlignCenterButton, ParagraphAlignRightButton, ParagraphAlignJustifyButton,
]
