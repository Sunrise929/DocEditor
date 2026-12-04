<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)
const { state } = useWordControls()
</script>

<template>
  <ElButton
    text
    class="word-control-button"
    :style="buttonHeightStyle(buttonHeight)"
    aria-label="高亮标题序号"
    :aria-pressed="state.highlightHeadingNumbers"
    :title="labelPlacement === 'tooltip' ? '高亮标题序号' : undefined"
    @mousedown.prevent
    @click="state.highlightHeadingNumbers = !state.highlightHeadingNumbers"
  >
    <ControlLabel label="高亮标题序号" :placement="labelPlacement">
      <template #icon>
        <svg class="word-heading-number-highlight-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2" y="4" width="9" height="16" rx="2" fill="currentColor" fill-opacity=".12" />
          <path d="m5 8 1.5-1v4m-1.5 4a1.5 1.5 0 0 1 3 0c0 1-1.5 2-3 3h3m6-9h7m-7 7h7" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-heading-number-highlight-icon {
  width: 36px;
  height: 36px;
}
</style>
