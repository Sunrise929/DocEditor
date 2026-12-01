<script setup lang="ts">
import { ElButton, ElDropdown, ElDropdownItem, ElDropdownMenu } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dropdown/style/css'
import { ref } from 'vue'
import SectionRenameDialog from '../WordEditor/SectionRenameDialog.vue'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import './layoutIcons.css'
import { useWordControls } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)

const { editor, state } = useWordControls()
const renameDialog = ref<InstanceType<typeof SectionRenameDialog> | null>(null)

const selectAction = (action: unknown) => {
  const instance = editor.value
  if (!instance) return
  if (action === 'rename') {
    const section = instance.readSectionForRename()
    if (section) renameDialog.value?.show(section)
  } else if (action === 'split' || action === 'insert' || action === 'merge') {
    instance.runSectionAction(action)
  }
}
</script>

<template>
  <ElDropdown trigger="click" placement="bottom-start" @command="selectAction">
    <ElButton
      text class="word-control-button"
      :style="buttonHeightStyle(buttonHeight)"
      aria-label="分节"
      :title="labelPlacement === 'tooltip' ? '分节' : undefined"
    >
      <ControlLabel label="分节" :placement="labelPlacement" dropdown>
        <template #icon>
          <span class="word-section-icon" aria-hidden="true" />
        </template>
      </ControlLabel>
    </ElButton>
    <template #dropdown>
      <ElDropdownMenu>
        <ElDropdownItem command="split" :disabled="!state.section.canSplit">在此处分节</ElDropdownItem>
        <ElDropdownItem command="insert">在当前节后新建空节</ElDropdownItem>
        <ElDropdownItem command="merge" :disabled="state.section.number === 1">与上一节合并</ElDropdownItem>
        <ElDropdownItem command="rename" divided>重命名当前节…</ElDropdownItem>
      </ElDropdownMenu>
    </template>
  </ElDropdown>
  <SectionRenameDialog ref="renameDialog" @apply="(id, name) => editor?.renameSection(id, name)" />
</template>
