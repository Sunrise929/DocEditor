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
    aria-label="变动比对"
    :aria-pressed="state.showDocumentComparison"
    :title="labelPlacement === 'tooltip' ? '变动比对' : undefined"
    @mousedown.prevent
    @click="state.showDocumentComparison = !state.showDocumentComparison"
  >
    <ControlLabel label="变动比对" :placement="labelPlacement">
      <template #icon>
        <svg class="word-comparison-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M10 20H3.5V4H10m4 0h6.5v16H14M12 2.5v19M6 9h3m-3 5h3m6-5h3m-1.5-1.5v3m-1.5 4h3" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-comparison-icon {
  width: 36px;
  height: 36px;
}
</style>
