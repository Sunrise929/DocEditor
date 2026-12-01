<script setup lang="ts">
import { ElButton, ElMessage, ElSwitch } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/switch/style/css'
import { useWordControls } from '../WordControls/wordControlsContext'
import { writeLocalDocument } from '../WordEditor/localDocument'

const { editor } = useWordControls()

const save = () => {
  const json = editor.value?.getJSON()
  if (!json) return

  try {
    writeLocalDocument(json)
    ElMessage.success({ message: '已保存到此浏览器', grouping: true })
  } catch {
    ElMessage.error({ message: '保存失败，无法写入浏览器本地存储。', grouping: true })
  }
}

const printJson = () => {
  const json = editor.value?.getJSON()
  if (json) console.log(json)
}

const actions = [
  { label: '保存', paths: ['M5 3h12l2 2v16H5z', 'M8 3v6h8V3M8 21v-8h8v8'], run: save },
  {
    label: '打印 JSON',
    paths: ['M9 4H7a2 2 0 0 0-2 2v3l-2 3 2 3v3a2 2 0 0 0 2 2h2', 'M15 4h2a2 2 0 0 1 2 2v3l2 3-2 3v3a2 2 0 0 1-2 2h-2'],
    run: printJson,
  },
  { label: '撤销', paths: ['M9 7 4 12l5 5', 'M5 12h8a6 6 0 0 1 6 6'], run: () => editor.value?.undo() },
  { label: '恢复', paths: ['m15 7 5 5-5 5', 'M19 12h-8a6 6 0 0 0-6 6'], run: () => editor.value?.redo() },
]
</script>

<template>
  <header class="word-titlebar">
    <div class="word-titlebar-actions">
      <div class="word-autosave" title="自动保存功能暂未启用">
        <span>自动保存</span>
        <ElSwitch
          class="word-autosave-switch"
          :model-value="false"
          :width="34"
          aria-label="自动保存"
          size="small"
          disabled
        />
      </div>
      <span class="word-titlebar-divider" aria-hidden="true" />
      <ElButton
        v-for="action in actions"
        :key="action.label"
        text
        class="word-titlebar-button"
        :title="action.label"
        :aria-label="action.label"
        @mousedown.prevent
        @click="action.run"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-for="path in action.paths" :key="path" :d="path" />
        </svg>
      </ElButton>
    </div>
  </header>
</template>

<style src="./WordTitleBar.css"></style>
