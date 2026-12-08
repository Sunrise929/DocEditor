<script setup lang="ts">
import type { Editor } from '@tiptap/core'
import type { Fragment, Node as ProseMirrorNode } from '@tiptap/pm/model'
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef } from 'vue'
import { documentLayout, documentPageElements } from './documentSections'
import { isHiddenBlock } from './hiddenBlocks'
import { paginationGroupSpans, readPaginationGroupId } from './paginationGroups'
import { visibleDocumentPages } from './visibleDocumentPages'

const props = defineProps<{ editor: Editor }>()
const layer = useTemplateRef<HTMLElement>('layer')

type PageRun = { id: string; from: number; to: number; firstOffset: number | null; lastOffset: number | null }
type Marker = {
  key: string
  group: string
  left: number
  top: number
  width: number
  height: number
  contentOffset: number
  showLabel: boolean
  continuesAbove: boolean
  continuesBelow: boolean
}

const pageRuns = new WeakMap<ProseMirrorNode, PageRun[]>()
const markers = shallowRef<Marker[]>([])
const hoveredGroup = shallowRef<string | null>(null)
let measuredContent: Fragment | undefined
let origin: DOMRect | undefined
let pointer: { x: number; y: number } | undefined
let workspace: HTMLElement | null | undefined
let observer: ResizeObserver | undefined
let frame = 0

const runsOnPage = (page: ProseMirrorNode) => {
  const cached = pageRuns.get(page)
  if (cached) return cached
  const runs: PageRun[] = []
  page.forEach((block, offset, index) => {
    const id = readPaginationGroupId(block)
    if (!id) return
    const visibleOffset = isHiddenBlock(block) ? null : offset
    const previous = runs.at(-1)
    if (previous?.id === id && previous.to === index) {
      previous.to = index + 1
      previous.firstOffset ??= visibleOffset
      previous.lastOffset = visibleOffset ?? previous.lastOffset
    } else {
      runs.push({ id, from: index, to: index + 1, firstOffset: visibleOffset, lastOffset: visibleOffset })
    }
  })
  pageRuns.set(page, runs)
  return runs
}

const updateHover = () => {
  if (!pointer || !origin) {
    hoveredGroup.value = null
    return
  }
  const x = pointer.x - origin.left
  const y = pointer.y - origin.top
  hoveredGroup.value = markers.value.find(marker =>
    y >= marker.top && y < marker.top + marker.height
    && x >= marker.left - (marker.showLabel ? 28 : 0) && x <= marker.left + marker.width,
  )?.group ?? null
}

const measure = () => {
  frame = 0
  if (!layer.value || props.editor.isDestroyed) return
  const { state, view } = props.editor
  measuredContent = state.doc.content
  const { pages } = documentLayout(state.doc)
  const elements = documentPageElements(view.dom)
  origin = layer.value.getBoundingClientRect()
  const next: Marker[] = []

  // The layer is outside the editor's content DOM. Measure only groups near the viewport.
  for (const [index, bounds] of visibleDocumentPages(elements)) {
    const page = pages[index]
    if (!page) continue
    const runs = runsOnPage(page.node)
    if (runs.length === 0) continue
    const content = elements[index]?.querySelector('[data-page-content]')
    if (!content) continue
    const style = getComputedStyle(content)
    const paddingLeft = Number.parseFloat(style.paddingLeft)
    const contentLeft = bounds.left + paddingLeft
    const contentRight = bounds.right - Number.parseFloat(style.paddingRight)
    const bracketLeft = Math.max(bounds.left + 2, contentLeft - 14)

    for (const run of runs) {
      if (run.firstOffset === null || run.lastOffset === null) continue
      const first = view.nodeDOM(page.pos + 1 + run.firstOffset)
      const last = view.nodeDOM(page.pos + 1 + run.lastOffset)
      if (!(first instanceof HTMLElement) || !(last instanceof HTMLElement)) continue
      const top = Math.max(bounds.top, first.getBoundingClientRect().top)
      const bottom = Math.min(bounds.bottom, last.getBoundingClientRect().bottom)
      if (bottom <= top) continue

      const spans = run.from === 0 || run.to === page.node.childCount
        ? paginationGroupSpans(pages, page, run.from)
        : []
      const start = spans[0]
      next.push({
        key: `${index}:${run.from}`,
        group: start ? `${start.page.index}:${start.from}` : `${index}:${run.from}`,
        left: bracketLeft - origin.left,
        top: top - origin.top,
        width: Math.max(7, contentRight - bracketLeft),
        height: bottom - top,
        contentOffset: Math.max(0, contentLeft - bracketLeft),
        showLabel: paddingLeft >= 44,
        continuesAbove: start !== undefined && start.page !== page,
        continuesBelow: spans.length > 0 && spans.at(-1)?.page !== page,
      })
    }
  }

  markers.value = next
  updateHover()
}

