<script setup lang="ts">
import { computed } from 'vue'
import { resolveRibbonAbilities, type RibbonAbility, type RibbonAbilityId } from '../WordControls/ribbonAbilities'
import type { ControlLabelPlacement } from '../WordControls/controlLabelPlacement'
import {
  arrangeRibbonAbilityRows, ribbonAbilityColumnSpan, ribbonAreaButtonHeight, ribbonAreaLayoutStyle,
  type RibbonAreaLayout,
} from './ribbonAreaLayout'

const props = defineProps<{ abilityIds: readonly RibbonAbilityId[]; layout: RibbonAreaLayout }>()
defineSlots<{
  default?(props: { ability: RibbonAbility; buttonHeight: number; labelPlacement: ControlLabelPlacement }): unknown
  emptyRow?(props: { rowIndex: number }): unknown
}>()

const rows = computed(() => arrangeRibbonAbilityRows(props.abilityIds, props.layout).map(row => {
  let column = 0
  return resolveRibbonAbilities(row).map(ability => {
    const span = ribbonAbilityColumnSpan(ability.id, props.layout)
    const cell = { ability, column, span }
    column += span
    return cell
  })
}))
const columnCount = computed(() => Math.max(1, ...rows.value.map(row => {
  const last = row.at(-1)
  return last ? last.column + last.span : 0
})))
const buttonHeight = computed(() => ribbonAreaButtonHeight(props.layout.rows))
const compactTooltip = computed(() => props.layout.labelPlacement === 'tooltip')
const tooltipGrid = computed(() => compactTooltip.value && props.layout.rows > 1)
const labelPlacementFor = (ability: RibbonAbility) =>
  (props.layout.rows > 1 ? ability.multiRowLabelPlacement : undefined) ?? props.layout.labelPlacement

const compactButtonWidth = 'calc(var(--word-ribbon-tooltip-button-width) * 1px)'
const columnGap = 'var(--word-ribbon-area-column-gap)'
const tooltipTracks = computed(() => {
  if (!tooltipGrid.value) return undefined

  const gaps = new Map<number, string>()
  const selectors = rows.value.flat().filter(cell => cell.span > 1).sort((a, b) => a.span - b.span)

  // Set the shorter selector's gaps first. The longer span can use its remaining gaps to reach its width.
  for (const { ability, column, span } of selectors) {
    const referenceSpan = ability.tooltipColumns!.referenceSpan
    const gapColumns = Array.from({ length: span - 1 }, (_, index) => column + index)
    const remaining = gapColumns.filter(index => !gaps.has(index))
    if (!remaining.length) continue

    const reservedGaps = gapColumns.flatMap(index => gaps.get(index) ?? [])
    const width = `${referenceSpan} * var(--word-ribbon-reference-button-width) + ${referenceSpan - 1} * ${columnGap}`
    const deductions = [`${span} * ${compactButtonWidth}`, ...reservedGaps].join(' - ')
    const gap = `calc((${width} - ${deductions}) / ${remaining.length})`
    for (const index of remaining) gaps.set(index, gap)
  }

  // Alternating button and gap tracks let spanning controls include the gaps on both rows.
  return Array.from({ length: columnCount.value }, (_, index) => (
    index === columnCount.value - 1 ? compactButtonWidth : `${compactButtonWidth} ${gaps.get(index) ?? columnGap}`
  )).join(' ')
})

const areaStyle = computed(() => ({
  ...ribbonAreaLayoutStyle,
  '--word-control-height': buttonHeight.value,
  '--word-ribbon-area-columns': columnCount.value,
  '--word-ribbon-tooltip-button-width': props.layout.rows === 2 ? 30 : buttonHeight.value,
  '--word-ribbon-tooltip-chevron-size': props.layout.rows === 3 ? 4 : 6,
  '--word-ribbon-tooltip-tracks': tooltipTracks.value,
}))
</script>

