<script setup lang="ts">
import { ElButton, ElDialog, ElOption, ElRadio, ElRadioGroup, ElSelect } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/radio/style/css'
import 'element-plus/es/components/radio-group/style/css'
import 'element-plus/es/components/select/style/css'
import { computed, ref, useId } from 'vue'
import { isRibbonAbilityId, ribbonAbilities, type RibbonAbilityId } from '../WordControls/ribbonAbilities'
import WordRibbonAbilityPreview from './WordRibbonAbilityPreview.vue'
import WordRibbonAbilityVisual from './WordRibbonAbilityVisual.vue'
import {
  arrangeRibbonAbilityRows, arrangeRibbonAreaRows, defaultRibbonAreaLayout, ribbonAreaButtonHeight, ribbonAreaLayoutStyle,
  visibleRibbonAreaLabel, type RibbonAreaLayout, type RibbonAreaRows,
} from './ribbonAreaLayout'

const emit = defineEmits<{ apply: [layout: RibbonAreaLayout, abilityIds: RibbonAbilityId[]] }>()
const groupId = useId()
const abilitySelectId = useId()
const visible = ref(false)
const draft = ref<RibbonAreaLayout>({ ...defaultRibbonAreaLayout })
const draftAbilityIds = ref<RibbonAbilityId[]>([])

const layouts = [
  { rows: 1, label: '单排', sampleCount: 3 },
  { rows: 2, label: '双排', sampleCount: 5 },
  { rows: 3, label: '三排', sampleCount: 7 },
] as const
const previews = computed(() => layouts.map(({ rows, label, sampleCount }) => ({
  rows,
  label,
  buttons: arrangeRibbonAreaRows(Array.from({ length: sampleCount }, (_, index) => index), rows),
  buttonHeight: ribbonAreaButtonHeight(rows) + 'px',
  labelPlacement: draft.value.labelPlacement === 'tooltip' ? 'tooltip' : visibleRibbonAreaLabel(rows),
})))

const selectRows = (rows: RibbonAreaRows) => {
  const labelPlacement = draft.value.labelPlacement === 'tooltip' ? 'tooltip' : visibleRibbonAreaLabel(rows)
  draft.value = { rows, labelPlacement }
}

const selectAbilities = (selection: unknown) => {
  const ids = Array.isArray(selection) ? [...new Set(selection.filter(isRibbonAbilityId))] : []
  if (!draft.value.rowSizes) {
    draftAbilityIds.value = ids
    return
  }
  if (!ids.length) {
    const { rows, labelPlacement } = draft.value
    draft.value = { rows, labelPlacement }
    draftAbilityIds.value = []
    return
  }

  const selected = new Set(ids)
  const previous = new Set(draftAbilityIds.value)
  const rows = arrangeRibbonAbilityRows(draftAbilityIds.value, draft.value)
    .map(row => row.filter(id => selected.has(id)))
  const lastRowIndex = rows.reduce((last, row, index) => row.length ? index : last, 0)
  rows[lastRowIndex]?.push(...ids.filter(id => !previous.has(id)))
  draftAbilityIds.value = rows.flat()
  draft.value = { ...draft.value, rowSizes: rows.map(row => row.length) }
}

const show = (layout: RibbonAreaLayout, abilityIds: readonly RibbonAbilityId[]) => {
  draft.value = { ...layout }
  draftAbilityIds.value = [...abilityIds]
  visible.value = true
}

const apply = () => {
  emit('apply', { ...draft.value }, [...draftAbilityIds.value])
  visible.value = false
}

defineExpose({ show })
</script>

