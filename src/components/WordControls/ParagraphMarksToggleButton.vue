<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { computed } from 'vue'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)
const { state } = useWordControls()
const label = computed(() => state.showParagraphMarks ? '隐藏段落标记' : '显示段落标记')
</script>

<template>
  <ElButton
    text
    class="word-control-button"
    :style="buttonHeightStyle(buttonHeight)"
    :aria-label="label"
    :aria-pressed="state.showParagraphMarks"
    :title="labelPlacement === 'tooltip' ? label : undefined"
    @mousedown.prevent
    @click="state.showParagraphMarks = !state.showParagraphMarks"
  >
    <ControlLabel :label="label" :placement="labelPlacement">
      <template #icon>
        <svg class="word-paragraph-marks-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M20 5v6a4 4 0 0 1-4 4H4m5-5-5 5 5 5" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-paragraph-marks-icon {
  width: 36px;
  height: 36px;
}
</style>
