<script setup lang="ts">
import { ElButton, ElTooltip } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/tooltip/style/css'
import { paragraphAlignments, type ParagraphAlignment, type ParagraphAlignmentState } from '../WordEditor/paragraphAlignment'

defineProps<{ state: ParagraphAlignmentState }>()
const emit = defineEmits<{ align: [alignment: ParagraphAlignment] }>()

const labels: Record<ParagraphAlignment, string> = {
  left: '左对齐',
  center: '居中对齐',
  right: '右对齐',
  justify: '两端对齐',
}
</script>

<template>
  <div class="word-paragraph-alignment" role="group" aria-label="段落对齐">
    <ElTooltip
      v-for="alignment in paragraphAlignments"
      :key="alignment"
      :content="labels[alignment]"
      placement="top"
      :show-after="200"
      :enterable="false"
    >
      <span>
        <ElButton
          text
          class="word-paragraph-alignment-button"
          :aria-label="labels[alignment]"
          :aria-pressed="state.alignment === alignment"
          :disabled="!state.available"
          @mousedown.prevent
          @click="emit('align', alignment)"
        >
          <span class="word-paragraph-alignment-icon" :class="'is-' + alignment" aria-hidden="true">
            <span v-for="line in 4" :key="line" />
          </span>
        </ElButton>
      </span>
    </ElTooltip>
  </div>
</template>

<style scoped>
.word-paragraph-alignment {
  display: flex;
  gap: 3px;
}

.word-paragraph-alignment-button.el-button {
  width: 28px;
  height: 26px;
  margin: 0;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 4px;
}

.word-paragraph-alignment-button.el-button[aria-pressed="true"] {
  border-color: #c3d7f3;
  background: #e9f1fd;
  color: #185abd;
}

.word-paragraph-alignment-icon {
  display: grid;
  width: 16px;
  gap: 2px;
  justify-items: start;
}

.word-paragraph-alignment-icon.is-center { justify-items: center; }
.word-paragraph-alignment-icon.is-right { justify-items: end; }

.word-paragraph-alignment-icon > span {
  width: 16px;
  height: 1.5px;
  border-radius: 1px;
  background: currentColor;
}

.word-paragraph-alignment-icon:not(.is-justify) > span:nth-child(even) {
  width: 10px;
}
</style>
