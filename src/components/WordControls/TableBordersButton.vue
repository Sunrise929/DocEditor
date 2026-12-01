<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { ref, shallowRef } from 'vue'
import TableBordersDialog from '../WordEditor/TableBordersDialog.vue'
import type { TableBorders } from '../WordEditor/tableBorders'
import { useWordControls, type WordEditorApi } from './wordControlsContext'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const dialog = ref<InstanceType<typeof TableBordersDialog> | null>(null)
const request = shallowRef<ReturnType<WordEditorApi['prepareTableBorders']>>()

const open = () => {
  request.value = editor.value?.prepareTableBorders()
  if (request.value) dialog.value?.show(request.value.initial)
}

const apply = (borders: TableBorders) => request.value?.apply(borders) ?? false
const close = () => {
  request.value = undefined
  editor.value?.focusEditor()
}
</script>

<template>
  <ElButton
    text
    class="word-control-button word-table-border-button"
    :style="buttonHeightStyle(buttonHeight)"
    :disabled="state.tableNumbered === null"
    aria-haspopup="dialog"
    @mousedown.prevent
    @click="open"
    aria-label="表格边框"
    :title="labelPlacement === 'tooltip' ? '表格边框' : undefined"
  >
    <ControlLabel label="表格边框" :placement="labelPlacement">
      <template #icon>
        <span class="word-border-grid" aria-hidden="true" />
      </template>
    </ControlLabel>
  </ElButton>
  <TableBordersDialog ref="dialog" :apply="apply" @closed="close" />
</template>

<style scoped>
.word-border-grid {
  width: 34px;
  height: 28px;
  flex: none;
  border: 2px solid currentColor;
  border-radius: 3px;
  color: #394150;
  background:
    linear-gradient(currentColor 0 0) center / 1px 100% no-repeat,
    linear-gradient(currentColor 0 0) center / 100% 1px no-repeat;
}

.word-table-border-button .word-border-grid {
  border-color: #485f7a;
  background-color: #eef2f8;
}
</style>
