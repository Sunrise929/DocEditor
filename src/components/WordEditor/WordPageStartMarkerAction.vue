<script setup lang="ts">
import type { Editor } from '@tiptap/core'
import { ElPopconfirm } from 'element-plus'
import 'element-plus/es/components/popconfirm/style/css'
import { useTemplateRef, watch } from 'vue'
import { clearPageStartElement, type PageStartElementTarget } from './pageStartElements'

const props = defineProps<{ editor: Editor; target: PageStartElementTarget; inline?: boolean }>()
const confirmation = useTemplateRef<InstanceType<typeof ElPopconfirm>>('confirmation')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
let pending: PageStartElementTarget | undefined

const rememberTarget = () => { pending = props.target }

const cancel = () => {
  pending = undefined
  trigger.value?.focus({ preventScroll: true })
}

const confirm = () => {
  const target = pending
  pending = undefined
  if (target) clearPageStartElement(props.editor, target)
}

watch([() => props.target.node, () => props.target.pos], () => {
  pending = undefined
  confirmation.value?.hide()
})
</script>

<template>
  <ElPopconfirm
    ref="confirmation"
    title="取消此节点的页首设置？"
    confirm-button-text="取消"
    cancel-button-text="保留"
    placement="left"
    :width="190"
    :persistent="false"
    :hide-after="0"
    hide-icon
    @before-show="rememberTarget"
    @confirm="confirm"
    @cancel="cancel"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="word-page-start-action"
        :class="{ 'is-inline': inline }"
        aria-label="取消页首设置"
        @mousedown.prevent
      >
        <slot />
      </button>
    </template>
  </ElPopconfirm>
</template>

<style scoped>
.word-page-start-action {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 0 4px;
  border: 0;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  pointer-events: auto;
}

.word-page-start-action.is-inline {
  padding: 0 1px;
}

.word-page-start-action:hover {
  background: #dbeee7;
}
</style>
