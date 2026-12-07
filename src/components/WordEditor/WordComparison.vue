<script setup lang="ts">
import type { Editor } from '@tiptap/core'
import { Node } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'
import { AddMarkStep, DocAttrStep, RemoveMarkStep } from '@tiptap/pm/transform'
import type { Decoration } from '@tiptap/pm/view'
import { ElButton, ElDialog } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/dialog/style/css'
import { nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { comparisonHighlightsKey } from './comparisonHighlights'
import { paginationReflowKey } from './paginationReflow'
import ComparisonTablePreview from './ComparisonTablePreview.vue'
import { comparisonValueLabel } from './comparisonValueLabels'
import { compareDocuments, type ChangeDetail, type DocumentChange } from './documentComparison'
import { documentLayout, documentPageElements, pageAtPosition } from './documentSections'
import { localDocumentRevision, readLocalDocument } from './localDocument'
import { visibleDocumentPages } from './visibleDocumentPages'

const props = defineProps<{ editor: Editor; commentLaneVisible: boolean }>()
const emit = defineEmits<{ close: [] }>()

type PageCard = { id: number; gap: number }
type CardPage = { index: number; left: number; top: number; height: number; cards: PageCard[] }
const layer = useTemplateRef<HTMLElement>('layer')
const cardsByPage = shallowRef<CardPage[]>([])
const header = shallowRef<{ left: number; top: number }>()
const changes = shallowRef<DocumentChange[]>([])
const openDetail = shallowRef<DocumentChange>()
const detailsVisible = ref(false)
const active = ref<number | null>(null)
const pending = ref(false)
const message = ref('')
const kinds = { insert: '新增', delete: '删除', edit: '修改', format: '格式', move: '移动' } as const
const refreshDelay = 5000
const cardTopInset = 64

let baseline: Node | undefined
let editorElement: HTMLElement
let resizeObserver: ResizeObserver | undefined
let frame = 0
let refreshTimer = 0

const lanePosition = (left: number, top: number) => ({
  top: `${top}px`,
  left: `calc(${left}px + var(--word-comment-lane) + 12px)`,
})

const cardElement = (id: number) => layer.value?.querySelector<HTMLElement>(`[data-change-card="${id}"]`)
const highlights = () => comparisonHighlightsKey.getState(props.editor.state)?.base
const pointFor = (range: Decoration) => range.from + (range.spec.inline ? 0 : 1)

const topFor = (range: Decoration) => {
  const { view } = props.editor
  const element = range.spec.inline ? undefined : view.nodeDOM(range.from)
  return element instanceof HTMLElement ? element.getBoundingClientRect().top : view.coordsAtPos(pointFor(range), 1).top
}

const measure = () => {
  frame = 0
  if (!layer.value || props.editor.isDestroyed) return
  const { state, view } = props.editor
  const { pages } = documentLayout(state.doc)
  const visible = visibleDocumentPages(documentPageElements(view.dom))
  const origin = layer.value.getBoundingClientRect()
  const base = highlights()
  const canvas = layer.value.closest('.word-editor-canvas')
  const styles = canvas && getComputedStyle(canvas)
  const ribbonBottom = Number.parseFloat(styles?.getPropertyValue('--word-ribbon-bottom') || '0')
  const ruler = canvas?.querySelector('.word-horizontal-ruler-shell')
  const chromeBottom = ribbonBottom + (ruler?.getBoundingClientRect().height ?? 0)
  const headerPage = [...visible.values()].find(bounds => bounds.bottom > chromeBottom + 48)
  header.value = headerPage ? {
    left: headerPage.right - origin.left,
    top: Math.max(headerPage.top - 34, chromeBottom + 6) - origin.top,
  } : undefined

  cardsByPage.value = Array.from(visible, ([index, bounds]): CardPage | undefined => {
    const page = pages[index]
    if (!base || !page) return undefined
    const ranges = base.find(page.pos, page.pos + page.node.nodeSize - 1)
    const seen = new Set<number>()
    const cards: PageCard[] = []
    let occupied = 0
    for (const range of ranges.sort((a, b) => a.from - b.from)) {
      if (range.from < page.pos) continue
      for (const id of range.spec.ids as number[]) {
        if (seen.has(id) || !changes.value[id]) continue
        seen.add(id)
        const height = cardElement(id)?.offsetHeight ?? 70
        const target = Math.min(Math.max(topFor(range) - bounds.top, cardTopInset), bounds.height - height - 4)
        const gap = Math.max(0, Math.round(target - occupied))
        cards.push({ id, gap })
        occupied += gap + height + 8
      }
    }
    return cards.length ? { index, left: bounds.right - origin.left, top: bounds.top - origin.top, height: bounds.height, cards } : undefined
  }).filter((page): page is CardPage => Boolean(page))
}

const requestMeasure = () => {
  if (!frame) frame = requestAnimationFrame(measure)
}

const setHighlights = (results: DocumentChange[]) => {
  const { view, state } = props.editor
  view.dispatch(state.tr.setMeta(comparisonHighlightsKey, { changes: results }).setMeta('addToHistory', false))
  active.value = null
}

const compute = () => {
  window.clearTimeout(refreshTimer)
  refreshTimer = 0
  if (props.editor.isDestroyed) return
  try {
    changes.value = baseline ? compareDocuments(baseline, props.editor.state.doc) : []
  } catch (error) {
    console.error('Document comparison failed', error)
    message.value = '无法完成比对，请重新打开后再试。'
    changes.value = []
  }
  pending.value = false
  setHighlights(changes.value)
  void nextTick(requestMeasure)
}

const loadSavedDocument = () => {
  baseline = undefined
  message.value = ''
  try {
    const { schema } = props.editor
    const content = readLocalDocument(schema)
    if (content) baseline = schema.nodeFromJSON(content)
    else message.value = '请先保存文档，再比对后续改动。'
  } catch {
    message.value = '无法读取已保存的文档。'
  }
  compute()
}

const scheduleComparison = () => {
  if (!baseline) return
  pending.value = true
  window.clearTimeout(refreshTimer)
  if (!props.editor.view.composing) refreshTimer = window.setTimeout(compute, refreshDelay)
}

const onTransaction = ({ transaction, appendedTransactions }: { transaction: Transaction; appendedTransactions: Transaction[] }) => {
  if (!transaction.docChanged && !appendedTransactions.some(tr => tr.docChanged)) return
  requestMeasure()
  if (transaction.getMeta(paginationReflowKey)) return
  const steps = [transaction, ...appendedTransactions].flatMap(tr => tr.steps)
  const onlyComments = steps.every(step =>
    step instanceof DocAttrStep ? step.attr === 'commentThreads'
      : (step instanceof AddMarkStep || step instanceof RemoveMarkStep) && step.mark.type.name === 'comment')
  if (onlyComments) return
  scheduleComparison()
}

const onCompositionStart = () => window.clearTimeout(refreshTimer)
const onCompositionEnd = () => {
  if (pending.value) {
    window.clearTimeout(refreshTimer)
    refreshTimer = window.setTimeout(compute, refreshDelay)
  }
}

const selectChange = (id: number) => {
  if (!changes.value[id]) return
  const { state, view } = props.editor
  active.value = id
  view.dispatch(state.tr.setMeta(comparisonHighlightsKey, { active: id }).setMeta('addToHistory', false))
}

const scrollToCard = async (id: number) => {
  await nextTick()
  requestAnimationFrame(() => cardElement(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }))
}

