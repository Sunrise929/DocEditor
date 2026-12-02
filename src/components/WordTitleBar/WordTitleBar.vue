<script setup lang="ts">
import { ElButton, ElMessage, ElSwitch } from 'element-plus'
import { ref } from 'vue'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/switch/style/css'
import { useWordControls } from '../WordControls/wordControlsContext'
import { writeLocalDocument } from '../WordEditor/localDocument'
import { writeLocalRibbonMenus, type CustomRibbonMenu } from '../WordRibbon/customRibbonMenus'

const props = defineProps<{ customMenus: readonly CustomRibbonMenu[] }>()

const { editor } = useWordControls()
const fileInput = ref<HTMLInputElement>()
const fileBusy = ref(false)

const save = () => {
  const json = editor.value?.getJSON()
  if (!json) return

  try {
    writeLocalDocument(json)
  } catch {
    ElMessage.error({ message: '保存失败，无法写入浏览器本地存储。', grouping: true })
    return
  }

  try {
    writeLocalRibbonMenus(props.customMenus)
    ElMessage.success({ message: '已保存到此浏览器', grouping: true })
  } catch {
    ElMessage.error({ message: '文档已保存。工具栏设置写入失败。', grouping: true })
  }
}

const printJson = () => {
  const json = editor.value?.getJSON()
  if (json) console.log(json)
}

const showConversionResult = (message: string, warnings: string[]) => {
  if (warnings.length) {
    ElMessage.warning({ message: message + '。第一版有转换差异的内容包括' + warnings.join('、') + '。', duration: 6500 })
  } else ElMessage.success(message)
}

const selectWordFile = () => fileInput.value?.click()

const importWord = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  const instance = editor.value
  if (!file || !instance || fileBusy.value) return
  if (!file.name.toLowerCase().endsWith('.docx')) {
    ElMessage.error('请选择 .docx 格式的 Word 文档。')
    return
  }
  if (file.size > 64 * 1024 * 1024) {
    ElMessage.error('Word 文件大小不能超过 64 MB。')
    return
  }

  fileBusy.value = true
  try {
    const [{ readDocx }, bytes] = await Promise.all([import('../WordFiles/readDocx'), file.arrayBuffer()])
    const { document, warnings } = readDocx(bytes)
    if (editor.value !== instance || !instance.replaceDocument(document)) throw new Error('无法载入文档。')
    showConversionResult('已导入 Word 文档', warnings)
  } catch (error) {
    const detail = error instanceof Error && /[\u4e00-\u9fff]/.test(error.message)
      ? error.message : '请确认文件可以在 Word 中打开，且未设置打开密码。'
    ElMessage.error('导入失败。' + detail)
  } finally {
    fileBusy.value = false
  }
}

const exportWord = async () => {
  const content = editor.value?.getJSON()
  if (!content || fileBusy.value) return
  fileBusy.value = true
  try {
    const { writeDocx } = await import('../WordFiles/writeDocx')
    const { file, warnings } = writeDocx(content)
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = '文档.docx'
    document.body.append(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    showConversionResult('已生成 Word 文件', warnings)
  } catch {
    ElMessage.error('无法导出 Word 文件，请重试。')
  } finally {
    fileBusy.value = false
  }
}

const actions = [
  { label: '保存', paths: ['M5 3h12l2 2v16H5z', 'M8 3v6h8V3M8 21v-8h8v8'], run: save },
  {
    label: '打印 JSON',
    paths: ['M9 4H7a2 2 0 0 0-2 2v3l-2 3 2 3v3a2 2 0 0 0 2 2h2', 'M15 4h2a2 2 0 0 1 2 2v3l2 3-2 3v3a2 2 0 0 1-2 2h-2'],
    run: printJson,
  },
  {
    label: '导入 Word',
    paths: ['M13 3H5v18h14V9zM13 3v6h6', 'M12 11v6m-3-3 3 3 3-3'],
    fileAction: true,
    run: selectWordFile,
  },
  {
    label: '导出 Word',
    paths: ['M13 3H5v18h14V9zM13 3v6h6', 'M12 18v-6m-3 3 3-3 3 3'],
    fileAction: true,
    run: exportWord,
  },
  { label: '撤销', paths: ['M9 7 4 12l5 5', 'M5 12h8a6 6 0 0 1 6 6'], run: () => editor.value?.undo() },
  { label: '恢复', paths: ['m15 7 5 5-5 5', 'M19 12h-8a6 6 0 0 0-6 6'], run: () => editor.value?.redo() },
]
</script>

<template>
  <header class="word-titlebar">
    <div class="word-titlebar-actions">
      <input ref="fileInput" type="file" accept=".docx" hidden @change="importWord" />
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
        :class="{ 'word-titlebar-file-button': action.fileAction }"
        :disabled="!editor || Boolean(action.fileAction && fileBusy)"
        :title="action.label"
        :aria-label="action.label"
        @mousedown.prevent
        @click="action.run"
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path v-for="path in action.paths" :key="path" :d="path" />
        </svg>
        <span v-if="action.fileAction">{{ action.label }}</span>
      </ElButton>
    </div>
  </header>
</template>

<style src="./WordTitleBar.css"></style>
