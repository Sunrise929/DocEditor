<script setup lang="ts">
import type { Editor, EditorEvents } from '@tiptap/core'
import { TextSelection } from '@tiptap/pm/state'
import type { Mapping } from '@tiptap/pm/transform'
import { ElInput, ElMessage } from 'element-plus'
import 'element-plus/es/components/input/style/css'
import 'element-plus/es/components/message/style/css'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useId, watch } from 'vue'
import { headingNumberType } from './documentHeading'
import { readDocumentOutline, type OutlineEntry } from './documentOutline'
import { paginationReflowKey, type PageContentMove } from './paginationReflow'

const props = defineProps<{ editor: Editor; isPaginationPending: () => boolean }>()
const listId = useId()
const collapsed = ref(false)
const query = ref('')
const entries = shallowRef<OutlineEntry[]>([])
const ready = ref(false)
let positions: number[] = []
let dirty = false
let frame: number | undefined
let composing = false
// While pagination is settling, clicks on the previous list still follow live positions.
const pendingPositions: { mapping: Mapping; move?: PageContentMove }[] = []

const normalizeSearch = (text: string) => text.normalize('NFKC').toLowerCase()
const results = computed(() => {
  const search = normalizeSearch(query.value).trim()
  if (!search) return entries.value
  const words = search.split(/\s+/)
  return entries.value.filter(entry => {
    const label = normalizeSearch(entry.label)
    return words.every(word => label.includes(word))
  })
})

const cancelRefresh = () => {
  if (frame === undefined) return
  cancelAnimationFrame(frame)
  frame = undefined
}

const canRefresh = () => dirty && !collapsed.value && !composing && !props.isPaginationPending()

const refresh = () => {
  frame = undefined
  if (!canRefresh()) return
  const next = readDocumentOutline(props.editor.state.doc)
  positions = next.positions
  const previous = entries.value
  if (next.entries.length !== previous.length || next.entries.some((entry, index) => {
    const row = previous[index]!
    return row.label !== entry.label || row.level !== entry.level || row.page !== entry.page
  })) entries.value = next.entries
  pendingPositions.length = 0
  dirty = false
  ready.value = true
}

const scheduleRefresh = () => {
  if (frame === undefined && canRefresh()) frame = requestAnimationFrame(refresh)
}

const refreshOnOpen = () => {
  dirty = true
  refresh()
}

const onTransaction = ({ transaction, appendedTransactions }: EditorEvents['transaction']) => {
  if (collapsed.value || transaction.before.content === props.editor.state.doc.content) return
  for (const step of [transaction, ...appendedTransactions]) {
    if (!step.mapping.maps.length) continue
    const move = step.getMeta(paginationReflowKey) as PageContentMove | true | undefined
    pendingPositions.push({ mapping: step.mapping, move: move && move !== true ? move : undefined })
  }
  dirty = true
  scheduleRefresh()
}

const onCompositionStart = () => {
  composing = true
  cancelRefresh()
}

const onCompositionEnd = () => {
  composing = false
  scheduleRefresh()
}

const toggle = () => {
  collapsed.value = !collapsed.value
  if (collapsed.value) {
    cancelRefresh()
    pendingPositions.length = 0
    positions = []
    entries.value = []
    dirty = false
    ready.value = false
  } else {
    refreshOnOpen()
  }
}

const livePosition = (start: number) => {
  let position = start
  for (const { mapping, move } of pendingPositions) {
    if (move && position > move.from && position < move.to) {
      position += move.destination - move.from
    } else {
      const result = mapping.mapResult(position, 1)
      if (result.deletedAcross) return null
      position = result.pos
    }
  }
  return position
}

const goToHeading = (index: number) => {
  const { state, view } = props.editor
  const start = positions[index]
  const position = start === undefined ? null : livePosition(start)
  const $target = position === null ? null : state.doc.resolve(position)
  if ($target?.parent.type.name !== 'heading') {
    ElMessage.info({ message: '该标题已变动，请等待目录更新。', grouping: true })
    return
  }
  const marker = $target.parent.firstChild
  const body = $target.start() + (marker?.type.name === headingNumberType ? marker.nodeSize : 0)
  view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, body)))
  const element = view.nodeDOM($target.before())
  if (element instanceof HTMLElement) element.scrollIntoView({ block: 'center', inline: 'nearest' })
}

