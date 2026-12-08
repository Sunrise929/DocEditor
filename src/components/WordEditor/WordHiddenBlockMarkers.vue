<script setup lang="ts">
import type { Editor } from '@tiptap/core'
import type { Fragment, Node } from '@tiptap/pm/model'
import { TableMap } from '@tiptap/pm/tables'
import { ElButton, ElPopover } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/popover/style/css'
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import { documentLayout, documentPageElements } from './documentSections'
import { connectedHiddenRuns, hiddenRunsOnPage, setBlocksHidden, type HiddenBlockTarget } from './hiddenBlocks'
import { readPaginationGroupId } from './paginationGroups'
import { readTableProperties } from './tableProperties'
import { visibleDocumentPages } from './visibleDocumentPages'

const props = defineProps<{ editor: Editor }>()
const layer = useTemplateRef<HTMLElement>('layer')
type RecoveryMarker = { key: number; left: number; top: number; compact: boolean; blocks: HiddenBlockTarget[] }
const markers = shallowRef<RecoveryMarker[]>([])
const activeBlock = shallowRef<Node | null>(null)
const nodeKeys = new WeakMap<Node, number>()
let nextKey = 0
let frame = 0
let observed: ResizeObserver | undefined
let measuredContent: Fragment | undefined

const keyOf = (node: Node) => {
  const key = nodeKeys.get(node) ?? nextKey++
  nodeKeys.set(node, key)
  return key
}

const measure = () => {
  frame = 0
  if (!layer.value || props.editor.isDestroyed) return
  const { state, view } = props.editor
  measuredContent = state.doc.content
  const { pages } = documentLayout(state.doc)
  const elements = documentPageElements(view.dom)
  const measuredPages = visibleDocumentPages(elements)
  const origin = layer.value.getBoundingClientRect()
  const next: RecoveryMarker[] = []

  for (const [index, bounds] of measuredPages) {
    const page = pages[index]
    if (!page) continue
    const runs = hiddenRunsOnPage(page.node)
    if (!runs.length) continue
    const content = elements[index]?.querySelector<HTMLElement>('[data-page-content]')
    if (!content) continue
    const style = getComputedStyle(content)
    const marginLeft = Number.parseFloat(style.paddingLeft)
    const contentTop = bounds.top + Number.parseFloat(style.paddingTop)
    let previousTop = -Infinity

    for (const run of runs) {
      const parts = connectedHiddenRuns(pages, page, run)
      if (parts.some(part => part.page.index < index && measuredPages.has(part.page.index))) continue
      const previous = content.children[run.from - 1]
      const following = content.children[run.to]
      const before = previous?.getBoundingClientRect()
      const after = following?.getBoundingClientRect()
      const boundary = before && after ? (before.bottom + after.top) / 2 : before?.bottom ?? after?.top ?? contentTop
      const top = Math.max(previousTop + 23, Math.min(bounds.bottom - 12, Math.max(bounds.top + 12, boundary)))
      previousTop = top
      const besideGroup = readPaginationGroupId(page.node.maybeChild(run.from - 1)) !== null
        || readPaginationGroupId(page.node.maybeChild(run.to)) !== null
      const compact = besideGroup || marginLeft < 74
      const edge = compact
        ? Math.max(bounds.left + 24, bounds.left + marginLeft - (besideGroup ? 40 : 6))
        : bounds.left + marginLeft - 6
      const blocks = parts.flatMap(part => part.run.blocks.map(({ node, pos }) => ({ node, pos: part.page.pos + 1 + pos })))
      next.push({ key: keyOf(blocks[0]!.node), left: edge - origin.left, top: top - origin.top, compact, blocks })
    }
  }

  markers.value = next
  if (activeBlock.value && !next.some(isOpen)) activeBlock.value = null
}

const requestMeasure = () => {
  if (!frame) frame = requestAnimationFrame(measure)
}

const onTransaction = () => {
  if (props.editor.state.doc.content !== measuredContent) requestMeasure()
}

const isOpen = (marker: RecoveryMarker) => marker.blocks.some(block => block.node === activeBlock.value)
const label = (marker: RecoveryMarker) => `已隐藏 ${marker.blocks.length} 项`
const blockLabel = (node: Node) => {
  if (node.type.name === 'table') {
    const { tableName, tableNameEn } = readTableProperties(node.attrs)
    return tableName.trim() || tableNameEn.trim() || '表格'
  }
  return node.type.name === 'heading' ? '标题' : '段落'
}
const summary = (node: Node) => {
  if (node.type.name === 'table') return `${node.childCount} 行 ${TableMap.get(node).width} 列`
  const text = node.textBetween(0, node.content.size, ' ', ' ').replace(/\s+/g, ' ').trim()
  return text.length > 70 ? text.slice(0, 70) + '…' : text || '空' + blockLabel(node)
}

const toggle = (marker: RecoveryMarker) => {
  activeBlock.value = isOpen(marker) ? null : marker.blocks[0]!.node
}

