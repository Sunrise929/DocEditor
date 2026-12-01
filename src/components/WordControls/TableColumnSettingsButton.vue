<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { ref, shallowRef } from 'vue'
import TableColumnSettingsDialog from '../WordEditor/TableColumnSettingsDialog.vue'
import type { TableColumnLayout } from '../WordEditor/tableColumnLayout'
import { useWordControls, type WordEditorApi } from './wordControlsContext'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './tableIcons.css'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const dialog = ref<InstanceType<typeof TableColumnSettingsDialog> | null>(null)
const request = shallowRef<ReturnType<WordEditorApi['prepareTableColumnSettings']>>()

const open = () => {
  request.value = editor.value?.prepareTableColumnSettings()
  if (request.value) dialog.value?.show(request.value.settings)
}

const apply = (layout: TableColumnLayout) => request.value?.apply(layout) ?? false
const close = () => {
  request.value = undefined
  editor.value?.focusEditor()
}
</script>

<template>
  <ElButton
    text
    class="word-control-button word-table-column-settings-button"
    :style="buttonHeightStyle(buttonHeight)"
    :disabled="state.tableNumbered === null"
    aria-haspopup="dialog"
    @mousedown.prevent
    @click="open"
    aria-label="列宽与缩进"
    :title="labelPlacement === 'tooltip' ? '列宽与缩进' : undefined"
  >
    <ControlLabel label="列宽与缩进" :placement="labelPlacement">
      <template #icon>
        <span class="word-table-column-settings-icon" aria-hidden="true">↔</span>
      </template>
    </ControlLabel>
  </ElButton>
  <TableColumnSettingsDialog ref="dialog" :apply="apply" @closed="close" />
</template>
