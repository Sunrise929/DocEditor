<script setup lang="ts">
import { ElAlert, ElButton, ElDialog, ElInputNumber, ElOption, ElSelect } from 'element-plus'
import 'element-plus/es/components/alert/style/css'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input-number/style/css'
import 'element-plus/es/components/select/style/css'
import { computed, reactive, ref, shallowRef, useId, type CSSProperties } from 'vue'
import { horizontalAlignmentLabels } from '../WordEditor/alignmentLabels'
import { defaultParagraphAlignment, paragraphAlignments } from '../WordEditor/paragraphAlignment'
import {
  hangingIndentCm, paragraphContinuationLeft, paragraphLineHeight, readLineSpacing, type ParagraphProperties,
} from '../WordEditor/paragraphProperties'
import ControlLabel from './ControlLabel.vue'
import { buttonControlProps, buttonHeightStyle } from './buttonHeight'
import { useWordControls, type WordEditorApi } from './wordControlsContext'

const { labelPlacement, buttonHeight } = defineProps(buttonControlProps)
const { editor, state } = useWordControls()
const label = '段落属性'
const formId = useId()
const visible = ref(false)
const error = ref('')
const request = shallowRef<ReturnType<WordEditorApi['prepareParagraphProperties']>>()

const indentModes = [
  { value: 'none', label: '无' },
  { value: 'first', label: '首行' },
  { value: 'hanging', label: '悬挂' },
] as const
type IndentMode = typeof indentModes[number]['value']
type LineMode = 'single' | 'multiple'
type InputNumber = number | null | undefined

const draft = reactive({
  textAlign: defaultParagraphAlignment,
  leftIndentCm: 0 as InputNumber,
  indentRight: 0 as InputNumber,
  indentMode: 'none' as IndentMode,
  indentValue: 0 as InputNumber,
  lineMode: 'single' as LineMode,
  lineSpacing: 0 as InputNumber,
})

const previousText = '前一段落'.repeat(20)
const nextText = '下一段落'.repeat(20)
const firstLineOffset = computed(() => {
  const value = draft.indentValue ?? 0
  if (draft.indentMode === 'none' || value === 0) return 0
  return draft.indentMode === 'hanging' ? -value : value
})
const hanging = computed(() => Boolean(request.value?.number && firstLineOffset.value < 0))
const previewStyle = computed<CSSProperties>(() => ({
  marginLeft: `${paragraphContinuationLeft(draft.leftIndentCm ?? 0, firstLineOffset.value)}cm`,
  marginRight: `${draft.indentRight ?? 0}cm`,
  textIndent: hanging.value ? '0' : `${firstLineOffset.value}cm`,
  textAlign: draft.textAlign,
  lineHeight: paragraphLineHeight(readLineSpacing(draft.lineSpacing)),
  '--word-number-width': `${hangingIndentCm(firstLineOffset.value)}cm`,
}))

const open = () => {
  const paragraph = editor.value?.prepareParagraphProperties()
  if (!paragraph) return
  request.value = paragraph
  const { firstLineOffset, lineSpacing, ...formatting } = paragraph.properties
  Object.assign(draft, formatting, {
    indentMode: firstLineOffset < 0 ? 'hanging' : firstLineOffset > 0 ? 'first' : 'none',
    indentValue: Math.abs(firstLineOffset),
    lineMode: lineSpacing === null ? 'single' : 'multiple',
    lineSpacing: lineSpacing ?? 0,
  })
  error.value = ''
  visible.value = true
}

const setIndentMode = (mode: IndentMode) => {
  draft.indentMode = mode
  draft.indentValue = mode === 'none' ? 0 : draft.indentValue || 0.75
  error.value = ''
}

const setLineMode = (mode: LineMode) => {
  draft.lineMode = mode
  draft.lineSpacing = mode === 'single' ? 0 : draft.lineSpacing || 1
  error.value = ''
}

const setLineSpacing = (value: InputNumber) => {
  draft.lineSpacing = value
  draft.lineMode = value == null || value === 0 ? 'single' : 'multiple'
  error.value = ''
}

const isNumber = (value: InputNumber): value is number => typeof value === 'number' && Number.isFinite(value)

