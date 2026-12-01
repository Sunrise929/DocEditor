<script setup lang="ts">
import InsertTableButton from '../WordControls/InsertTableButton.vue'
import MergeTableButton from '../WordControls/MergeTableButton.vue'
import SplitTableButton from '../WordControls/SplitTableButton.vue'
import TableBordersButton from '../WordControls/TableBordersButton.vue'
import TableColumnSettingsButton from '../WordControls/TableColumnSettingsButton.vue'
import { NumberedTableButton, CopyTableButton, CutTableButton, PasteTableButton } from '../WordControls/tableButtons'
</script>

<template>
  <section class="word-ribbon-group" aria-label="表格">
    <div class="word-ribbon-group-content word-table-controls">
      <InsertTableButton label-placement="bottom" :button-height="70" />
      <NumberedTableButton label-placement="bottom" :button-height="70" />
      <TableColumnSettingsButton label-placement="bottom" :button-height="70" />
      <TableBordersButton label-placement="bottom" :button-height="70" />
      <SplitTableButton label-placement="bottom" :button-height="70" />
      <MergeTableButton label-placement="bottom" :button-height="70" />
      <div class="word-table-clipboard-controls" role="group" aria-label="表格剪贴板">
        <CopyTableButton label-placement="right" :button-height="22" />
        <CutTableButton label-placement="right" :button-height="22" />
        <PasteTableButton label-placement="right" :button-height="22" />
      </div>
    </div>
    <span class="word-ribbon-group-title">表格</span>
  </section>
</template>

<style src="./WordTableTools.css"></style>
