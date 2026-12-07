<script setup lang="ts">
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dropdown/style/css'
import { computed, ref } from 'vue'
import { pageDimensions, samePageMargins, type PageMargins } from '../WordEditor/pageGeometry'
import PageMarginsDialog from './PageMarginsDialog.vue'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './dropdownMenus.css'
import './layoutIcons.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const symmetricMargins = (vertical: number, horizontal: number): PageMargins => ({
  marginTopCm: vertical, marginRightCm: horizontal, marginBottomCm: vertical, marginLeftCm: horizontal,
})
const marginPresets = [
  { label: '普通', margins: symmetricMargins(2.54, 2.54) },
  { label: '宽', margins: symmetricMargins(2.54, 5.08) },
  { label: '窄', margins: symmetricMargins(1.27, 1.27) },
  { label: '适中', margins: symmetricMargins(2.54, 1.91) },
]
const { width, height } = pageDimensions('portrait')
const previewWidthCm = width / 10
const previewHeightCm = height / 10
const selectedMarginPreset = computed(() =>
  marginPresets.find(({ margins }) => samePageMargins(margins, state.pageMargins)),
)
const customMargins = ref<InstanceType<typeof PageMarginsDialog> | null>(null)

const selectPageMargins = (command: unknown) => {
  if (command === 'custom') {
    customMargins.value?.show()
    return
  }
  const preset = marginPresets.find(preset => preset.label === command)
  if (preset) editor.value?.setCurrentPageMargins(preset.margins)
}
</script>

<template>
  <ElDropdown
    trigger="click"
    placement="bottom-start"
    popper-class="word-margins-menu"
    max-height="min(360px, 60dvh)"
    :show-arrow="false"
    @command="selectPageMargins"
  >
    <ElButton
      text class="word-control-button word-margins-button"
      :style="buttonHeightStyle(buttonHeight)"
      aria-label="页边距"
      :title="labelPlacement === 'tooltip' ? '页边距' : undefined"
    >
      <ControlLabel label="页边距" :placement="labelPlacement" dropdown>
        <template #icon>
          <span class="word-margins-icon" aria-hidden="true"><span class="word-margins-guide" /></span>
        </template>
      </ControlLabel>
    </ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem
          v-for="preset in marginPresets"
          :key="preset.label"
          :command="preset.label"
          class="word-margins-option"
          role="menuitemradio"
          :aria-checked="selectedMarginPreset === preset"
        >
          <span
            class="word-margin-preview"
            :style="{
              '--margin-preview-y': (preset.margins.marginTopCm / previewHeightCm * 100) + '%',
              '--margin-preview-x': (preset.margins.marginLeftCm / previewWidthCm * 100) + '%',
            }"
            aria-hidden="true"
          />
          <span>
            <span class="word-margin-preset-label">{{ preset.label }}</span>
            <span class="word-margin-preset-values">
              上下 {{ preset.margins.marginTopCm.toFixed(2) }} · 左右 {{ preset.margins.marginLeftCm.toFixed(2) }} cm
            </span>
          </span>
        </ElDropdownItem>
        <ElDropdownItem command="custom" class="word-margins-custom" aria-haspopup="dialog" divided>
          自定义页边距…
        </ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
  <PageMarginsDialog
    ref="customMargins"
    :margins="state.pageMargins"
    :orientation="state.pageOrientation"
    @apply="editor?.setCurrentPageMargins($event)"
  />
</template>

<style src="./PageMarginsButton.css"></style>
