import { h } from 'vue'
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import type { TableClipboardAction } from '../WordEditor/tableClipboard'
import ControlLabel from './ControlLabel.vue'
import { buttonHeightStyle } from './buttonHeight'
import { defineWordControl, preserveEditorSelection } from './defineWordControl'
import './controlButton.css'
import './tableIcons.css'
import './tableClipboardButtons.css'

export const NumberedTableButton = defineWordControl('NumberedTableButton', ({ state, editor }, { labelPlacement: placement, buttonHeight }) => h(ElButton, {
  text: true,
  style: buttonHeightStyle(buttonHeight),
  class: ['word-page-setup-button word-table-numbered-button', { 'is-active': state.tableNumbered }],
  disabled: state.tableNumbered === null,
  'aria-label': '序号表',
  title: placement === 'tooltip' ? '序号表' : undefined,
  'aria-pressed': state.tableNumbered === true,
  onMousedown: preserveEditorSelection,
  onClick: () => editor.value?.toggleTableNumbered(),
}, {
  default: () => h(ControlLabel, { label: '序号表', placement }, {
    default: () => h('span', { class: 'word-table-icon word-numbered-table-icon', 'aria-hidden': 'true' }, [
      h('span', { class: 'word-numbered-table-digits' }, [1, 2, 3].map(digit => h('span', String(digit)))),
    ]),
  }),
}))

const clipboardButton = (name: string, action: TableClipboardAction, label: string, icon: string) =>
  defineWordControl(name, ({ state, editor }, { labelPlacement: placement, buttonHeight }) => {
    const disabledReason = action === 'paste' ? state.tablePasteDisabledReason
      : state.tableNumbered === null ? '请将光标放在要操作的表格内' : null
    return h('span', { title: disabledReason ?? (placement === 'tooltip' ? label : undefined) }, [h(ElButton, {
      text: true,
      style: buttonHeightStyle(buttonHeight),
      class: 'word-table-clipboard-button',
      'aria-label': label,
      disabled: Boolean(disabledReason),
      onMousedown: preserveEditorSelection,
      onClick: () => editor.value?.runTableClipboardAction(action),
    }, {
      default: () => h(ControlLabel, { label, placement }, {
        default: () => h('svg', { viewBox: '0 0 20 20', 'aria-hidden': 'true' }, [h('path', { d: icon })]),
      }),
    })])
  })

export const CopyTableButton = clipboardButton(
  'CopyTableButton', 'copy', '复制表格', 'M5 11H3V3h8v2m-4 2h10v10H7zM7 11h10m-6-4v10',
)
export const CutTableButton = clipboardButton(
  'CutTableButton', 'cut', '剪切表格', 'M8 8 16 16M8 12l8-8M6 9a2 2 0 1 1 0-4 2 2 0 0 1 0 4Zm0 6a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z',
)
export const PasteTableButton = clipboardButton(
  'PasteTableButton', 'paste', '粘贴表格', 'M6 5H4v12h6m2-12h2v2M6 3h6v4H6zm4 6h7v8h-7zm0 4h7m-3.5-4v8',
)
