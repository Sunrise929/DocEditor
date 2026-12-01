<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { onBeforeUnmount, ref } from 'vue'
import { PageMarginsButton, ParagraphAlignLeftButton, RulerToggleButton, wordControls } from '../WordControls'

defineOptions({ name: 'WordRibbon' })

const panelPinned = defineModel<boolean>('panelPinned', { default: true })
const tabs = ['自定义', '临时'] as const
type RibbonTab = (typeof tabs)[number]
const activeTab = ref<RibbonTab | null>('自定义')

const previewControls = [
  { control: PageMarginsButton, placement: 'bottom' },
  { control: RulerToggleButton, placement: 'right' },
  { control: ParagraphAlignLeftButton, placement: 'tooltip' },
] as const

let singleClickTimer: ReturnType<typeof setTimeout> | null = null

const clearSingleClickTimer = () => {
  if (singleClickTimer === null) return
  window.clearTimeout(singleClickTimer)
  singleClickTimer = null
}

const pinPanel = (tab: RibbonTab) => {
  clearSingleClickTimer()
  activeTab.value = tab
  panelPinned.value = true
}

const handleTabClick = (tab: RibbonTab, event: MouseEvent) => {
  if (event.detail >= 2) {
    pinPanel(tab)
    return
  }

  clearSingleClickTimer()
  singleClickTimer = window.setTimeout(() => {
    activeTab.value = activeTab.value === tab ? null : tab
    panelPinned.value = false
    singleClickTimer = null
  }, 220)
}

onBeforeUnmount(clearSingleClickTimer)
</script>

<template>
  <div class="word-ribbon">
    <nav class="word-ribbon-tabs" role="tablist" aria-label="编辑器功能区">
      <ElButton
        v-for="tab in tabs"
        :id="'word-tab-' + tab"
        :key="tab"
        text
        class="word-ribbon-tab"
        :class="{ 'is-active': activeTab === tab }"
        role="tab"
        :aria-selected="activeTab === tab"
        :aria-controls="activeTab === tab ? 'word-panel-' + tab : undefined"
        @click="handleTabClick(tab, $event)"
        @dblclick.prevent="pinPanel(tab)"
      >
        {{ tab }}
      </ElButton>
    </nav>

    <div
      v-if="activeTab"
      class="word-ribbon-panel"
      :class="panelPinned ? 'is-pinned' : 'is-floating'"
    >
      <div
        :id="'word-panel-' + activeTab"
        class="word-ribbon-panel-content"
        role="tabpanel"
        :aria-labelledby="'word-tab-' + activeTab"
      >
        <template v-if="activeTab === '自定义'">
          <div v-for="(control, index) in wordControls" :key="index" class="word-component-control">
            <component :is="control" />
          </div>
        </template>
        <template v-else>
          <div v-for="{ control, placement } in previewControls" :key="placement" class="word-component-control">
            <component :is="control" :button-height="50" :label-placement="placement" />
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style src="./WordRibbon.css"></style>
