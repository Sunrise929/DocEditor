<script setup lang="ts">
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dropdown/style/css'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './dropdownMenus.css'
import './layoutIcons.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const orientationOptions = [
  { value: 'portrait', label: '纵向' },
  { value: 'landscape', label: '横向' },
] as const
const selectPageOrientation = (orientation: unknown) => {
  if (orientation === 'portrait' || orientation === 'landscape') {
    editor.value?.setCurrentPageOrientation(orientation)
  }
}
</script>

<template>
  <ElDropdown
    trigger="click"
    placement="bottom-start"
    popper-class="word-orientation-menu"
    :show-arrow="false"
    @command="selectPageOrientation"
  >
    <ElButton
      text class="word-control-button word-orientation-button"
      :style="buttonHeightStyle(buttonHeight)"
      aria-label="纸张方向"
      :title="labelPlacement === 'tooltip' ? '纸张方向' : undefined"
    >
      <ControlLabel label="纸张方向" :placement="labelPlacement" dropdown>
        <template #icon>
          <span class="word-orientation-icon" aria-hidden="true" />
        </template>
      </ControlLabel>
    </ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem
          v-for="{ value, label } in orientationOptions"
          :key="value"
          :command="value"
          class="word-orientation-option"
          role="menuitemradio"
          :aria-checked="state.pageOrientation === value"
        >
          <span class="word-orientation-option-icon" :class="'is-' + value" aria-hidden="true" />
          {{ label }}
        </ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
</template>

<style src="./PageOrientationButton.css"></style>