const goToChange = (id: number) => {
  const range = highlights()?.find(undefined, undefined, spec => spec.ids.includes(id))[0]
  if (!range) return false
  selectChange(id)
  const { view, state } = props.editor
  const target = range.spec.inline ? view.domAtPos(pointFor(range), 1).node : view.nodeDOM(range.from)
  const page = pageAtPosition(state.doc, pointFor(range))
  const element = (target instanceof Element ? target : target?.parentElement)
    ?? (page ? documentPageElements(view.dom)[page.index] : undefined)
  element?.scrollIntoView({ block: 'center', inline: 'nearest' })
  requestMeasure()
  void scrollToCard(id)
  return true
}

const navigate = (direction: 1 | -1) => {
  const count = changes.value.length
  const start = active.value ?? (direction === 1 ? count - 1 : 0)
  for (let offset = 1; offset <= count; offset++) {
    const id = (start + offset * direction + count) % count
    if (goToChange(id)) break
  }
}

const onTextClick = (event: MouseEvent) => {
  if (!(event.target instanceof Element)) return
  const value = event.target.closest('[data-document-change]')?.getAttribute('data-document-change')
  if (!value) return
  const ids = value.split(' ').map(Number)
  const index = active.value === null ? -1 : ids.indexOf(active.value)
  const id = ids[(index + 1) % ids.length]!
  selectChange(id)
  void scrollToCard(id)
}

const showDetails = (id: number) => {
  selectChange(id)
  openDetail.value = changes.value[id]
  detailsVisible.value = true
}

const isTableSnapshot = (value: unknown): value is Node => value instanceof Node && value.type.name === 'table'

const brief = (detail: ChangeDetail) => {
  if (detail.sample !== undefined) return detail.sample.trim() || detail.label
  const value = detail.after ?? detail.before
  if (value instanceof Node) return value.textContent.slice(0, 120) || detail.label
  if (value !== null && typeof value === 'object') return detail.label
  return detail.kind === 'move' ? detail.label
    : `${detail.label} ${comparisonValueLabel(detail, detail.before)} → ${comparisonValueLabel(detail, detail.after)}`
}