<template>
  <ElDialog
    v-model="visible"
    title="编辑布局"
    width="min(920px, calc(100vw - 32px))"
    align-center
    append-to-body
    destroy-on-close
    :close-on-click-modal="false"
  >
    <div class="word-ribbon-layout-options" role="radiogroup" aria-label="区的排数" :style="ribbonAreaLayoutStyle">
      <label v-for="preview in previews" :key="preview.rows" class="word-ribbon-layout-option">
        <input
          type="radio"
          :name="groupId"
          :aria-label="preview.label"
          :value="preview.rows"
          :checked="draft.rows === preview.rows"
          @change="selectRows(preview.rows)"
        />
        <span
          class="word-ribbon-layout-preview"
          :data-rows="preview.rows"
          :data-label-placement="preview.labelPlacement"
          aria-hidden="true"
        >
          <span class="word-ribbon-layout-preview-rows">
            <span v-for="(row, index) in preview.buttons" :key="index" class="word-ribbon-layout-preview-row">
              <span
                v-for="item in row"
                :key="item"
                class="word-ribbon-layout-preview-button"
                :style="{ height: preview.buttonHeight }"
              >
                <span class="word-ribbon-layout-preview-icon" />
                <span v-if="preview.labelPlacement !== 'tooltip'">×××</span>
                <span
                  v-else-if="preview.rows === draft.rows && item === preview.buttons[0]?.at(-1)"
                  class="word-ribbon-layout-preview-tooltip"
                >×××</span>
              </span>
            </span>
          </span>
        </span>
        <span>{{ preview.label }}</span>
      </label>
    </div>
    <div class="word-ribbon-layout-label-options">
      <span>文字位置</span>
      <ElRadioGroup v-model="draft.labelPlacement" aria-label="文字位置">
        <ElRadio :value="visibleRibbonAreaLabel(draft.rows)">
          {{ draft.rows === 1 ? '文字在下方' : '文字在右侧' }}
        </ElRadio>
        <ElRadio value="tooltip">仅悬浮提示</ElRadio>
      </ElRadioGroup>
    </div>
    <div class="word-ribbon-layout-ability-field">
      <label :for="abilitySelectId">区内能力</label>
      <ElSelect
        :id="abilitySelectId"
        :model-value="draftAbilityIds"
        aria-label="区内能力"
        multiple
        filterable
        placeholder="搜索并添加能力"
        @update:model-value="selectAbilities"
      >
        <ElOption v-for="ability in ribbonAbilities" :key="ability.id" :label="ability.label" :value="ability.id">
          <div class="word-ribbon-layout-ability-option">
            <WordRibbonAbilityVisual :ability="ability" icon-only />
            <span class="word-ribbon-layout-ability-name">{{ ability.label }}</span>
          </div>
        </ElOption>
      </ElSelect>
    </div>
    <div class="word-ribbon-layout-ability-heading">
      <span>预览</span>
      <small>拖动调整顺序，或用左右方向键移动</small>
    </div>
    <WordRibbonAbilityPreview v-model:ability-ids="draftAbilityIds" v-model:layout="draft" />
    <template #footer>
      <ElButton @click="visible = false">取消</ElButton>
      <ElButton type="primary" @click="apply">确定</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.word-ribbon-layout-options {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.word-ribbon-layout-option {
  display: grid;
  gap: 10px;
  min-width: 0;
  padding: 14px 10px 10px;
  border: 1px solid #d8dce3;
  border-radius: 6px;
  text-align: center;
  cursor: pointer;
}

.word-ribbon-layout-option:has(input:checked) {
  border-color: #185abd;
  background: #e9f1fd;
  color: #185abd;
}

.word-ribbon-layout-option:has(input:focus-visible) {
  outline: 2px solid #185abd;
  outline-offset: 2px;
}

.word-ribbon-layout-option input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.word-ribbon-layout-preview {
  --preview-button-width: 68px;
  --preview-column-gap: 5px;
  --preview-diamond-size: 7px;
  --preview-diamond-stroke: 1px;

  display: flex;
  height: var(--word-ribbon-area-height);
  justify-content: center;
}

.word-ribbon-layout-preview-rows {
  display: flex;
  width: min(100%, calc(3 * var(--preview-button-width) + 2 * var(--preview-column-gap)));
  flex-direction: column;
  gap: var(--word-ribbon-area-row-gap);
}

.word-ribbon-layout-preview-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, var(--preview-button-width)));
  gap: var(--preview-column-gap);
}

.word-ribbon-layout-preview-button {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: 1px solid #cbd9ed;
  border-radius: 3px;
  background: #fff;
  color: #24364f;
  font-size: 10px;
  line-height: 1.2;
  white-space: nowrap;
}

.word-ribbon-layout-preview[data-label-placement="bottom"] .word-ribbon-layout-preview-button {
  flex-direction: column;
  gap: 5px;
}

.word-ribbon-layout-preview[data-rows="1"] {
  --preview-diamond-size: 15px;
  --preview-diamond-stroke: 1.25px;
}

.word-ribbon-layout-preview[data-rows="2"] {
  --preview-diamond-size: 10px;
}

.word-ribbon-layout-preview[data-label-placement="tooltip"] {
  --preview-button-width: 43px;
}

.word-ribbon-layout-preview[data-rows="1"][data-label-placement="tooltip"] {
  --preview-button-width: var(--word-ribbon-area-height);
  --preview-diamond-size: 20px;
  --preview-diamond-stroke: 1.5px;
}

.word-ribbon-layout-preview-icon {
  display: grid;
  width: calc(var(--preview-diamond-size) * 1.45);
  aspect-ratio: 1;
  flex: none;
  place-items: center;
}

.word-ribbon-layout-preview-icon::before {
  width: var(--preview-diamond-size);
  height: var(--preview-diamond-size);
  border: var(--preview-diamond-stroke) solid #536783;
  border-radius: 1.25px;
  transform: rotate(45deg);
  content: "";
}

.word-ribbon-layout-preview-tooltip {
  position: absolute;
  z-index: 1;
  inset-block-start: 50%;
  inset-inline-start: calc(100% + 4px);
  transform: translateY(-50%);
  padding: 3px 5px;
  border-radius: 3px;
  background: #24364f;
  color: #fff;
  pointer-events: none;
}

.word-ribbon-layout-preview[data-rows="1"] .word-ribbon-layout-preview-tooltip {
  inset-block-start: 4px;
  inset-inline: auto 4px;
  transform: none;
}

.word-ribbon-layout-label-options {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  column-gap: 16px;
  margin-top: 12px;
}

.word-ribbon-layout-ability-field {
  display: grid;
  gap: 6px;
  margin-top: 10px;
}

.word-ribbon-layout-ability-option {
  display: flex;
  align-items: center;
  gap: 8px;
}

.word-ribbon-layout-ability-heading {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 12px 0 6px;
}

.word-ribbon-layout-ability-heading small {
  color: #687181;
}

@media (max-width: 800px) {
  .word-ribbon-layout-options {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
