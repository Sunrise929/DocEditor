<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { computed } from 'vue'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)
const { state } = useWordControls()
const label = computed(() => state.showPaginationGroups ? '隐藏组合' : '显示组合')
</script>

<template>
  <ElButton
    text
    class="word-control-button"
    :style="buttonHeightStyle(buttonHeight)"
    :aria-label="label"
    :aria-pressed="state.showPaginationGroups"
    :title="labelPlacement === 'tooltip' ? label : undefined"
    @mousedown.prevent
    @click="state.showPaginationGroups = !state.showPaginationGroups"
  >
    <ControlLabel :label="label" :placement="labelPlacement">
      <template #icon>
        <svg class="word-pagination-groups-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M7 4H4v16h3m4-13h9m-9 5h7m-7 5h9" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>
</template>

<style scoped>
.word-pagination-groups-icon {
  width: 36px;
  height: 36px;
}
</style>
