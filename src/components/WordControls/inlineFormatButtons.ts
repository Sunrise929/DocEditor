import { h } from 'vue'
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import type { InlineFormat } from '../WordEditor/inlineFormatting'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './inlineFormatButtons.css'

const formatButton = (name: string, format: InlineFormat, label: string, symbol: string) =>
  defineWordControl(name, ({ editor, state }, { labelPlacement: placement, buttonHeight }) => h(ElButton, {
    text: true,
    style: buttonHeightStyle(buttonHeight),
    class: ['word-inline-format word-compact-control', 'is-' + format],
    'aria-label': label,
    'aria-pressed': state.inlineFormats[format],
    title: placement === 'tooltip' ? label : undefined,
    onMousedown: preserveEditorSelection,
    onClick: () => editor.value?.toggleInlineFormat(format),
  }, {
    default: () => h(ControlLabel, { label, placement }, {
      default: () => h('span', { class: 'word-inline-format-icon', 'aria-hidden': 'true' }, symbol),
    }),
  }))

export const BoldButton = formatButton('BoldButton', 'bold', '加粗', 'B')
export const ItalicButton = formatButton('ItalicButton', 'italic', '斜体', 'I')
export const UnderlineButton = formatButton('UnderlineButton', 'underline', '下划线', 'U')
export const SuperscriptButton = formatButton('SuperscriptButton', 'superscript', '上标', 'x²')
export const SubscriptButton = formatButton('SubscriptButton', 'subscript', '下标', 'x₂')

export const inlineFormatButtons = [BoldButton, ItalicButton, UnderlineButton, SuperscriptButton, SubscriptButton]
