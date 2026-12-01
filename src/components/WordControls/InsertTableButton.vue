<script setup lang="ts">
import { ElAlert, ElButton, ElDialog, ElInputNumber, ElPopover } from 'element-plus'
import 'element-plus/es/components/alert/style/css'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input-number/style/css'
import 'element-plus/es/components/popover/style/css'
import { reactive, ref, useId, watch } from 'vue'
import { isValidTableSize, MAX_TABLE_CELLS, type TableSize } from '../WordEditor/tableSize'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './tableIcons.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()

const gridRows = 8
const gridCols = 10
const pickerId = useId()
const formId = useId()
const trigger = ref<InstanceType<typeof ElButton> | null>(null)
const popover = ref<InstanceType<typeof ElPopover> | null>(null)
const grid = ref<HTMLElement | null>(null)
const form = ref<HTMLFormElement | null>(null)
const popoverOpen = ref(false)
const dialogOpen = ref(false)
const preview = ref<TableSize | null>(null)
const draft = reactive<{ rows: number | null | undefined; cols: number | null | undefined }>({
  rows: 2, cols: 2,
})
const invalidSize = ref(false)
let pickerAction: TableSize | 'dialog' | 'restore-focus' | undefined
let pendingSize: TableSize | undefined

const focusGrid = () => {
  grid.value?.querySelector<HTMLButtonElement>('button[tabindex="0"]')?.focus({ preventScroll: true })
}

const resetPicker = () => {
  popoverOpen.value = false
  preview.value = null
}

const directions: Record<string, [rows: number, cols: number] | undefined> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
}

const moveGridFocus = (event: KeyboardEvent) => {
  const delta = directions[event.key]
  if (!delta || !(event.target instanceof HTMLButtonElement)) return
  event.preventDefault()
  const rows = Math.max(1, Math.min(gridRows, Number(event.target.dataset.rows) + delta[0]))
  const cols = Math.max(1, Math.min(gridCols, Number(event.target.dataset.cols) + delta[1]))
  grid.value?.querySelector<HTMLButtonElement>(`[data-rows="${rows}"][data-cols="${cols}"]`)?.focus()
}

const closePicker = (action: NonNullable<typeof pickerAction>) => {
  pickerAction = action
  popover.value?.hide()
}

watch(popoverOpen, (open, _previous, onCleanup) => {
  if (!open) return

  const onEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || dialogOpen.value) return
    event.preventDefault()
    closePicker('restore-focus')
  }
  document.addEventListener('keydown', onEscape)
  onCleanup(() => document.removeEventListener('keydown', onEscape))
})

const showDialog = () => {
  draft.rows = 2
  draft.cols = 2
  invalidSize.value = false
  pendingSize = undefined
  dialogOpen.value = true
}

const finishPicker = () => {
  const action = pickerAction
  pickerAction = undefined
  if (action === 'restore-focus') trigger.value?.ref?.focus({ preventScroll: true })
  else if (!state.canInsertTable) return
  else if (action === 'dialog') showDialog()
  else if (action) editor.value?.insertTable(action)
}

const focusRowsInput = () => form.value?.querySelector<HTMLInputElement>('input')?.focus()

const confirmDialog = () => {
  if (!state.canInsertTable) return
  if (!isValidTableSize(draft)) {
    invalidSize.value = true
    return
  }
  pendingSize = { rows: draft.rows, cols: draft.cols }
  dialogOpen.value = false
}

const finishDialog = () => {
  const size = pendingSize
  pendingSize = undefined
  if (size) editor.value?.insertTable(size)
  else trigger.value?.ref?.focus({ preventScroll: true })
}
</script>

