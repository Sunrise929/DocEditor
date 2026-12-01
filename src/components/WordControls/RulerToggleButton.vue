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
    class="word-ruler-toggle-button"
    :style="buttonHeightStyle(buttonHeight)"
    aria-label="标尺"
    :aria-pressed="state.showRulers"
    :title="labelPlacement === 'tooltip' ? '标尺' : undefined"
    @mousedown.prevent
    @click="state.showRulers = !state.showRulers"
  >
    <ControlLabel label="标尺" :placement="labelPlacement">
      <svg class="word-ruler-toggle-icon" viewBox="0 0 20 16" aria-hidden="true">
        <rect x="1.5" y="3.5" width="17" height="9" rx="1.5" />
        <path d="M5 4v3m3-3v2m3-2v3m3-3v2" />
      </svg>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-ruler-toggle-button.el-button {
  padding: 4px 6px;
}

.word-ruler-toggle-button[aria-pressed="true"] {
  background: #e9f1fd;
  color: #185abd;
}

.word-ruler-toggle-icon {
  width: 20px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
}
</style>
