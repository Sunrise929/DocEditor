<script setup lang="ts">
import { DOMSerializer, type Node } from '@tiptap/pm/model'
import { useTemplateRef, watchEffect } from 'vue'
import { tableCellPerimeters } from './tableBorders'

const props = defineProps<{ table: Node; label: string }>()
const host = useTemplateRef<HTMLElement>('host')

watchEffect(() => {
  if (!host.value) return
  const node = props.table
  const rendered = DOMSerializer.fromSchema(node.type.schema).serializeNode(node)
  const table = rendered instanceof HTMLTableElement ? rendered
    : rendered instanceof Element ? rendered.querySelector('table') : null
  if (table) {
    const perimeter = tableCellPerimeters(node)
    node.forEach((row, rowOffset, rowIndex) => {
      row.forEach((_cell, cellOffset, cellIndex) => {
        const sides = perimeter.get(rowOffset + 1 + cellOffset)
        if (sides) table.rows[rowIndex]?.cells[cellIndex]?.setAttribute('data-table-perimeter', [...sides].join(' '))
      })
    })
  }
  host.value.replaceChildren(rendered)
})
</script>

<template>
  <div class="word-comparison-table-preview" role="region" :aria-label="label" tabindex="0">
    <div ref="host" inert />
  </div>
</template>

<style scoped>
.word-comparison-table-preview {
  --word-table-gridline-color: #cbd0d8;

  max-height: 380px;
  overflow: auto;
  margin-top: 4px;
  padding: 8px;
  border: 1px solid #e0e6ee;
  border-radius: 4px;
  background: #fff;
  overflow-wrap: anywhere;
}

.word-comparison-table-preview :deep([data-number-marker]) {
  position: static;
  display: inline-block;
  inline-size: auto;
  margin-inline-end: 0.4em;
  padding-inline-end: 0;
}
</style>
