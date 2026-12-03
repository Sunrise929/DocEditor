<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import type { RibbonAbilityId } from '../WordControls/ribbonAbilities'
import WordRibbonAreaControls from './WordRibbonAreaControls.vue'
import { defaultRibbonAreaLayout, type RibbonAreaLayout } from './ribbonAreaLayout'

withDefaults(defineProps<{
  number: number
  editing: boolean
  layout?: RibbonAreaLayout
  abilityIds?: readonly RibbonAbilityId[]
}>(), {
  layout: () => defaultRibbonAreaLayout,
  abilityIds: () => [],
})
defineEmits<{ editLayout: []; remove: [] }>()
</script>

<template>
  <div class="word-ribbon-custom-area" :class="{ 'is-editing': editing }" role="group" :aria-label="'第 ' + number + ' 个区'">
    <WordRibbonAreaControls v-if="abilityIds.length" :ability-ids="abilityIds" :layout="layout" />
    <ElButton
      v-if="editing"
      text
      :bg="abilityIds.length > 0"
      :class="abilityIds.length
        ? 'word-ribbon-round-action word-ribbon-area-edit-button'
        : 'word-ribbon-add-button word-ribbon-area-empty-edit'"
      :aria-label="'编辑第 ' + number + ' 个区的布局'"
      title="编辑布局"
      aria-haspopup="dialog"
      @click="$emit('editLayout')"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m3 11.25 7.6-7.6 2 2L5 13.25l-2 .5v-2.5ZM9.4 4.85l2 2" />
      </svg>
    </ElButton>
    <ElButton
      v-if="editing"
      text bg
      class="word-ribbon-round-action word-ribbon-delete-button"
      :aria-label="'删除第 ' + number + ' 个区'"
      title="删除区"
      @click="$emit('remove')"
    >
      <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6m0-6-6 6" /></svg>
    </ElButton>
  </div>
</template>
