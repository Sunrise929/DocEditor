<script setup lang="ts">
import { cellAlignmentButtons, ToggleCellAlignmentButton } from '../WordControls/cellAlignmentButtons'
</script>

<template>
  <div class="word-cell-alignment" role="group" aria-label="单元格对齐">
    <div class="word-cell-alignment-grid">
      <component :is="button" v-for="button in cellAlignmentButtons" :key="button.name" label-placement="tooltip" :button-height="22" />
    </div>
    <span class="word-cell-alignment-divider" aria-hidden="true" />
    <span class="word-cell-alignment-switch"><ToggleCellAlignmentButton label-placement="tooltip" :button-height="22" /></span>
  </div>
</template>

<style scoped>
.word-cell-alignment {
  display: flex;
  align-items: center;
  gap: 10px;
}

.word-cell-alignment-grid {
  display: grid;
  grid-template-columns: repeat(3, 24px);
  gap: 2px;
}

.word-cell-alignment-switch {
  display: flex;
  transform: translateY(calc((var(--word-cell-line-button-height, 24px) + var(--word-cell-line-row-gap, 4px)) / -2));
}

.word-cell-alignment-divider {
  align-self: stretch;
  margin-block: 3px;
  border-left: 1px solid #dfe3e8;
}
</style>
