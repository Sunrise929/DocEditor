<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { ElConfigProvider } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import WordEditor from './components/WordEditor/WordEditor.vue'
import WordRibbon from './components/WordRibbon/WordRibbon.vue'
import { readLocalRibbonMenus } from './components/WordRibbon/customRibbonMenus'
import WordTitleBar from './components/WordTitleBar/WordTitleBar.vue'
import { provideWordControls, type WordEditorApi } from './components/WordControls/wordControlsContext'

const wordEditor = shallowRef<WordEditorApi | null>(null)
const { state } = provideWordControls(wordEditor)
const ribbonPanelPinned = ref(true)
const customMenus = ref(readLocalRibbonMenus())

const syncFontSize = (size: number | null, available: boolean) => {
  state.fontSize = size
  state.canSetFontSize = available
}
</script>

<template>
  <ElConfigProvider :locale="zhCn">
    <div class="word-editor-shell">
      <WordTitleBar :custom-menus="customMenus" />
      <WordRibbon v-model:panel-pinned="ribbonPanelPinned" v-model:custom-menus="customMenus" />
      <WordEditor
        ref="wordEditor"
        :show-rulers="state.showRulers"
        :show-table-gridlines="state.showTableGridlines"
        :show-cell-alignment="state.showCellAlignment"
        :ribbon-panel-pinned="ribbonPanelPinned"
        @section-change="state.section = $event"
        @block-style-change="state.blockStyle = $event"
        @paragraph-alignment-change="state.paragraphAlignment = $event"
        @block-font-size-change="syncFontSize"
        @inline-formats-change="state.inlineFormats = $event"
        @page-orientation-change="state.pageOrientation = $event"
        @page-margins-change="state.pageMargins = $event"
        @table-insertion-availability-change="state.canInsertTable = $event"
        @table-numbered-change="state.tableNumbered = $event"
        @table-paste-disabled-reason-change="state.tablePasteDisabledReason = $event"
        @table-split-disabled-reason-change="state.tableSplitDisabledReason = $event"
        @table-cell-alignment-change="state.tableCellAlignment = $event"
        @table-cell-line-change="state.tableCellLine = $event"
      />
    </div>
  </ElConfigProvider>
</template>

<style src="./components/AppLayout.css"></style>
