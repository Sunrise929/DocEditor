<script setup lang="ts">
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { ref, shallowRef } from 'vue'
import { useWordControls, type WordEditorApi } from './wordControlsContext'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './tableIcons.css'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const request = shallowRef<ReturnType<WordEditorApi['prepareTableSplit']>>()
const visible = ref(false)
let copyHeaders: boolean | null = null

const open = () => {
  if (request.value) return
  request.value = editor.value?.prepareTableSplit()
  if (request.value) visible.value = true
}

const confirm = (copy: boolean) => {
  copyHeaders = copy
  visible.value = false
}

const finish = () => {
  const pending = request.value
  const copy = copyHeaders
  request.value = undefined
  copyHeaders = null
  if (copy === null) editor.value?.focusEditor()
  else pending?.apply(copy)
}
</script>

<template>
  <span :title="state.tableSplitDisabledReason ?? (labelPlacement === 'tooltip' ? '拆分表格' : undefined)">
    <ElButton
      text
      class="word-control-button"
      :style="buttonHeightStyle(buttonHeight)"
      :disabled="state.tableNumbered === null || Boolean(state.tableSplitDisabledReason)"
      @mousedown.prevent
      @click="open"
      aria-label="拆分表格"
    >
      <ControlLabel label="拆分表格" :placement="labelPlacement">
        <template #icon>
          <svg class="word-table-structure-icon" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M5 4h22v8H5zM5 20h22v8H5zM13 4v8m6-8v8m-6 8v8m6-8v8" />
            <path d="M3 16h26" stroke-dasharray="2 3" />
          </svg>
        </template>
      </ControlLabel>
    </ElButton>
  </span>
  <ElDialog
    v-model="visible"
    title="拆分表格"
    width="min(460px, calc(100vw - 32px))"
    align-center
    append-to-body
    :close-on-click-modal="false"
    @closed="finish"
  >
    <p v-if="request?.canCopyHeaders">
      是否将上方表格的 {{ request.headerCount }} 行表头复制到下方表格顶部？
    </p>
    <p v-else>有单元格纵向跨过表头行和普通行。请先拆开这些单元格，才能复制表头。</p>
    <template #footer>
      <ElButton @click="visible = false">取消</ElButton>
      <ElButton @click="confirm(false)">直接拆分</ElButton>
      <ElButton type="primary" :disabled="!request?.canCopyHeaders" @click="confirm(true)">
        复制表头并拆分
      </ElButton>
    </template>
  </ElDialog>
</template>
