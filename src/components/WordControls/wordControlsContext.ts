import type WordEditor from '../WordEditor/WordEditor.vue'
import { inject, provide, reactive, type InjectionKey, type ShallowRef } from 'vue'
import { DEFAULT_PAGE_MARGINS, type PageMargins, type PageOrientation } from '../WordEditor/pageGeometry'
import { defaultParagraphAlignment, type ParagraphAlignmentState } from '../WordEditor/paragraphAlignment'
import type { DocumentBlockStyle } from '../WordEditor/documentHeading'
import type { TableCellAlignmentState } from '../WordEditor/documentTable'
import type { CellLineState } from '../WordEditor/cellLines'
import type { InlineFormatState } from '../WordEditor/inlineFormatting'
import type { SectionStatus } from '../WordEditor/documentSections'

export type WordEditorApi = InstanceType<typeof WordEditor>

export const provideWordControls = (editor: ShallowRef<WordEditorApi | null>) => {
  const state = reactive({
    section: { number: 1, name: '', total: 1, canSplit: true } as SectionStatus,
    showRulers: true,
    showTableGridlines: true,
    showCellAlignment: false,
    showDocumentComparison: false,
    highlightHeadingNumbers: false,
    showParagraphMarks: true,
    showPaginationGroups: true,
    pageStartElement: null as boolean | null,
    blockStyle: 'paragraph' as DocumentBlockStyle | null,
    paragraphAlignment: { available: true, alignment: defaultParagraphAlignment } as ParagraphAlignmentState,
    fontSize: null as number | null,
    canSetFontSize: true,
    canInsertTable: true,
    tableNumbered: null as boolean | null,
    tablePasteDisabledReason: '请先将光标放在要粘贴表格的位置。' as string | null,
    tableSplitDisabledReason: null as string | null,
    tableCellLine: { available: false, line: null, canRemove: false } as CellLineState,
    tableCellAlignment: { available: false, alignment: null } as TableCellAlignmentState,
    inlineFormats: { bold: false, italic: false, underline: false, superscript: false, subscript: false } as InlineFormatState,
    pageOrientation: 'portrait' as PageOrientation,
    pageMargins: { ...DEFAULT_PAGE_MARGINS } as PageMargins,
  })

  const context = { state, editor }
  provide(wordControlsKey, context)
  return context
}

export type WordControlsContext = ReturnType<typeof provideWordControls>
const wordControlsKey: InjectionKey<WordControlsContext> = Symbol('WordControls')

export const useWordControls = () => {
  const context = inject(wordControlsKey)
  if (!context) throw new Error('Word controls require a WordControls provider.')
  return context
}