const apply = () => {
  const paragraph = request.value
  if (!paragraph) return
  const leftIndentCm = draft.leftIndentCm ?? 0
  const indentRight = draft.indentRight ?? 0
  const indentValue = draft.indentValue ?? 0
  const lineSpacingValue = draft.lineSpacing ?? 0
  if (!isNumber(leftIndentCm) || !isNumber(indentRight)) {
    error.value = '请输入有效的左右缩进值。'
    return
  }
  if (draft.indentMode !== 'none' && (!isNumber(indentValue) || indentValue < 0)) {
    error.value = '特殊缩进值需要是大于或等于 0 的数值。'
    return
  }
  const lineSpacing = readLineSpacing(lineSpacingValue)
  if (lineSpacingValue !== 0 && lineSpacing === null) {
    error.value = '行距设置值需要是大于或等于 0 的数值。'
    return
  }

  const properties: ParagraphProperties = {
    leftIndentCm,
    indentRight,
    firstLineOffset: firstLineOffset.value,
    textAlign: draft.textAlign,
    lineSpacing,
  }
  const changes = Object.fromEntries(Object.entries(properties).filter(([key, value]) =>
    paragraph.properties[key as keyof ParagraphProperties] !== value))
  if (!paragraph.apply(changes)) {
    error.value = '所选段落已变化，请关闭弹窗后重新打开。'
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
    :disabled="!state.paragraphAlignment.available"
    :aria-label="label"
    :title="labelPlacement === 'tooltip' ? label : undefined"
    aria-haspopup="dialog"
    @mousedown.prevent
    @click="open"
  >
    <ControlLabel :label="label" :placement="labelPlacement">
      <template #icon>
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <rect x="3.5" y="2.5" width="25" height="27" rx="1.5" stroke="currentColor" stroke-width="1.7" />
          <path d="M12 9h10M9 15h13M9 21h13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
      </template>
    </ControlLabel>
  </ElButton>

  <ElDialog
    v-model="visible"
    class="word-paragraph-dialog"
    title="段落"
    width="min(650px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
    @closed="close"
  >
    <form :id="formId" class="word-paragraph-form" novalidate @submit.prevent="apply" @input="error = ''">
      <section class="word-paragraph-fields">
        <h3>常规</h3>
        <div class="word-paragraph-grid">
          <div class="word-paragraph-field">
            <label :for="`${formId}-alignment`">对齐方式</label>
            <ElSelect :id="`${formId}-alignment`" v-model="draft.textAlign" aria-label="对齐方式">
              <ElOption
                v-for="alignment in paragraphAlignments"
                :key="alignment"
                :label="horizontalAlignmentLabels[alignment]"
                :value="alignment"
              />
            </ElSelect>
          </div>
        </div>
      </section>

      <section class="word-paragraph-fields">
        <h3>缩进</h3>
        <div class="word-paragraph-grid">
          <div class="word-paragraph-field">
            <label :for="`${formId}-left`">左侧</label>
            <ElInputNumber
              :id="`${formId}-left`"
              v-model="draft.leftIndentCm"
              :step="0.01"
              :value-on-clear="0"
              controls-position="right"
              aria-label="左侧缩进（厘米）"
            >
              <template #suffix>厘米</template>
            </ElInputNumber>
          </div>
          <div class="word-paragraph-field">
            <label :for="`${formId}-special`">特殊</label>
            <ElSelect
              :id="`${formId}-special`"
              :model-value="draft.indentMode"
              aria-label="特殊缩进"
              @update:model-value="setIndentMode"
            >
              <ElOption v-for="mode in indentModes" :key="mode.value" :label="mode.label" :value="mode.value" />
            </ElSelect>
          </div>
          <div class="word-paragraph-field">
            <label :for="`${formId}-right`">右侧</label>
            <ElInputNumber
              :id="`${formId}-right`"
              v-model="draft.indentRight"
              :step="0.01"
              :value-on-clear="0"
              controls-position="right"
              aria-label="右侧缩进（厘米）"
            >
              <template #suffix>厘米</template>
            </ElInputNumber>
          </div>
          <div class="word-paragraph-field">
            <label :for="`${formId}-indent-value`">缩进值</label>
            <ElInputNumber
              :id="`${formId}-indent-value`"
              v-model="draft.indentValue"
              :disabled="draft.indentMode === 'none'"
              :min="0"
              :step="0.01"
              :value-on-clear="0"
              controls-position="right"
              aria-label="特殊缩进值（厘米）"
            >
              <template #suffix>厘米</template>
            </ElInputNumber>
          </div>
        </div>
      </section>

      <section class="word-paragraph-fields">
        <h3>间距</h3>
        <div class="word-paragraph-grid">
          <div class="word-paragraph-field">
            <label :for="`${formId}-line-mode`">行距</label>
            <ElSelect
              :id="`${formId}-line-mode`"
              :model-value="draft.lineMode"
              aria-label="行距"
              @update:model-value="setLineMode"
            >
              <ElOption label="单倍行距" value="single" />
              <ElOption label="多倍行距" value="multiple" />
            </ElSelect>
          </div>
          <div class="word-paragraph-field">
            <label :for="`${formId}-line-spacing`">设置值</label>
            <ElInputNumber
              :id="`${formId}-line-spacing`"
              :model-value="draft.lineSpacing"
              :min="0"
              :step="0.01"
              :value-on-clear="0"
              controls-position="right"
              aria-label="行距倍数"
              @update:model-value="setLineSpacing"
            >
              <template #suffix>倍</template>
            </ElInputNumber>
          </div>
        </div>
      </section>

      <section class="word-paragraph-fields">
        <h3>预览</h3>
        <div class="word-paragraph-preview">
          <p aria-hidden="true">{{ previousText }}</p>
          <p
            class="word-paragraph-preview-current"
            :data-hanging-number="hanging ? '' : undefined"
            :style="previewStyle"
          ><span v-if="request?.number" data-number-marker>{{ request.number }}</span>{{ request?.text }}</p>
          <p aria-hidden="true">{{ nextText }}</p>
        </div>
      </section>
      <ElAlert v-if="error" :title="error" type="error" :closable="false" />
    </form>

    <template #footer>
      <ElButton @click="visible = false">取消</ElButton>
      <ElButton type="primary" native-type="submit" :form="formId">确定</ElButton>
    </template>
  </ElDialog>
</template>

<style src="./ParagraphPropertiesButton.css"></style>