<template>
  <div
    class="word-ribbon-area-content word-control-geometry"
    :class="{
      'is-multi-row': layout.rows > 1,
      'is-compact-tooltip': compactTooltip,
      'is-tooltip-grid': tooltipGrid,
    }"
    :data-rows="layout.rows"
    :style="areaStyle"
  >
    <div
      v-for="(row, index) in rows"
      :key="index"
      class="word-ribbon-area-row"
      :data-row-index="index"
      :style="{ height: buttonHeight + 'px' }"
    >
      <slot v-if="!row.length" name="emptyRow" :row-index="index" />
      <div
        v-for="{ ability, span, column } in row"
        :key="ability.id"
        class="word-ribbon-area-cell"
        :class="{ 'spans-columns': span > 1 }"
        :style="tooltipGrid ? { gridColumn: (2 * column + 1) + ' / span ' + (2 * span - 1) } : undefined"
      >
        <slot :ability="ability" :button-height="buttonHeight" :label-placement="labelPlacementFor(ability)">
          <component :is="ability.component" :button-height="buttonHeight" :label-placement="labelPlacementFor(ability)" />
        </slot>
      </div>
    </div>
  </div>
</template>

<style scoped>
.word-ribbon-area-content {
  --word-ribbon-area-column-gap: 4px;

  display: flex;
  width: max-content;
  height: var(--word-ribbon-area-height);
  flex-direction: column;
  gap: var(--word-ribbon-area-row-gap);
}

.word-ribbon-area-row {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--word-ribbon-area-column-gap);
}

.word-ribbon-area-content.is-multi-row {
  display: grid;
  grid-template-columns: repeat(var(--word-ribbon-area-columns), max-content);
  column-gap: var(--word-ribbon-area-column-gap);
}

.is-multi-row > .word-ribbon-area-row {
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  justify-items: start;
}

.word-ribbon-area-content.is-tooltip-grid {
  --word-ribbon-reference-button-width: calc((
    2 * var(--word-control-padding-inline)
    + var(--word-control-inner-height) * var(--word-control-icon-width) / var(--word-control-icon-height)
  ) * 1px);

  grid-template-columns: var(--word-ribbon-tooltip-tracks);
  column-gap: 0;
}

.is-tooltip-grid > .word-ribbon-area-row {
  justify-items: stretch;
  column-gap: 0;
}

.is-tooltip-grid .word-ribbon-area-cell,
.is-tooltip-grid .word-ribbon-area-cell :deep(.word-ribbon-sortable-ability),
.is-tooltip-grid .word-ribbon-area-cell :deep(.word-ribbon-ability-visual) {
  display: grid;
  min-width: 0;
}

.is-compact-tooltip :deep(.word-control-button.el-button) {
  --word-control-padding-inline: 1;
  --word-control-label-gap: 2;

  width: calc(var(--word-ribbon-tooltip-button-width) * 1px);
}

.is-compact-tooltip :deep(.word-control-button .word-control-content[data-label-placement="tooltip"]) {
  --word-ribbon-chevron-space: 0;
  --word-control-icon-space: min(
    var(--word-control-inner-height),
    calc(
      (var(--word-ribbon-tooltip-button-width) - var(--word-ribbon-chevron-space)
        - var(--word-control-padding-inline) * 2)
      * var(--word-control-icon-height) / var(--word-control-icon-width)
    )
  );
}

.is-compact-tooltip :deep(.word-control-button .word-control-content:has(> .word-style-chevron)) {
  --word-ribbon-chevron-space: calc(var(--word-ribbon-tooltip-chevron-size) + var(--word-control-label-gap));
}

.is-compact-tooltip :deep(.word-control-button .word-control-content > .word-style-chevron) {
  width: calc(var(--word-ribbon-tooltip-chevron-size) * 1px);
  height: calc(var(--word-ribbon-tooltip-chevron-size) * 1px);
  flex: none;
  margin-top: -2px;
}

.is-tooltip-grid .spans-columns :deep(:is(.word-control-selector-slot, .word-style-button.el-button, .word-font-size-control)) {
  width: 100%;
}

.is-tooltip-grid .spans-columns :deep(.word-control-selector-slot > .el-dropdown) {
  min-width: 0;
  flex: 1;
}

.word-ribbon-area-content[data-rows="2"] :deep(.word-control-selector[data-label-placement="tooltip"]) {
  --word-control-selector-height: var(--word-control-height);
}
</style>
