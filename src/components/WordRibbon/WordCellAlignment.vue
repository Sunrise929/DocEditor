<script setup lang="ts">
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import type { TableCellAlignment, TableCellAlignmentState } from '../WordEditor/documentTable'

defineProps<{ state: TableCellAlignmentState }>()
const showCellAlignment = defineModel<boolean>('showCellAlignment', { default: false })
const emit = defineEmits<{ align: [alignment: TableCellAlignment] }>()

const rows = [
  { value: 'top', label: '靠上', position: 'start' },
  { value: 'middle', label: '中部', position: 'center' },
  { value: 'bottom', label: '靠下', position: 'end' },
] as const
const columns = [
  { value: 'left', label: '左对齐', position: 'start' },
  { value: 'center', label: '居中对齐', position: 'center' },
  { value: 'right', label: '右对齐', position: 'end' },
] as const
const options = rows.flatMap(row => columns.map(column => ({
  key: row.value + '-' + column.value,
  label: row.label + column.label,
  alignment: { verticalAlign: row.value, textAlign: column.value },
  style: { alignContent: row.position, justifyItems: column.position },
})))
</script>

<template>
  <div class="word-cell-alignment" role="group" aria-label="单元格对齐">
    <div class="word-cell-alignment-grid">
      <ElButton
        v-for="option in options"
        :key="option.key"
        text
        class="word-cell-alignment-button"
        :aria-label="option.label"
        :title="option.label"
        :aria-pressed="state.alignment?.textAlign === option.alignment.textAlign
          && state.alignment?.verticalAlign === option.alignment.verticalAlign"
        :disabled="!state.available"
        @mousedown.prevent
        @click="emit('align', option.alignment)"
      >
        <span class="word-cell-alignment-icon" :style="option.style" aria-hidden="true">
          <span v-for="line in 3" :key="line" />
        </span>
      </ElButton>
    </div>
    <span class="word-cell-alignment-divider" aria-hidden="true" />
    <ElTooltip
      :content="showCellAlignment ? '隐藏单元格对齐方式' : '显示单元格对齐方式'"
      placement="top"
      :show-after="200"
      :enterable="false"
    >
      <span class="word-cell-alignment-switch">
        <ElButton
          text
          aria-label="显示单元格对齐方式"
          :aria-pressed="showCellAlignment"
          @mousedown.prevent
          @click="showCellAlignment = !showCellAlignment"
        >
          <span class="word-cell-alignment-display-icon" aria-hidden="true" />
        </ElButton>
      </span>
    </ElTooltip>
  </div>
</template>

<style scoped>
.word-cell-alignment {
  display: flex;
  align-items: center;
  gap: 10px;
}

.word-cell-alignment-grid {
  display: grid;
  grid-template-columns: repeat(3, 24px);
  gap: 2px;
}

.word-cell-alignment .el-button {
  width: 24px;
  height: 22px;
  margin: 0;
  padding: 0;
}

.word-cell-alignment .el-button[aria-pressed="true"] {
  background: #e9f1fd;
  color: #185abd;
}

.word-cell-alignment-switch {
  display: flex;
  transform: translateY(calc((var(--word-cell-line-button-height, 24px) + var(--word-cell-line-row-gap, 4px)) / -2));
}

.word-cell-alignment-divider {
  align-self: stretch;
  margin-block: 3px;
  border-left: 1px solid #dfe3e8;
}

.word-cell-alignment-display-icon {
  display: grid;
  width: 16px;
  height: 14px;
  place-items: center;
  border: 1px solid currentColor;
  border-radius: 2px;
}

.word-cell-alignment-display-icon::before {
  width: 5px;
  height: 5px;
  border-radius: 1px;
  background: currentColor;
  content: "";
}

.word-cell-alignment-icon {
  display: grid;
  width: 16px;
  height: 16px;
  gap: 1px;
  border: 1px solid currentColor;
  border-radius: 2px;
  padding: 1px;
}

.word-cell-alignment-icon > span {
  width: 8px;
  height: 1px;
  background: currentColor;
}

.word-cell-alignment-icon > span:nth-child(2) {
  width: 5px;
}
</style>
