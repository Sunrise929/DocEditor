<script setup lang="ts">
import type { ControlLabelPlacement } from './controlLabelPlacement'
import './controlButton.css'

withDefaults(defineProps<{
  label: string
  placement: ControlLabelPlacement
  as?: 'span' | 'div'
  dropdown?: boolean
}>(), {
  as: 'span',
  dropdown: false,
})
</script>

<template>
  <component :is="as" class="word-control-content" :data-label-placement="placement">
    <slot />
    <span v-if="placement !== 'tooltip'" class="word-control-caption" aria-hidden="true">
      {{ label }}
      <span v-if="dropdown" class="word-style-chevron" />
    </span>
    <span v-else-if="dropdown" class="word-style-chevron" aria-hidden="true" />
  </component>
</template>
