<script setup lang="ts">
import type { RibbonAbility } from '../WordControls/ribbonAbilities'
import type { ControlLabelPlacement } from '../WordControls/controlLabelPlacement'

withDefaults(defineProps<{
  ability: RibbonAbility
  buttonHeight?: number
  labelPlacement?: ControlLabelPlacement
  iconOnly?: boolean
}>(), {
  buttonHeight: 26,
  labelPlacement: 'tooltip',
  iconOnly: false,
})
</script>

<template>
  <div class="word-ribbon-ability-visual" :class="{ 'is-icon-only': iconOnly }" aria-hidden="true" inert>
    <span v-if="iconOnly && ability.iconText" class="word-ribbon-ability-icon-text">{{ ability.iconText }}</span>
    <component v-else :is="ability.component" :button-height="buttonHeight" :label-placement="labelPlacement" />
  </div>
</template>

<style scoped>
.word-ribbon-ability-visual {
  display: flex;
}

.word-ribbon-ability-visual :deep(:is(.word-control-button, .word-style-button).el-button.is-disabled) {
  --el-button-disabled-text-color: var(--el-button-text-color);
}

.word-ribbon-ability-visual :deep(.el-input.is-disabled) {
  --el-disabled-text-color: var(--el-text-color-regular);
  --el-disabled-bg-color: var(--el-fill-color-blank);
}

.word-ribbon-ability-icon-text {
  color: #394150;
  font-size: 16px;
  line-height: 26px;
}

.word-ribbon-ability-visual.is-icon-only {
  width: 26px;
  flex: none;
  justify-content: center;
}

.word-ribbon-ability-visual.is-icon-only :deep(.word-control-button.el-button) {
  --word-control-icon-color: #394150;

  padding-inline: 0;
  background: transparent;
}

.word-ribbon-ability-visual.is-icon-only :deep(.word-style-chevron) {
  display: none;
}
</style>
