<script setup lang="ts">
import { paragraphAlignmentButtons } from '../WordControls/paragraphAlignmentButtons'
</script>

<template>
  <div class="word-paragraph-alignment" role="group" aria-label="段落对齐">
    <component :is="button" v-for="button in paragraphAlignmentButtons" :key="button.name" label-placement="tooltip" :button-height="26" />
  </div>
</template>

<style scoped>
.word-paragraph-alignment {
  display: flex;
  gap: 3px;
}
</style>