<template>
  <ElPopover
    ref="popover"
    trigger="click"
    placement="bottom-start"
    popper-class="word-table-popover"
    :width="258"
    :offset="4"
    :show-arrow="false"
    :persistent="false"
    :disabled="!state.canInsertTable"
    @before-enter="popoverOpen = true"
    @before-leave="resetPicker"
    @after-enter="focusGrid"
    @after-leave="finishPicker"
  >
    <template #reference>
      <ElButton
        ref="trigger"
        text
        class="word-control-button word-table-button"
        :style="buttonHeightStyle(buttonHeight)"
        :disabled="!state.canInsertTable"
        :title="!state.canInsertTable ? '请将光标移到表格外再插入表格' : labelPlacement === 'tooltip' ? '插入表格' : undefined"
        aria-haspopup="dialog"
        :aria-controls="popoverOpen ? pickerId : undefined"
        :aria-expanded="popoverOpen"
        @keydown.down.prevent="popoverOpen ? focusGrid() : trigger?.ref?.click()"
        aria-label="插入表格"
      >
        <ControlLabel label="插入表格" :placement="labelPlacement" dropdown>
          <template #icon>
            <span class="word-table-icon" aria-hidden="true" />
          </template>
        </ControlLabel>
      </ElButton>
    </template>

    <div :id="pickerId" class="word-table-picker" role="dialog" aria-label="选择表格尺寸">
      <div class="word-table-picker-size">
        {{ preview ? `${preview.cols} 列 × ${preview.rows} 行` : '选择表格尺寸' }}
      </div>
      <div ref="grid" class="word-table-size-grid" role="grid" aria-label="快速选择行列数" @keydown="moveGridFocus">
        <div v-for="rows in gridRows" :key="rows" class="word-table-size-row"
          :style="{ '--word-table-grid-columns': gridCols }" role="row">
          <ElButton
            v-for="cols in gridCols"
            :key="cols"
            class="word-table-size-cell"
            :class="{ 'is-highlighted': preview && rows <= preview.rows && cols <= preview.cols }"
            :data-rows="rows"
            :data-cols="cols"
            role="gridcell"
            :aria-label="`${cols} 列 ${rows} 行`"
            :tabindex="rows === (preview?.rows ?? 1) && cols === (preview?.cols ?? 1) ? 0 : -1"
            @mouseenter="preview = { rows, cols }"
            @focus="preview = { rows, cols }"
            @click="closePicker({ rows, cols })"
          />
        </div>
      </div>
      <ElButton text class="word-table-dialog-button" aria-haspopup="dialog" @click="closePicker('dialog')">
        <span class="word-table-icon is-small" aria-hidden="true" />
        插入表格…
      </ElButton>
    </div>
  </ElPopover>

  <ElDialog
    v-model="dialogOpen"
    class="word-insert-table-dialog"
    title="插入表格"
    width="min(360px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    :show-close="false"
    @opened="focusRowsInput"
    @closed="finishDialog"
  >
    <form :id="formId" ref="form" class="word-insert-table-fields" novalidate @submit.prevent="confirmDialog">
      <div>
        <label :for="formId + '-rows'">行数</label>
        <ElInputNumber
          :id="formId + '-rows'"
          v-model="draft.rows"
          name="rows"
          :min="1"
          :value-on-clear="null"
          controls-position="right"
          inputmode="numeric"
          @input="invalidSize = false"
        />
      </div>
      <div>
        <label :for="formId + '-cols'">列数</label>
        <ElInputNumber
          :id="formId + '-cols'"
          v-model="draft.cols"
          name="cols"
          :min="1"
          :value-on-clear="null"
          controls-position="right"
          inputmode="numeric"
          @input="invalidSize = false"
        />
      </div>
    </form>
    <ElAlert
      v-if="invalidSize"
      class="word-insert-table-error"
      :title="`行数和列数须为正整数，单张表格最多 ${MAX_TABLE_CELLS} 个单元格。`"
      type="error"
      :closable="false"
    />
    <template #footer>
      <ElButton @click="dialogOpen = false">取消</ElButton>
      <ElButton type="primary" native-type="submit" :form="formId" :disabled="!state.canInsertTable">确定</ElButton>
    </template>
  </ElDialog>
</template>

<style src="./InsertTableButton.css"></style>
