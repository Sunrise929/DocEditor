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
    aria-label="标尺"
    :aria-pressed="state.showRulers"
    :title="labelPlacement === 'tooltip' ? '标尺' : undefined"
    @mousedown.prevent
    @click="state.showRulers = !state.showRulers"
  >
    <ControlLabel label="标尺" :placement="labelPlacement">
      <template #icon>
        <svg class="word-ruler-toggle-icon" viewBox="0 0 20 16" aria-hidden="true">
          <rect x="1.5" y="2.5" width="17" height="11" rx="1.5" />
          <path d="M5 3v4m3-4v2.5m3-2.5v4m3-4v2.5" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-ruler-toggle-icon {
  width: 40px;
  height: 36px;
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
}
</style>
