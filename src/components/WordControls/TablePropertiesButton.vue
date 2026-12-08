<script setup lang="ts">
import { ElAlert, ElButton, ElDialog, ElInput, ElOption, ElSelect, ElSwitch } from 'element-plus'
import 'element-plus/es/components/alert/style/css'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input/style/css'
import 'element-plus/es/components/select/style/css'
import 'element-plus/es/components/switch/style/css'
import { reactive, ref, shallowRef, useId, useTemplateRef } from 'vue'
import {
  MAX_TABLE_NAME_LENGTH, countTableNameCharacters, defaultTableProperties,
  tablePropertyLabels as labels, tableReportTypeOptions, tableYearOptions,
} from '../WordEditor/tableProperties'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import { useWordControls, type WordEditorApi } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)
const { editor, state } = useWordControls()
const title = '表格属性'
const formId = useId()
const chineseNameInput = useTemplateRef<InstanceType<typeof ElInput>>('chineseNameInput')
const visible = ref(false)
const error = ref('')
const request = shallowRef<ReturnType<WordEditorApi['prepareTableProperties']>>()
const draft = reactive({ ...defaultTableProperties })
const otherNameFields = ['tableNameEn', 'caseviewTableName'] as const
const switches = ['keepOriginalDataUnits', 'decrease', 'autoDeleteEmptyColumns'] as const

const open = () => {
  const prepared = editor.value?.prepareTableProperties()
  if (!prepared) return
  request.value = prepared
  Object.assign(draft, prepared.initial)
  error.value = ''
  visible.value = true
}

const confirm = () => {
  if (countTableNameCharacters(draft.tableName) > MAX_TABLE_NAME_LENGTH) {
    error.value = `中文表名最多 ${MAX_TABLE_NAME_LENGTH} 个字符。`
    chineseNameInput.value?.focus()
    return
  }
  if (!request.value?.apply(draft)) {
    error.value = '当前表格已变动，请关闭后重新打开表格属性。'
    return
  }
  visible.value = false
}

const close = () => {
  request.value = undefined
  editor.value?.focusEditor()
}
</script>

<template>
  <ElButton
    text
    class="word-control-button"
    :style="buttonHeightStyle(buttonHeight)"
    :disabled="state.tableNumbered === null"
    :aria-label="title"
    :title="labelPlacement === 'tooltip' ? title : undefined"
    aria-haspopup="dialog"
    @mousedown.prevent
    @click="open"
  >
    <ControlLabel :label="title" :placement="labelPlacement">
      <template #icon>
        <svg class="word-table-properties-icon" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2.5" y="4" width="27" height="24" rx="1.5" />
          <path d="M2.5 11h27m-17 0v17m-10-8.5h10m4-3h9m-9 5h9m-6-7v4m3 1v4" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>

  <ElDialog
    v-model="visible"
    :title="title"
    width="min(520px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    @opened="chineseNameInput?.focus()"
    @closed="close"
  >
    <form :id="formId" class="word-table-properties-form" @submit.prevent="confirm">
      <label :for="formId + '-tableName'">{{ labels.tableName }}</label>
      <ElInput
        :id="formId + '-tableName'"
        ref="chineseNameInput"
        v-model="draft.tableName"
        name="tableName"
        :maxlength="MAX_TABLE_NAME_LENGTH"
        :count-graphemes="countTableNameCharacters"
        show-word-limit
      />
      <template v-for="key in otherNameFields" :key="key">
        <label :for="`${formId}-${key}`">{{ labels[key] }}</label>
        <ElInput :id="`${formId}-${key}`" v-model="draft[key]" :name="key" />
      </template>
      <label :for="formId + '-year'">{{ labels.year }}</label>
      <ElSelect :id="formId + '-year'" v-model="draft.year" placeholder="请选择" clearable :value-on-clear="null">
        <ElOption v-for="option in tableYearOptions" :key="option.value" v-bind="option" />
      </ElSelect>
      <label :for="formId + '-reportType'">{{ labels.reportType }}</label>
      <ElSelect :id="formId + '-reportType'" v-model="draft.reportType" placeholder="请选择" clearable :value-on-clear="null">
        <ElOption v-for="option in tableReportTypeOptions" :key="option.value" v-bind="option" />
      </ElSelect>
      <label :for="formId + '-referenceNo'">{{ labels.referenceNo }}</label>
      <ElInput :id="formId + '-referenceNo'" v-model="draft.referenceNo" name="referenceNo" />
      <template v-for="key in switches" :key="key">
        <label :for="`${formId}-${key}`">{{ labels[key] }}</label>
        <ElSwitch
          :id="`${formId}-${key}`"
          v-model="draft[key]"
          :name="key"
          inline-prompt
          active-text="是"
          inactive-text="否"
        />
      </template>
    </form>
    <ElAlert v-if="error" class="word-table-properties-error" :title="error" type="error" :closable="false" />
    <template #footer>
      <ElButton type="primary" native-type="submit" :form="formId">确认</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.word-table-properties-icon {
  width: 36px;
  height: 36px;
}

.word-table-properties-form {
  display: grid;
  grid-template-columns: minmax(145px, 2fr) minmax(0, 3fr);
  gap: 14px;
  align-items: center;
  max-height: min(60vh, 520px);
  overflow-y: auto;
  padding: 2px;
}

.word-table-properties-form label {
  font-family: system-ui, sans-serif;
}

.word-table-properties-form :deep(.el-select) {
  width: 100%;
}

.word-table-properties-error {
  margin-top: 12px;
}

@media (max-width: 420px) {
  .word-table-properties-form {
    grid-template-columns: minmax(118px, 2fr) minmax(0, 3fr);
    column-gap: 8px;
  }
}
</style>
