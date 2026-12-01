<script setup lang="ts">
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dropdown/style/css'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './tableIcons.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const mergeWithNeighbor = (action: unknown) => {
  if (action === 'merge-above') editor.value?.mergeAdjacentTable(-1)
  if (action === 'merge-below') editor.value?.mergeAdjacentTable(1)
}
</script>

<template>
  <ElDropdown
    trigger="click"
    placement="bottom-start"
    :show-arrow="false"
    :disabled="state.tableNumbered === null"
    @command="mergeWithNeighbor"
  >
    <ElButton
      text class="word-control-button" :disabled="state.tableNumbered === null" @mousedown.prevent
      :style="buttonHeightStyle(buttonHeight)"
      aria-label="合并表格"
      :title="labelPlacement === 'tooltip' ? '合并表格' : undefined"
    >
      <ControlLabel label="合并表格" :placement="labelPlacement" dropdown>
        <template #icon>
          <svg class="word-table-structure-icon" viewBox="0 0 32 32" aria-hidden="true">
            <path d="M5 4h22v24H5zM5 12h22M5 20h22M13 4v8m6-8v8m-6 8v8m6-8v8" />
            <path d="m13 16 3 2 3-2" />
          </svg>
        </template>
      </ControlLabel>
    </ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem command="merge-above" @mousedown.prevent>与上方表格合并</ElDropdownItem>
        <ElDropdownItem command="merge-below" @mousedown.prevent>与下方表格合并</ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>
