<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'

defineProps<{ number: number }>()
defineEmits<{ edit: []; remove: [] }>()
</script>

<template>
  <div class="word-ribbon-custom-area" role="group" :aria-label="'第 ' + number + ' 个区'">
    <div class="word-ribbon-area-content"><slot /></div>
    <ElButton
      text
      class="word-ribbon-add-button word-ribbon-area-content-add"
      :aria-label="'新增第 ' + number + ' 个区的内容'"
      title="新增内容"
      @click="$emit('edit')"
    >
      <span class="word-ribbon-plus-icon" aria-hidden="true" />
    </ElButton>
    <ElButton
      text bg
      class="word-ribbon-round-action word-ribbon-area-edit-button"
      :aria-label="'编辑第 ' + number + ' 个区'"
      title="编辑区"
      @click="$emit('edit')"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path d="m3 11.25 7.6-7.6 2 2L5 13.25l-2 .5v-2.5ZM9.4 4.85l2 2" />
      </svg>
    </ElButton>
    <ElButton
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
