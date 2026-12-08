<script setup lang="ts">
import type { Editor } from '@tiptap/core'
import type { Fragment, Node as ProseMirrorNode } from '@tiptap/pm/model'
import { onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { documentLayout, documentPageElements } from './documentSections'
import { isHiddenBlock } from './hiddenBlocks'
import { isPageStartElement, pageStartBoundaries, pageStartFlags, type PageStartElementTarget } from './pageStartElements'
import { paginationGroupSpans, readPaginationGroupId } from './paginationGroups'
import { visibleDocumentPages } from './visibleDocumentPages'
import WordPageStartMarkerAction from './WordPageStartMarkerAction.vue'

const props = defineProps<{ editor: Editor; showGroups: boolean }>()
const layer = useTemplateRef<HTMLElement>('layer')

type PageRun = { id: string; from: number; to: number; firstIndex: number | null; firstOffset: number | null; lastOffset: number | null }
type Marker = {
  key: string
  group: string
  left: number
  top: number
  width: number
  height: number
  contentOffset: number
  showLabel: boolean
  startsPage: boolean
  showPageStartLabel: boolean
  firstPageStartTarget: PageStartElementTarget | null
  continuesAbove: boolean
  continuesBelow: boolean
}
type PageStartMarker = { target: PageStartElementTarget; left: number; top: number; compact: boolean }

const pageRuns = new WeakMap<ProseMirrorNode, PageRun[]>()
const markers = shallowRef<Marker[]>([])
const pageStartMarkers = shallowRef<PageStartMarker[]>([])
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
      if (visibleOffset !== null) previous.firstIndex ??= index
      previous.firstOffset ??= visibleOffset
      previous.lastOffset = visibleOffset ?? previous.lastOffset
    } else {
      runs.push({
        id, from: index, to: index + 1, firstIndex: visibleOffset === null ? null : index,
        firstOffset: visibleOffset, lastOffset: visibleOffset,
      })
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
  const boundaries = pageStartBoundaries(state.doc)
  const elements = documentPageElements(view.dom)
  origin = layer.value.getBoundingClientRect()
  const next: Marker[] = []
  const pageStarts: PageStartMarker[] = []

  // The layer is outside the editor's content DOM. Measure only groups near the viewport.
  for (const [index, bounds] of visibleDocumentPages(elements)) {
    const page = pages[index]
    if (!page) continue
    const runs = props.showGroups ? runsOnPage(page.node) : []
    const flags = pageStartFlags(page.node)
    if (!runs.length && !flags.length) continue
    const content = elements[index]?.querySelector('[data-page-content]')
    if (!content) continue
    const style = getComputedStyle(content)
    const paddingLeft = Number.parseFloat(style.paddingLeft)
    const contentLeft = bounds.left + paddingLeft
    const contentRight = bounds.right - Number.parseFloat(style.paddingRight)
    const bracketLeft = Math.max(bounds.left + 2, contentLeft - 14)
    const groupStarts = new Set(boundaries.get(index)?.filter(boundary => boundary.group).map(boundary => boundary.firstVisible))
    const showPageStartLabel = paddingLeft >= 72

    for (const flag of flags) {
      if (props.showGroups && showPageStartLabel && groupStarts.has(flag.index)) continue
      const pos = page.pos + 1 + flag.offset
      const element = view.nodeDOM(pos)
      if (!(element instanceof HTMLElement)) continue
      const top = element.getBoundingClientRect().top
      if (top >= bounds.bottom || top < bounds.top) continue
      pageStarts.push({
        target: { node: page.node.child(flag.index), pos },
        left: Math.max(bounds.left + 16, contentLeft - 20) - origin.left,
        top: top - origin.top + 3,
        compact: paddingLeft < 64,
      })
    }

    for (const run of runs) {
      if (run.firstIndex === null || run.firstOffset === null || run.lastOffset === null) continue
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
      const startsPage = groupStarts.has(run.firstIndex)
      const firstNode = page.node.child(run.firstIndex)
      next.push({
        key: `${index}:${run.from}`,
        group: start ? `${start.page.index}:${start.from}` : `${index}:${run.from}`,
        left: bracketLeft - origin.left,
        top: top - origin.top,
        width: Math.max(7, contentRight - bracketLeft),
        height: bottom - top,
        contentOffset: Math.max(0, contentLeft - bracketLeft),
        showLabel: paddingLeft >= 44,
        startsPage,
        showPageStartLabel: startsPage && showPageStartLabel,
        firstPageStartTarget: startsPage && isPageStartElement(firstNode)
          ? { node: firstNode, pos: page.pos + 1 + run.firstOffset }
          : null,
        continuesAbove: start !== undefined && start.page !== page,
        continuesBelow: spans.length > 0 && spans.at(-1)?.page !== page,
      })
    }
  }

  markers.value = next
  pageStartMarkers.value = pageStarts
  updateHover()
}

const requestMeasure = () => {
  if (!frame) frame = requestAnimationFrame(measure)
}

watch(() => props.showGroups, requestMeasure)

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
  <div ref="layer" class="word-pagination-markers-layer">
    <span
      v-for="marker in pageStartMarkers"
      :key="marker.target.pos"
      class="word-page-start-marker"
      :style="{ left: marker.left + 'px', top: marker.top + 'px' }"
    >
      <WordPageStartMarkerAction :editor="editor" :target="marker.target">
        <span aria-hidden="true">↥</span><span v-if="!marker.compact">页首</span>
      </WordPageStartMarkerAction>
    </span>
    <div v-if="showGroups" class="word-pagination-group-layer">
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
          <span v-if="marker.showPageStartLabel" class="word-pagination-group-label word-page-start-marker">
            <span v-if="marker.firstPageStartTarget" class="word-page-start-first-element" aria-hidden="true">↥</span>
            <span>组合 ·</span>
            <span class="word-page-start-status">
              <WordPageStartMarkerAction
                v-if="marker.firstPageStartTarget"
                :editor="editor"
                :target="marker.firstPageStartTarget"
                inline
              >页首</WordPageStartMarkerAction>
              <template v-else>页首</template>
            </span>
          </span>
          <span v-else-if="marker.showLabel" class="word-pagination-group-label">组合</span>
          <span v-if="marker.startsPage && !marker.showPageStartLabel" class="word-page-start-bracket-icon">↥</span>
        </span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.word-pagination-markers-layer {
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

.word-page-start-marker {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border: 1px solid #c7dfd5;
  border-radius: 4px;
  background: #edf6f2;
  color: #246655;
  font: 500 11px/1.5 system-ui, sans-serif;
  white-space: nowrap;
  transform: translateX(-100%);
}

.word-pagination-group-label.word-page-start-marker {
  right: calc(100% + 2px);
  padding: 0 4px;
  color: inherit;
  transform: none;
}

.word-page-start-status,
.word-page-start-first-element,
.word-page-start-bracket-icon {
  color: #246655;
}

.word-page-start-first-element {
  position: absolute;
  left: calc(100% + 4px);
  bottom: 100%;
}

.word-page-start-bracket-icon {
  position: absolute;
  top: -13px;
  left: -4px;
  font: 500 11px/1 system-ui, sans-serif;
}

@media print {
  .word-pagination-markers-layer {
    display: none;
  }
}
</style>
