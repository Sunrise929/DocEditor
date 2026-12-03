<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { isRibbonAbilityId, type RibbonAbilityId } from '../WordControls/ribbonAbilities'
import WordRibbonAbilityVisual from './WordRibbonAbilityVisual.vue'
import WordRibbonAreaControls from './WordRibbonAreaControls.vue'
import { arrangeRibbonAbilityRows, ribbonAreaLayoutStyle, type RibbonAreaLayout } from './ribbonAreaLayout'

const abilityIds = defineModel<RibbonAbilityId[]>('abilityIds', { required: true })
const layout = defineModel<RibbonAreaLayout>('layout', { required: true })
const arrangedRows = computed(() => arrangeRibbonAbilityRows(abilityIds.value, layout.value))
const strip = ref<HTMLElement>()
const draggedId = ref<RibbonAbilityId>()
type RowPosition = { row: number; index: number }
const insertion = ref<RowPosition & { id?: RibbonAbilityId; after: boolean }>()

const move = (id: RibbonAbilityId, destination: RowPosition) => {
  const rows = arrangedRows.value.map(row => [...row])
  const sourceRow = rows.findIndex(row => row.includes(id))
  const from = rows[sourceRow]
  const to = rows[destination.row]
  if (!from || !to) return

  const sourceIndex = from.indexOf(id)
  const targetIndex = destination.index - Number(from === to && sourceIndex < destination.index)
  if (from === to && sourceIndex === targetIndex) return
  from.splice(sourceIndex, 1)
  to.splice(targetIndex, 0, id)
  abilityIds.value = rows.flat()
  if (layout.value.rows > 1) layout.value = { ...layout.value, rowSizes: rows.map(row => row.length) }
}

const moveByKey = async (id: RibbonAbilityId, offset: number) => {
  const target = abilityIds.value[abilityIds.value.indexOf(id) + offset]
  if (!target) return
  const row = arrangedRows.value.findIndex(items => items.includes(target))
  const targetIndex = arrangedRows.value[row]?.indexOf(target)
  if (targetIndex === undefined) return

  move(id, { row, index: targetIndex + Number(offset > 0) })
  await nextTick()
  strip.value?.querySelector<HTMLElement>(`[data-ability-id="${id}"]`)?.focus()
}

const startDrag = (event: DragEvent, id: RibbonAbilityId) => {
  if (!event.dataTransfer) return
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', id)
  draggedId.value = id
}

const endDrag = () => {
  draggedId.value = undefined
  insertion.value = undefined
}

const updateInsertion = (event: DragEvent) => {
  if (!draggedId.value || !strip.value) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  const rows = [...strip.value.querySelectorAll<HTMLElement>('.word-ribbon-area-row')]
  const nearestRow = rows.reduce<{ row: HTMLElement; distance: number } | undefined>((nearest, row) => {
    const rect = row.getBoundingClientRect()
    const distance = Math.abs(event.clientY - (rect.top + rect.height / 2))
    return !nearest || distance < nearest.distance ? { row, distance } : nearest
  }, undefined)?.row
  if (!nearestRow) return

  const items = [...nearestRow.querySelectorAll<HTMLElement>('[data-ability-id]')]
  const nextIndex = items.findIndex(item => {
    const rect = item.getBoundingClientRect()
    return event.clientX < rect.left + rect.width / 2
  })
  const after = nextIndex < 0
  const id = (after ? items.at(-1) : items[nextIndex])?.dataset.abilityId
  insertion.value = {
    row: Number(nearestRow.dataset.rowIndex),
    index: after ? items.length : nextIndex,
    id: isRibbonAbilityId(id) ? id : undefined,
    after,
  }
}

const clearInsertionOnLeave = (event: DragEvent) => {
  if (!(event.relatedTarget instanceof Node) || !strip.value?.contains(event.relatedTarget)) {
    insertion.value = undefined
  }
}

const drop = (event: DragEvent) => {
  if (!draggedId.value) return
  updateInsertion(event)
  if (insertion.value) move(draggedId.value, insertion.value)
  endDrag()
}
</script>

<template>
  <div
    ref="strip"
    class="word-ribbon-ability-preview"
    :style="ribbonAreaLayoutStyle"
    @dragover="updateInsertion"
    @dragleave="clearInsertionOnLeave"
    @drop="drop"
  >
    <WordRibbonAreaControls v-if="abilityIds.length" :ability-ids="abilityIds" :layout="layout">
      <template #default="{ ability, buttonHeight, labelPlacement }">
        <div
          class="word-ribbon-sortable-ability"
          :class="{
            'is-dragging': draggedId === ability.id,
            'insert-before': insertion?.id === ability.id && !insertion.after,
            'insert-after': insertion?.id === ability.id && insertion.after,
          }"
          :data-ability-id="ability.id"
          :aria-label="ability.label"
          :title="labelPlacement === 'tooltip' ? ability.label : undefined"
          role="group"
          tabindex="0"
          draggable="true"
          @dragstart="startDrag($event, ability.id)"
          @dragend="endDrag"
          @keydown.left.prevent="moveByKey(ability.id, -1)"
          @keydown.right.prevent="moveByKey(ability.id, 1)"
        >
          <WordRibbonAbilityVisual
            :ability="ability"
            :button-height="buttonHeight"
            :label-placement="labelPlacement"
          />
        </div>
      </template>
      <template #emptyRow="{ rowIndex }">
        <span v-if="insertion?.row === rowIndex" class="word-ribbon-preview-empty-row-marker" />
      </template>
    </WordRibbonAreaControls>
    <div v-else class="word-ribbon-ability-preview-empty">选择能力后预览</div>
  </div>
</template>

<style scoped>
.word-ribbon-ability-preview {
  width: max-content;
  max-width: 100%;
  overflow: auto hidden;
  padding: 10px 14px;
  border: 1px solid #e0e6ef;
  border-radius: 6px;
  background: #fafbfd;
}

.word-ribbon-ability-preview-empty {
  display: flex;
  height: var(--word-ribbon-area-height);
  align-items: center;
  color: #687181;
}

.word-ribbon-sortable-ability {
  position: relative;
  display: flex;
  flex: none;
  border-radius: 4px;
  background: #fff;
  outline: 1px solid #e0e6ef;
  outline-offset: -1px;
  cursor: grab;
}

.word-ribbon-sortable-ability:is(:hover, :focus-visible) {
  background: #edf3fc;
  outline: 1px solid #b6d1f6;
}

.word-ribbon-sortable-ability:has(.word-control-selector):not(:focus-visible) {
  background: transparent;
  outline: none;
}

.word-ribbon-sortable-ability.is-dragging {
  opacity: 0.5;
}

.word-ribbon-sortable-ability:is(.insert-before, .insert-after)::after {
  position: absolute;
  inset-block: 0;
  inset-inline-start: -2px;
  width: 2px;
  border-radius: 2px;
  background: #185abd;
  content: "";
}

.word-ribbon-sortable-ability.insert-after::after {
  inset-inline: auto -2px;
}

.word-ribbon-preview-empty-row-marker {
  width: 2px;
  height: 100%;
  border-radius: 2px;
  background: #185abd;
}
</style>