watch(localDocumentRevision, loadSavedDocument)
watch(() => props.commentLaneVisible, requestMeasure)
onMounted(() => {
  const { editor } = props
  editorElement = editor.view.dom
  editor.on('transaction', onTransaction)
  editorElement.addEventListener('click', onTextClick)
  editorElement.addEventListener('compositionstart', onCompositionStart)
  editorElement.addEventListener('compositionend', onCompositionEnd)
  window.addEventListener('scroll', requestMeasure, { capture: true, passive: true })
  window.addEventListener('resize', requestMeasure)
  resizeObserver = new ResizeObserver(requestMeasure)
  resizeObserver.observe(editorElement)
  loadSavedDocument()
})
onBeforeUnmount(() => {
  const { editor } = props
  window.clearTimeout(refreshTimer)
  cancelAnimationFrame(frame)
  editor.off('transaction', onTransaction)
  editorElement.removeEventListener('click', onTextClick)
  editorElement.removeEventListener('compositionstart', onCompositionStart)
  editorElement.removeEventListener('compositionend', onCompositionEnd)
  window.removeEventListener('scroll', requestMeasure, true)
  window.removeEventListener('resize', requestMeasure)
  resizeObserver?.disconnect()
  if (!editor.isDestroyed) setHighlights([])
})
</script>

<template>
  <aside ref="layer" class="word-comparison-layer" aria-label="变动比对">
    <div v-if="header" class="word-comparison-status" :style="lanePosition(header.left, header.top)">
      <div class="word-comparison-status-row">
        <strong>变动比对</strong>
        <div class="word-comparison-nav">
          <button type="button" :disabled="!changes.length" aria-label="上一项变动" title="上一项变动" @click="navigate(-1)">↑</button>
          <button type="button" :disabled="!changes.length" aria-label="下一项变动" title="下一项变动" @click="navigate(1)">↓</button>
          <button type="button" aria-label="关闭变动比对" title="关闭变动比对" @click="emit('close')">×</button>
        </div>
      </div>
      <div class="word-comparison-caption" role="status">
        {{ message || (changes.length ? `共 ${changes.length} 项变动` : pending ? '' : '与已保存文档一致') }}
        <span v-if="pending" class="word-comparison-pending">有新改动，停止编辑后5秒更新</span>
      </div>
    </div>

    <section
      v-for="page in cardsByPage"
      :key="page.index"
      class="word-comparison-page"
      :aria-label="`第 ${page.index + 1} 页的变动`"
      :style="{ ...lanePosition(page.left, page.top), maxHeight: page.height + 'px' }"
    >
      <article
        v-for="{ id, gap } in page.cards"
        :key="id"
        class="word-comparison-card"
        :class="{ 'is-active': id === active }"
        :data-change-card="id"
        :data-change-kind="changes[id]?.details[0]?.kind"
        :style="{ marginTop: gap + 'px' }"
      >
        <template v-if="changes[id]">
          <button class="word-comparison-card-main" type="button" :aria-pressed="id === active" @click="goToChange(id)">
            <span class="word-comparison-card-label">
              <strong>{{ changes[id].label }}</strong>
              <span>{{ kinds[changes[id].details[0]!.kind] }}</span>
            </span>
            <span class="word-comparison-summary">{{ brief(changes[id].details[0]!) }}</span>
          </button>
          <button class="word-comparison-detail" type="button" @click="showDetails(id)">
            查看详情<span v-if="changes[id].details.length > 1"> · {{ changes[id].details.length }} 处</span>
          </button>
        </template>
      </article>
    </section>
  </aside>

  <ElDialog v-model="detailsVisible" append-to-body title="变动详情" width="min(680px, 94vw)" destroy-on-close @closed="openDetail = undefined">
    <div v-if="openDetail" class="word-comparison-details">
      <strong>{{ openDetail.label }}</strong>
      <section v-for="(detail, index) in openDetail.details" :key="index">
        <strong>{{ kinds[detail.kind] }} · {{ detail.label }}</strong>
        <div v-if="detail.sample && detail.label !== '内容'" class="word-comparison-caption">{{ detail.sample }}</div>
        <template v-if="isTableSnapshot(detail.before)">
          <div class="word-comparison-caption">原表</div>
          <ComparisonTablePreview :table="detail.before" label="原表" />
        </template>
        <template v-else-if="isTableSnapshot(detail.after)">
          <div class="word-comparison-caption">当前表格</div>
          <ComparisonTablePreview :table="detail.after" label="当前表格" />
        </template>
        <div v-else-if="detail.before !== undefined || detail.after !== undefined" class="word-comparison-values">
          <div v-if="detail.before !== undefined">
            <div class="word-comparison-caption">比对前</div>
            <div class="word-comparison-value">{{ comparisonValueLabel(detail, detail.before) }}</div>
          </div>
          <div v-if="detail.after !== undefined">
            <div class="word-comparison-caption">当前</div>
            <div class="word-comparison-value">{{ comparisonValueLabel(detail, detail.after) }}</div>
          </div>
        </div>
      </section>
    </div>
    <template #footer><ElButton @click="detailsVisible = false">关闭</ElButton></template>
  </ElDialog>
</template>

<style src="./WordComparison.css"></style>
