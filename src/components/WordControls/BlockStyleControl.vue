<script setup lang="ts">
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dropdown/style/css'
import { computed } from 'vue'
import { blockStyleOptions } from '../WordEditor/documentHeading'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './dropdownMenus.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { state, editor } = useWordControls()
const styleLabel = computed(() =>
  blockStyleOptions.find(option => option.value === state.blockStyle)?.label
  ?? (typeof state.blockStyle === 'number' ? `${state.blockStyle - 1}级标题` : '段落样式'),
)

const selectBlockStyle = (value: unknown) => {
  const option = blockStyleOptions.find(option => option.value === value)
  if (option) editor.value?.setBlockStyle(option.value)
}
</script>

<template>
  <ControlLabel
    label="段落样式"
    :placement="labelPlacement"
    as="div"
    class="word-control-selector"
    :style="buttonHeightStyle(buttonHeight)"
    :title="labelPlacement === 'tooltip' ? '段落样式' : undefined"
  >
    <div class="word-control-selector-slot">
      <ElDropdown
        trigger="click"
        placement="bottom-start"
        popper-class="word-style-menu"
        max-height="min(360px, 60dvh)"
        :show-arrow="false"
        :disabled="state.blockStyle === null"
        @command="selectBlockStyle"
      >
        <ElButton
          class="word-style-button"
          :aria-label="'段落样式：' + styleLabel"
          :disabled="state.blockStyle === null"
        >
          <span :class="{ 'is-heading': typeof state.blockStyle === 'number' }">{{ styleLabel }}</span>
          <span class="word-style-chevron" aria-hidden="true" />
        </ElButton>
        <template #dropdown>
          <ElDropdownMenu>
            <ElDropdownItem
              v-for="option in blockStyleOptions"
              :key="option.value"
              :command="option.value"
              :class="{ 'is-heading': typeof option.value === 'number' }"
              role="menuitemradio"
              :aria-checked="state.blockStyle === option.value"
            >
              {{ option.label }}
            </ElDropdownItem>
          </ElDropdownMenu>
        </template>
      </ElDropdown>
    </div>
  </ControlLabel>
</template>

<style src="./BlockStyleControl.css"></style>
