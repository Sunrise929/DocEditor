<script setup lang="ts">
import { ElButton } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import { onBeforeUnmount, ref } from 'vue'
import {
  BlockStyleControl, FontSizeControl, inlineFormatButtons, RulerToggleButton,
  PageMarginsButton, PageOrientationButton, SectionMenuButton, wordControls,
} from '../WordControls'
import WordTableTools from './WordTableTools.vue'
import WordCellAlignment from './WordCellAlignment.vue'
import WordCellLines from './WordCellLines.vue'
import WordParagraphAlignment from './WordParagraphAlignment.vue'

defineOptions({ name: 'WordRibbon' })

const panelPinned = defineModel<boolean>('panelPinned', { default: true })

const tabs = ['组件', '常用', '布局'] as const
type RibbonTab = (typeof tabs)[number]
const activeTab = ref<RibbonTab | null>('常用')

let singleClickTimer: ReturnType<typeof setTimeout> | null = null

const clearSingleClickTimer = () => {
  if (singleClickTimer === null) return
  window.clearTimeout(singleClickTimer)
  singleClickTimer = null
}

const selectFloatingTab = (tab: RibbonTab) => {
  if (activeTab.value === tab) {
    activeTab.value = null
    panelPinned.value = false
    return
  }

  activeTab.value = tab
  panelPinned.value = false
}

const pinTab = (tab: RibbonTab) => {
  clearSingleClickTimer()
  activeTab.value = tab
  panelPinned.value = true
}

const handleTabClick = (tab: RibbonTab, event: MouseEvent) => {
  if (event.detail >= 2) {
    pinTab(tab)
    return
  }

  clearSingleClickTimer()
  singleClickTimer = window.setTimeout(() => {
    selectFloatingTab(tab)
    singleClickTimer = null
  }, 220)
}

onBeforeUnmount(clearSingleClickTimer)
</script>

<template>
  <div class="word-ribbon">
    <nav class="word-ribbon-tabs" aria-label="编辑器功能区">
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
        @dblclick.prevent="pinTab(tab)"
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
        :class="{ 'is-common': activeTab === '常用', 'is-components': activeTab === '组件' }"
        role="tabpanel"
        :aria-labelledby="'word-tab-' + activeTab"
      >
        <template v-if="activeTab === '组件'">
          <div v-for="(control, index) in wordControls" :key="index" class="word-component-control">
            <component :is="control" />
          </div>
        </template>

        <template v-else-if="activeTab === '常用'">
          <section class="word-ribbon-group" aria-label="字体">
            <div class="word-ribbon-group-content word-font-controls">
              <BlockStyleControl label-placement="tooltip" :button-height="30" />
              <FontSizeControl label-placement="tooltip" :button-height="30" />
              <div class="word-inline-formats" role="group" aria-label="字符格式">
                <component :is="button" v-for="button in inlineFormatButtons" :key="button.name" label-placement="tooltip" :button-height="26" />
              </div>
            </div>
            <span class="word-ribbon-group-title">字体</span>
          </section>
          <section class="word-ribbon-group" aria-label="段落">
            <div class="word-ribbon-group-content">
              <WordParagraphAlignment />
            </div>
            <span class="word-ribbon-group-title">段落</span>
          </section>
          <WordTableTools />
          <section class="word-ribbon-group" aria-label="单元格">
            <div class="word-ribbon-group-content">
              <WordCellAlignment />
            </div>
            <span class="word-ribbon-group-title">单元格</span>
          </section>
          <section class="word-ribbon-group" aria-label="画线">
            <div class="word-ribbon-group-content">
              <WordCellLines />
            </div>
            <span class="word-ribbon-group-title">画线</span>
          </section>
          <section class="word-ribbon-group" aria-label="显示">
            <div class="word-ribbon-group-content">
              <RulerToggleButton label-placement="right" :button-height="26" />
            </div>
            <span class="word-ribbon-group-title">显示</span>
          </section>
        </template>

        <template v-else>
          <section class="word-ribbon-group" aria-label="页面设置">
            <div class="word-ribbon-group-content word-page-setup-controls">
              <PageMarginsButton label-placement="bottom" :button-height="70" />
              <PageOrientationButton label-placement="bottom" :button-height="70" />
            </div>
            <span class="word-ribbon-group-title">页面设置</span>
          </section>
          <section class="word-ribbon-group" aria-label="分节">
            <div class="word-ribbon-group-content">
              <SectionMenuButton label-placement="bottom" :button-height="70" />
            </div>
            <span class="word-ribbon-group-title">分节</span>
          </section>
        </template>
      </div>
    </div>
  </div>
</template>

<style src="./WordRibbon.css"></style>
