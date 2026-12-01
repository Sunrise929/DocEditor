<script setup lang="ts">
import { ElButton, ElDialog, ElInput } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import 'element-plus/es/components/input/style/css'
import { ref } from 'vue'

const emit = defineEmits<{ apply: [id: string, name: string] }>()
const visible = ref(false)
const name = ref('')
const input = ref<InstanceType<typeof ElInput> | null>(null)
let sectionId: string | null = null
let pendingName: string | null = null

const show = (section: { id: string; name: string }) => {
  sectionId = section.id
  name.value = section.name
  pendingName = null
  visible.value = true
}

const confirm = () => {
  pendingName = name.value.trim()
  visible.value = false
}

const finish = () => {
  const id = sectionId
  const value = pendingName
  sectionId = null
  pendingName = null
  if (id && value !== null) emit('apply', id, value)
}

defineExpose({ show })
</script>

<template>
  <ElDialog
    v-model="visible"
    title="重命名节"
    width="min(400px, calc(100vw - 32px))"
    align-center
    append-to-body
    :close-on-click-modal="false"
    @opened="input?.select()"
    @closed="finish"
  >
    <ElInput
      ref="input"
      v-model="name"
      aria-label="节名称"
      placeholder="节名称"
      @keydown.enter.prevent="confirm"
    />
    <template #footer>
      <ElButton @click="visible = false">取消</ElButton>
      <ElButton type="primary" @click="confirm">确定</ElButton>
    </template>
  </ElDialog>
</template>
