<script setup lang="ts">
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu, ElInput } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dropdown/style/css'
import 'element-plus/es/components/input/style/css'
import { ref, useId, watch } from 'vue'
import { parseFontSize } from '../WordEditor/blockFontSize'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './dropdownMenus.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const fontSizeMenuClass = 'word-font-size-menu-' + useId()
const fontSizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72]
const fontSizeControl = ref<HTMLElement | null>(null)
const fontSizeMenu = ref<InstanceType<typeof ElDropdown> | null>(null)
const fontSizeEdited = ref(false)
const fontSizeDraft = ref('')
const resetFontSizeDraft = () => {
  fontSizeDraft.value = state.fontSize?.toString() ?? ''
  fontSizeEdited.value = false
}
watch(() => state.fontSize, resetFontSizeDraft, { immediate: true })
const selectFontSize = (size: number, focusEditor: boolean) => {
  fontSizeDraft.value = String(size)
  fontSizeEdited.value = false
  if (focusEditor || size !== state.fontSize) editor.value?.setBlockFontSize(size, focusEditor)
}

const commitFontSize = (focusEditor: boolean) => {
  fontSizeMenu.value?.handleClose()
  const size = parseFontSize(fontSizeDraft.value)
  if (size === null) resetFontSizeDraft()
  else selectFontSize(size, focusEditor)
}

const handleFontSizeFocusOut = (event: FocusEvent) => {
  const target = event.relatedTarget
  if (target instanceof Element && (
    fontSizeControl.value?.contains(target) || target.closest('.' + fontSizeMenuClass)
  )) return
  if (fontSizeEdited.value) commitFontSize(false)
}

const selectFontPreset = (size: unknown) => {
  if (typeof size === 'number') selectFontSize(size, true)
}
</script>

<template>
  <ControlLabel
    label="字号"
    :placement="labelPlacement"
    as="div"
    class="word-control-selector"
    :style="buttonHeightStyle(buttonHeight)"
    :title="labelPlacement === 'tooltip' ? '字号' : undefined"
  >
    <div class="word-control-selector-slot">
      <div
        ref="fontSizeControl"
        class="word-font-size-control"
        @focusout="handleFontSizeFocusOut"
      >
        <ElInput
          v-model="fontSizeDraft"
          inputmode="decimal"
          aria-label="字号（pt）"
          placeholder="字号"
          :disabled="!state.canSetFontSize"
          @input="fontSizeEdited = true"
          @keydown.enter.prevent="commitFontSize(true)"
          @keydown.down.prevent="fontSizeMenu?.handleOpen()"
        />
        <ElDropdown
          ref="fontSizeMenu"
          trigger="click"
          placement="bottom-end"
          :popper-class="'word-font-size-menu ' + fontSizeMenuClass"
          max-height="min(360px, 60dvh)"
          :show-arrow="false"
          :disabled="!state.canSetFontSize"
          @command="selectFontPreset"
        >
          <ElButton text class="word-font-size-toggle" aria-label="选择字号" :disabled="!state.canSetFontSize">
            <span class="word-style-chevron" aria-hidden="true" />
          </ElButton>
          <template #dropdown>
            <ElDropdownMenu>
              <ElDropdownItem
                v-for="size in fontSizes"
                :key="size"
                :command="size"
                role="menuitemradio"
                :aria-checked="state.fontSize === size"
              >
                {{ size }}
              </ElDropdownItem>
            </ElDropdownMenu>
          </template>
        </ElDropdown>
      </div>
    </div>
  </ControlLabel>
</template>

<style src="./FontSizeControl.css"></style>