const requestMeasure = () => {
  if (!frame) frame = requestAnimationFrame(measure)
}

const onTransaction = () => {
  if (props.editor.state.doc.content !== measuredContent) requestMeasure()
}

const onPointerMove = (event: PointerEvent) => {
  if (event.pointerType === 'touch') return
  pointer = { x: event.clientX, y: event.clientY }
  updateHover()
}

const onPointerLeave = () => {
  pointer = undefined
  updateHover()
}

onMounted(() => {
  const { editor } = props
  workspace = layer.value?.parentElement
  editor.on('transaction', onTransaction)
  workspace?.addEventListener('pointermove', onPointerMove)
  workspace?.addEventListener('pointerleave', onPointerLeave)
  window.addEventListener('scroll', requestMeasure, { capture: true, passive: true })
  window.addEventListener('resize', requestMeasure)
  observer = new ResizeObserver(requestMeasure)
  observer.observe(editor.view.dom)
  requestMeasure()
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  observer?.disconnect()
  props.editor.off('transaction', onTransaction)
  workspace?.removeEventListener('pointermove', onPointerMove)
  workspace?.removeEventListener('pointerleave', onPointerLeave)
  window.removeEventListener('scroll', requestMeasure, true)
  window.removeEventListener('resize', requestMeasure)
})
</script>

<template>
  <div ref="layer" class="word-pagination-group-layer" aria-hidden="true">
    <div
      v-for="marker in markers"
      :key="marker.key"
      class="word-pagination-group"
      :class="{
        'is-active': marker.group === hoveredGroup,
        'continues-above': marker.continuesAbove,
        'continues-below': marker.continuesBelow,
      }"
      :style="{
        left: marker.left + 'px',
        top: marker.top + 'px',
        width: marker.width + 'px',
        height: marker.height + 'px',
        '--group-content-offset': marker.contentOffset + 'px',
      }"
    >
      <span class="word-pagination-group-bracket">
        <span v-if="marker.showLabel" class="word-pagination-group-label">组合</span>
      </span>
    </div>
  </div>
</template>

<style scoped>
.word-pagination-group-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  user-select: none;
}

.word-pagination-group {
  position: absolute;
  color: #4e6f9e;
}

.word-pagination-group.is-active {
  color: #1956a8;
}

.word-pagination-group.is-active::before {
  position: absolute;
  inset: 0 0 0 var(--group-content-offset);
  border-radius: 3px;
  background: rgb(53 112 195 / 8%);
  content: '';
}

.word-pagination-group-bracket {
  position: absolute;
  inset: 0 auto 0 0;
  width: 7px;
  border: 1px solid currentColor;
  border-right: 0;
  border-radius: 2px 0 0 2px;
}

.continues-above .word-pagination-group-bracket {
  border-top: 0;
  border-top-left-radius: 0;
}

.continues-below .word-pagination-group-bracket {
  border-bottom: 0;
  border-bottom-left-radius: 0;
}

.word-pagination-group-label {
  position: absolute;
  top: 1px;
  right: calc(100% + 5px);
  font: 500 11px/1.5 system-ui, sans-serif;
  white-space: nowrap;
}

@media print {
  .word-pagination-group-layer {
    display: none;
  }
}
</style>