const viewportWidth = ref(window.innerWidth)
const preferredWidth = ref(272)
const maxWidth = computed(() => Math.min(540, Math.floor(viewportWidth.value * 0.55)))
const minWidth = computed(() => Math.min(200, maxWidth.value))
const clampWidth = (width: number) => Math.max(minWidth.value, Math.min(maxWidth.value, Math.round(width)))
const width = computed(() => clampWidth(preferredWidth.value))
const resizing = ref(false)
let drag: { id: number; x: number; width: number } | undefined

const updateViewport = () => { viewportWidth.value = window.innerWidth }
const startResize = (event: PointerEvent) => {
  if (event.button !== 0 || drag) return
  event.preventDefault()
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  drag = { id: event.pointerId, x: event.clientX, width: width.value }
  resizing.value = true
}
const resize = (event: PointerEvent) => {
  if (drag?.id === event.pointerId) preferredWidth.value = clampWidth(drag.width + event.clientX - drag.x)
}
const endResize = (event: PointerEvent) => {
  if (drag?.id !== event.pointerId) return
  drag = undefined
  resizing.value = false
}
const resizeByKey = (event: KeyboardEvent) => {
  const widths: Record<string, number> = {
    ArrowLeft: width.value - 16, ArrowRight: width.value + 16, Home: minWidth.value, End: maxWidth.value,
  }
  if (!Object.hasOwn(widths, event.key)) return
  event.preventDefault()
  preferredWidth.value = clampWidth(widths[event.key]!)
}

watch(() => props.isPaginationPending(), busy => {
  if (!busy) scheduleRefresh()
})
let editorElement: HTMLElement
onMounted(() => {
  editorElement = props.editor.view.dom
  props.editor.on('transaction', onTransaction)
  editorElement.addEventListener('compositionstart', onCompositionStart)
  editorElement.addEventListener('compositionend', onCompositionEnd)
  window.addEventListener('resize', updateViewport)
  refreshOnOpen()
})
onBeforeUnmount(() => {
  cancelRefresh()
  props.editor.off('transaction', onTransaction)
  editorElement.removeEventListener('compositionstart', onCompositionStart)
  editorElement.removeEventListener('compositionend', onCompositionEnd)
  window.removeEventListener('resize', updateViewport)
})
</script>

<template>
  <aside
    class="word-document-outline"
    :class="{ 'is-collapsed': collapsed, 'is-resizing': resizing }"
    :style="{ width: collapsed ? '0px' : width + 'px' }"
    aria-label="文档目录"
  >
    <div v-if="!collapsed" class="word-outline-toolbar">
      <ElInput v-model="query" clearable placeholder="搜索标题" aria-label="搜索标题">
        <template #prefix>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="6.5" cy="6.5" r="4" />
            <path d="m9.5 9.5 3.5 3.5" />
          </svg>
        </template>
      </ElInput>
    </div>
    <button
      type="button"
      class="word-outline-toggle"
      :aria-expanded="!collapsed"
      :aria-controls="listId"
      :aria-label="collapsed ? '展开目录' : '折叠目录'"
      :title="collapsed ? '展开目录' : '折叠目录'"
      @click="toggle"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
        <path d="M7.5 4v12m6-8-2 2 2 2" />
      </svg>
    </button>

    <nav v-show="!collapsed" :id="listId" class="word-outline-list" aria-label="标题列表">
      <ul v-if="results.length">
        <li v-for="entry in results" :key="entry.index" v-memo="[entry.label, entry.level, entry.page]">
          <button
            type="button"
            class="word-outline-item"
            :style="{ '--word-outline-level': Math.min(8, entry.level - 1) }"
            :aria-label="`${entry.label}，第 ${entry.page} 页`"
            :title="entry.label"
            @click="goToHeading(entry.index)"
          >
            <span class="word-outline-label">{{ entry.label }}</span>
            <span class="word-outline-leader" aria-hidden="true" />
            <span class="word-outline-page">{{ entry.page }}</span>
          </button>
        </li>
      </ul>
      <p v-else class="word-outline-empty">
        {{ !ready ? '正在更新目录…' : query.trim() ? '没有匹配的标题' : '暂无标题' }}
      </p>
    </nav>
    <div
      v-if="!collapsed"
      class="word-outline-resize"
      role="separator"
      aria-orientation="vertical"
      aria-label="目录宽度"
      :aria-controls="listId"
      :aria-valuemin="minWidth"
      :aria-valuemax="maxWidth"
      :aria-valuenow="width"
      tabindex="0"
      @pointerdown="startResize"
      @pointermove="resize"
      @pointerup="endResize"
      @pointercancel="endResize"
      @lostpointercapture="endResize"
      @keydown="resizeByKey"
    />
  </aside>
</template>

<style src="./WordDocumentOutline.css" scoped></style>
