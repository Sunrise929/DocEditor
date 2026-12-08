<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)
const { editor, state } = useWordControls()
const label = '页首节点'
</script>

<template>
  <ElButton
    text
    class="word-control-button"
    :style="buttonHeightStyle(buttonHeight)"
    :aria-label="label"
    :aria-pressed="state.pageStartElement === true"
    :disabled="state.pageStartElement === null"
    :title="labelPlacement === 'tooltip' ? label : undefined"
    @mousedown.prevent
    @click="editor?.toggleCurrentPageStartElement()"
  >
    <ControlLabel :label="label" :placement="labelPlacement">
      <template #icon>
        <svg class="word-page-start-element-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M5 4h14M12 20V8m-4 4 4-4 4 4" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-page-start-element-icon {
  width: 36px;
  height: 36px;
}
</style>
