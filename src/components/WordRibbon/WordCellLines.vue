<script setup lang="ts">
import { cellLineButtons, ToggleGridlinesButton } from '../WordControls/cellLineButtons'
</script>

<template>
  <div class="word-cell-lines">
    <component :is="button" v-for="button in cellLineButtons" :key="button.name" label-placement="tooltip" :button-height="24" />
    <ToggleGridlinesButton label-placement="tooltip" :button-height="24" />
  </div>
</template>

<style scoped>
.word-cell-lines {
  display: grid;
  grid-template-columns: repeat(4, 28px);
  gap: var(--word-cell-line-row-gap, 4px) 2px;
}
</style>