const restore = (block: HiddenBlockTarget, marker: RecoveryMarker) => {
  if (!setBlocksHidden(props.editor, [block], false)) return
  activeBlock.value = marker.blocks.find(item => item !== block)?.node ?? null
  if (!activeBlock.value) props.editor.view.focus()
}

const closeOutside = (event: PointerEvent) => {
  if (event.target instanceof Element && !event.target.closest('.word-hidden-block-trigger, .word-hidden-block-popover')) {
    activeBlock.value = null
  }
}

const closeAndFocus = (marker: RecoveryMarker) => {
  activeBlock.value = null
  layer.value?.querySelector<HTMLElement>(`[data-hidden-marker="${marker.key}"]`)?.focus({ preventScroll: true })
}

const focusRestore = (marker: RecoveryMarker) => {
  if (isOpen(marker)) document.querySelector<HTMLElement>(`[data-hidden-restore-list="${marker.key}"] button`)?.focus({ preventScroll: true })
}

onMounted(() => {
  props.editor.on('transaction', onTransaction)
  document.addEventListener('pointerdown', closeOutside, true)
  window.addEventListener('scroll', requestMeasure, { capture: true, passive: true })
  window.addEventListener('resize', requestMeasure)
  observed = new ResizeObserver(requestMeasure)
  observed.observe(props.editor.view.dom)
  requestMeasure()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observed?.disconnect()
  props.editor.off('transaction', onTransaction)
  document.removeEventListener('pointerdown', closeOutside, true)
  window.removeEventListener('scroll', requestMeasure, true)
  window.removeEventListener('resize', requestMeasure)
})
</script>

<template>
  <div ref="layer" class="word-hidden-block-layer">
    <div
      v-for="marker in markers"
      :key="marker.key"
      class="word-hidden-block-anchor"
      :style="{ left: marker.left + 'px', top: marker.top + 'px' }"
    >
      <ElPopover
        :visible="isOpen(marker)"
        placement="left"
        :fallback-placements="['right', 'bottom-start', 'top-start']"
        :persistent="false"
        :width="236"
        :offset="8"
        popper-class="word-hidden-block-popover"
        @after-enter="focusRestore(marker)"
      >
        <template #reference>
          <ElButton
            class="word-hidden-block-trigger"
            :data-hidden-marker="marker.key"
            :aria-label="label(marker)"
            :aria-expanded="isOpen(marker)"
            :title="marker.compact ? label(marker) : undefined"
            size="small"
            @mousedown.prevent
            @click="toggle(marker)"
            @keydown.esc.stop="closeAndFocus(marker)"
          >
            <template v-if="marker.compact">
              <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
                <path d="M1 8s2.7-4 7-4 7 4 7 4-2.7 4-7 4-7-4-7-4Zm1-6 12 12" />
              </svg>
              {{ marker.blocks.length }}
            </template>
            <template v-else>
              {{ label(marker) }}
              <span class="word-hidden-block-chevron" aria-hidden="true" />
            </template>
          </ElButton>
        </template>
        <section
          class="word-hidden-block-list"
          :data-hidden-restore-list="marker.key"
          aria-label="隐藏内容"
          @keydown.esc.stop.prevent="closeAndFocus(marker)"
        >
          <div v-for="block in marker.blocks" :key="block.pos" class="word-hidden-block-row">
            <div class="word-hidden-block-description">
              <strong>{{ blockLabel(block.node) }}</strong>
              <span>{{ summary(block.node) }}</span>
            </div>
            <ElButton size="small" :aria-label="'恢复' + blockLabel(block.node)" @click="restore(block, marker)">恢复</ElButton>
          </div>
        </section>
      </ElPopover>
    </div>
  </div>
</template>

<style scoped>
.word-hidden-block-layer {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
}

.word-hidden-block-anchor {
  position: absolute;
  transform: translate(-100%, -50%);
}

.word-hidden-block-trigger.el-button {
  --el-button-text-color: #185abd;
  --el-button-bg-color: #ebf2fc;
  --el-button-border-color: #c9d8ee;

  height: 21px;
  padding: 0 4px;
  font: 500 11px/1.2 system-ui, sans-serif;
  pointer-events: auto;
}

.word-hidden-block-trigger :deep(> span) {
  gap: 3px;
}

.word-hidden-block-chevron {
  width: 5px;
  height: 5px;
  border-right: 1px solid currentColor;
  border-bottom: 1px solid currentColor;
  transform: translateY(-1px) rotate(45deg);
}

[aria-expanded="true"] .word-hidden-block-chevron {
  transform: translateY(1px) rotate(225deg);
}

.word-hidden-block-list {
  max-height: min(360px, 65vh);
  overflow-y: auto;
  font: 13px/1.4 system-ui, sans-serif;
}

.word-hidden-block-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 7px 0;
}

.word-hidden-block-row + .word-hidden-block-row {
  border-top: 1px solid #e0e5ed;
}

.word-hidden-block-description {
  display: grid;
  gap: 2px;
  overflow-wrap: anywhere;
}

.word-hidden-block-description span {
  color: #627087;
  font-size: 12px;
}

@media print {
  .word-hidden-block-layer,
  :global(.word-hidden-block-popover) { display: none; }
}
</style>
