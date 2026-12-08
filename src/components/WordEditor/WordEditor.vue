<script setup lang="ts">
import { Extension, findParentNodeClosestToPos, mergeAttributes, Node as TiptapNode, type Attributes, type Editor, type JSONContent } from '@tiptap/core'
import { CodeBlock } from '@tiptap/extension-code-block'
import { OrderedList } from '@tiptap/extension-list'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { TableKit } from '@tiptap/extension-table'
import StarterKit from '@tiptap/starter-kit'
import { closeHistory } from '@tiptap/pm/history'
import { Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, Selection, TextSelection, type Transaction } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import { canJoin } from '@tiptap/pm/transform'
import type { EditorView } from '@tiptap/pm/view'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import WordComments from './WordComments.vue'
import WordComparison from './WordComparison.vue'
import WordDocumentOutline from './WordDocumentOutline.vue'
import WordPaginationMarkers from './WordPaginationMarkers.vue'
import WordHiddenBlockMarkers from './WordHiddenBlockMarkers.vue'
import WordRulers from '../WordRulers/WordRulers.vue'
import WordEditorContextMenu from './WordEditorContextMenu.vue'
import WordTableInsertControls from './WordTableInsertControls.vue'
import WordTableResizeControls from './WordTableResizeControls.vue'
import SectionRenameDialog from './SectionRenameDialog.vue'
import {
  BlockFontSize, InlineTextStyle, parseFontSize, readSelectionFontSize, setFontSizeAtCursor, setFontSizeInCells,
} from './blockFontSize'
import { isEmptyCell, ProtectRuledCells, readCellLine, type CellLine, type CellLineState } from './cellLines'
import { ComparisonHighlights } from './comparisonHighlights'
import { DocumentComment, retainCommentDraftOnMove, setContentWithComments } from './documentComments'
import {
  createBlankDocument, currentSection, DocumentSection, documentLayout, documentPageElements, emptyPage, forEachDocumentPage,
  newSectionId, pageAtPosition, sectionBlockBoundary, sectionControls, sectionLabel,
  type PageEntry, type SectionAction, type SectionStatus,
} from './documentSections'
import { DocumentHeading, isHeadingLevel, type DocumentBlockStyle } from './documentHeading'
import {
  DocumentNumbering, HeadingNumber, NumberedParagraph,
} from './documentNumbering'
import {
  DocumentTable, DocumentTableCell, DocumentTableRow, PreventNestedTables,
  applyTableWidthsToDOM, preserveImportedColumnWidths, readTableColumnWidths, readTableIndent, tableAtSelection, tableColumnWidthsForPage,
  type TableCellAlignment, type TableCellAlignmentState,
} from './documentTable'
import { inlineFormatCommands, type InlineFormat, type InlineFormatState } from './inlineFormatting'
import { HiddenBlocks, hiddenRunsOnPage, isHiddenBlock, moveCaretOutOfHiddenBlock } from './hiddenBlocks'
import { readLocalDocument } from './localDocument'
import { finishNumberEditing } from './numberMarkerView'
import { ParagraphEndMarkers } from './paragraphEndMarkers'
import { PageStartElements, pageStartBoundaries, pageStartSelection, togglePageStartElement } from './pageStartElements'
import { paginationHistoryKey, paginationReflowKey } from './paginationReflow'
import { PaginationGroups, paginationGroupSpans, samePaginationGroup, type PaginationBlockSpan } from './paginationGroups'
import {
  BlockAlignment, effectiveParagraphAlignment, forEachParagraphBlock, readParagraphAlignment,
  setParagraphAlignment as alignParagraphs,
  type ParagraphAlignment, type ParagraphAlignmentState,
} from './paragraphAlignment'
import {
  ParagraphLineSpacing, paragraphContinuationLeft, paragraphDialogLeft, readLineSpacing, readParagraphIndent,
  type ParagraphProperties,
} from './paragraphProperties'
import {
  cellAtPosition, cellTextBox, readTableRuler, resizeTableColumns, resizeTableColumnsFromPixels,
  type ColumnResizeTarget, type TableRulerContext,
} from './tableRuler'
import { readTableBorders, sameTableBorders, type TableBorders } from './tableBorders'
import { MAX_TABLE_NAME_LENGTH, countTableNameCharacters, readTableProperties, type TableProperties } from './tableProperties'
import {
  cutWholeTable, pasteWholeTable, readTableClipboard, tableClipboard, tablePasteLocation,
  writeTableClipboard, type TableClipboardAction,
} from './tableClipboard'
import { tableSubjectIndex, type TableColumnLayout, type TableColumnSettings } from './tableColumnLayout'
import { isValidTableSize, type TableSize } from './tableSize'
import {
  mergeTable, planTableSplit, readTableSplitDisabledReason, splitTable,
} from './tableStructure'
import {
  DEFAULT_PAGE_MARGINS, fitPageMargins, marginValue, pageContentWidthCm, pageDimensions,
  readPageMargin, readPageMargins, readPageOrientation, samePageMargins, validPageMargins, type PageMargins, type PageOrientation,
} from './pageGeometry'
import { adjustCellIndent, adjustIndent, indentDefaults, type IndentHandle, type ParagraphIndent } from '../WordRulers/paragraphIndent'

defineOptions({ name: 'WordEditor' })

const emit = defineEmits<{
  sectionChange: [status: SectionStatus]
  blockStyleChange: [style: DocumentBlockStyle | null]
  paragraphAlignmentChange: [state: ParagraphAlignmentState]
  pageStartElementChange: [active: boolean | null]
  blockFontSizeChange: [size: number | null, available: boolean]
  inlineFormatsChange: [formats: InlineFormatState]
  pageOrientationChange: [orientation: PageOrientation]
  pageMarginsChange: [margins: PageMargins]
  tableInsertionAvailabilityChange: [available: boolean]
  tablePasteDisabledReasonChange: [reason: string | null]
  tableNumberedChange: [numbered: boolean | null]
  tableSplitDisabledReasonChange: [reason: string | null]
  tableCellAlignmentChange: [state: TableCellAlignmentState]
  tableCellLineChange: [state: CellLineState]
  closeDocumentComparison: []
}>()

const props = withDefaults(defineProps<{
  showRulers?: boolean
  showTableGridlines?: boolean
  showCellAlignment?: boolean
  showDocumentComparison?: boolean
  highlightHeadingNumbers?: boolean
  showParagraphMarks?: boolean
  showPaginationGroups?: boolean
  ribbonPanelPinned?: boolean
}>(), {
  showRulers: true,
  showTableGridlines: true,
  showCellAlignment: false,
  showDocumentComparison: false,
  highlightHeadingNumbers: false,
  showParagraphMarks: true,
  showPaginationGroups: true,
  ribbonPanelPinned: true,
})

type MarginKey = keyof PageMargins

const sectionStatus = ref<SectionStatus>({ number: 1, name: '', total: 1, canSplit: true })
let currentPageStartElement: boolean | null = null
const sectionRenameDialog = ref<InstanceType<typeof SectionRenameDialog> | null>(null)
const currentPageNumber = ref(1)
const currentPageMargins = ref<PageMargins>({ ...DEFAULT_PAGE_MARGINS })
const currentPageDimensions = ref(pageDimensions('portrait'))
const currentPageOffset = ref(0)
const documentWidth = ref(currentPageDimensions.value.width)
const commentLaneVisible = ref(false)
const paginationPending = ref(false)
const isPaginationPending = () => paginationPending.value
const syncPageStartElement = ({ state }: Editor) => {
  const active = pageStartSelection(state.selection)?.active ?? null
  if (currentPageStartElement !== active) {
    currentPageStartElement = active
    emit('pageStartElementChange', active)
  }
}
let layoutDoc: ProseMirrorNode | undefined
let pageOrientations: PageOrientation[] = []
const paragraphIndent = ref<ParagraphIndent | null>(null)
const tableRuler = shallowRef<TableRulerContext | null>(null)
type RulerPage = {
  number: number
  dimensions: ReturnType<typeof pageDimensions>
  margins: PageMargins
  offset: number
}
const columnResizeRuler = shallowRef<{ page: RulerPage; context: TableRulerContext; index: number } | null>(null)
const columnResizeOffset = ref(0)
const rulerPage = computed<RulerPage>(() => columnResizeRuler.value?.page ?? {
  number: currentPageNumber.value,
  dimensions: currentPageDimensions.value,
  margins: currentPageMargins.value,
  offset: currentPageOffset.value,
})
const rulerColumnPreview = computed(() => columnResizeRuler.value
  ? { index: columnResizeRuler.value.index, offset: columnResizeOffset.value }
  : null)
let tableRulerFrame = 0
let tableRulerObserver: ResizeObserver | undefined
let observedTable: HTMLTableElement | undefined
let tableScroller: HTMLElement | null | undefined
const indentKeys = Object.keys(indentDefaults) as (keyof ParagraphIndent)[]
const indentableBlockTypes = ['paragraph', 'heading']
const isIndentableBlock = (node: ProseMirrorNode) =>
  indentableBlockTypes.includes(node.type.name)

const BlockIndentation = Extension.create({
  name: 'blockIndentation',
  addGlobalAttributes() {
    const properties = {
      indentLeft: ['data-indent-left', 'margin-left'],
      indentRight: ['data-indent-right', 'margin-right'],
      firstLineOffset: ['data-first-line-offset', 'text-indent'],
    } as const
    return [{
      types: indentableBlockTypes,
      attributes: Object.fromEntries(indentKeys.map(key => {
        const [attribute, property] = properties[key]
        return [key, {
          default: 0,
          parseHTML: (element: HTMLElement) => marginValue(element.getAttribute(attribute), 0),
          renderHTML: (attrs: Record<string, unknown>) => {
            const value = marginValue(attrs[key], 0)
            if (!value) return {}
            return { [attribute]: value, style: `${property}: ${value}cm` }
          },
        }]
      })),
    }]
  },
})

const syncBlockIndent = (instance: Editor) => {
  const { $head } = instance.state.selection
  const next = isIndentableBlock($head.parent) ? readParagraphIndent($head.parent) : null
  const previous = paragraphIndent.value
  if (next ? !previous || indentKeys.some(key => next[key] !== previous[key]) : previous) {
    paragraphIndent.value = next
  }
}

const syncBlockStyle = ({ state }: Editor) => {
  const { $head } = state.selection
  const { type, attrs } = $head.parent
  const { size, available } = readSelectionFontSize(state)
  emit('blockFontSizeChange', size, available)
  emit('paragraphAlignmentChange', readParagraphAlignment(state))
  const style = type.name === 'heading' && isHeadingLevel(attrs.level)
    ? attrs.level
    : type.name === 'paragraph' ? 'paragraph' : null
  const alternate = style === 'paragraph' ? state.schema.nodes.heading : state.schema.nodes.paragraph

  if (style === null || !alternate || $head.depth === 0) {
    emit('blockStyleChange', null)
    return
  }

  const parent = $head.node($head.depth - 1)
  const index = $head.index($head.depth - 1)
  emit('blockStyleChange', parent.canReplaceWith(index, index + 1, alternate) ? style : null)
}

const syncInlineFormats = (instance: Editor) => {
  emit('inlineFormatsChange', {
    bold: instance.isActive('bold'),
    italic: instance.isActive('italic'),
    underline: instance.isActive('underline'),
    superscript: instance.isActive('superscript'),
    subscript: instance.isActive('subscript'),
  })
}

const observeRulerTable = (element?: HTMLTableElement) => {
  if (element === observedTable) return
  tableRulerObserver?.disconnect()
  tableScroller?.removeEventListener('scroll', refreshTableRuler)
  observedTable = element
  tableScroller = element?.parentElement
  tableScroller?.addEventListener('scroll', refreshTableRuler, { passive: true })
  if (element) {
    tableRulerObserver ??= new ResizeObserver(refreshTableRuler)
    tableRulerObserver.observe(element)
  }
}

const refreshTableRuler = () => {
  const instance = editor.value
  if (!props.showRulers || !instance || instance.isDestroyed || !tableAtSelection(instance.state.selection)) {
    cancelAnimationFrame(tableRulerFrame)
    tableRulerFrame = 0
    tableRuler.value = null
    observeRulerTable()
    return
  }
  if (tableRulerFrame) return
  tableRulerFrame = requestAnimationFrame(() => {
    tableRulerFrame = 0
    if (instance.isDestroyed) return
    const next = readTableRuler(instance.view, currentPageDimensions.value.width)
    observeRulerTable(next?.element)
    tableRuler.value = next?.context ?? null
  })
}

const forEachCellAtSelection = (selection: Selection, visit: (cell: ProseMirrorNode, position: number) => void) => {
  if (selection instanceof CellSelection) {
    selection.forEachCell(visit)
    return
  }

  const cell = cellAtPosition(selection.$head)
  if (cell) visit(cell.node, cell.pos)
}

const readTableCellAlignment = (selection: Selection): TableCellAlignmentState => {
  const result: TableCellAlignmentState = { available: false, alignment: null }
  forEachCellAtSelection(selection, cell => {
    const { textAlign, verticalAlign } = cell.attrs
    if (!result.available && textAlign && verticalAlign) {
      result.alignment = { textAlign, verticalAlign }
    }
    if (result.alignment?.textAlign !== textAlign || result.alignment?.verticalAlign !== verticalAlign) {
      result.alignment = null
    }
    result.available = true
  })
  return result
}

const readCellLineState = (selection: Selection): CellLineState => {
  const result: CellLineState = { available: false, line: null, canRemove: false }
  forEachCellAtSelection(selection, cell => {
    const line = readCellLine(cell.attrs.cellLine)
    if (!result.available) result.line = line
    else if (result.line !== line) result.line = null
    result.canRemove ||= line !== null
    result.available = true
  })
  return result
}

const syncTableTools = (instance: Editor) => {
  const { state } = instance
  const table = tableAtSelection(state.selection)
  const pasteLocation = tablePasteLocation(state)
  emit('tableCellAlignmentChange', readTableCellAlignment(state.selection))
  emit('tableCellLineChange', readCellLineState(state.selection))
  emit('tableInsertionAvailabilityChange', !table)
  emit('tablePasteDisabledReasonChange', typeof pasteLocation === 'string' ? pasteLocation : null)
  emit('tableNumberedChange', table ? table.node.attrs.isNumbered === true : null)
  emit('tableSplitDisabledReasonChange', table ? readTableSplitDisabledReason(state) : null)
  refreshTableRuler()
}

const pageMarginsFromNode = (node: ProseMirrorNode) => readPageMargins(node.attrs)

const readPageOffset = (instance: Editor, position: number) => {
  const firstPagePosition = documentLayout(instance.state.doc).pages[0]?.pos
  const firstPage = firstPagePosition === undefined ? null : instance.view.nodeDOM(firstPagePosition)
  const page = instance.view.nodeDOM(position)
  return firstPage instanceof HTMLElement && page instanceof HTMLElement
    ? page.getBoundingClientRect().top - firstPage.getBoundingClientRect().top : null
}

const syncCurrentPage = (editorInstance: Editor) => {
  const { doc, selection } = editorInstance.state
  const page = pageAtPosition(doc, selection.head)
  if (!page) return

  let layoutChanged = false
  if (doc !== layoutDoc) {
    layoutDoc = doc
    const nextOrientations: PageOrientation[] = []
    forEachDocumentPage(doc, (node) => {
      nextOrientations.push(readPageOrientation(node.attrs.orientation))
    })
    layoutChanged = nextOrientations.length !== pageOrientations.length
      || nextOrientations.some((orientation, index) => pageOrientations[index] !== orientation)
    if (layoutChanged) {
      pageOrientations = nextOrientations
      documentWidth.value = pageDimensions(pageOrientations.includes('landscape') ? 'landscape' : 'portrait').width
    }
  }

  const orientation = readPageOrientation(page.node.attrs.orientation)
  const dimensions = pageDimensions(orientation)
  if (currentPageDimensions.value.width !== dimensions.width) currentPageDimensions.value = dimensions
  if (layoutChanged || currentPageNumber.value !== page.index + 1) {
    currentPageOffset.value = readPageOffset(editorInstance, page.pos) ?? currentPageOffset.value
  }
  currentPageNumber.value = page.index + 1
  const margins = pageMarginsFromNode(page.node)
  if (!samePageMargins(currentPageMargins.value, margins)) {
    currentPageMargins.value = margins
    emit('pageMarginsChange', margins)
  }
  emit('pageOrientationChange', orientation)
}

const removePageWrappersFromClipboard = (slice: Slice) => {
  const isWrapper = (node: ProseMirrorNode) => node.type.name === 'page' || node.type.name === 'section'
  const unwrap = (node: ProseMirrorNode): ProseMirrorNode[] =>
    isWrapper(node) ? node.children.flatMap(unwrap) : [node]
  const openDepth = (node: ProseMirrorNode | null, depth: number, end: boolean): number =>
    node && depth > 0 && isWrapper(node) ? 1 + openDepth(end ? node.lastChild : node.firstChild, depth - 1, end) : 0

  if (!slice.content.content.some(isWrapper)) return slice
  return new Slice(
    Fragment.fromArray(slice.content.content.flatMap(unwrap)),
    slice.openStart - openDepth(slice.content.firstChild, slice.openStart, false),
    slice.openEnd - openDepth(slice.content.lastChild, slice.openEnd, true),
  )
}

const PaginatedDocument = TiptapNode.create({
  name: 'doc',
  topNode: true,
  content: 'section+',
  addCommands() {
    return { setContent: setContentWithComments }
  },
  addAttributes() {
    return { commentThreads: { default: [], rendered: false } }
  },
})

const Page = TiptapNode.create({
  name: 'page',
  content: 'block*',
  defining: true,
  isolating: true,

  addAttributes() {
    const marginFields = [
      ['marginTopCm', 'data-margin-top-cm'],
      ['marginRightCm', 'data-margin-right-cm'],
      ['marginBottomCm', 'data-margin-bottom-cm'],
      ['marginLeftCm', 'data-margin-left-cm'],
    ] as const
    return {
      orientation: {
        default: 'portrait',
        parseHTML: (element) => readPageOrientation(element.getAttribute('data-orientation')),
        renderHTML: (attributes) => ({ 'data-orientation': readPageOrientation(attributes.orientation) }),
      },
      ...Object.fromEntries(marginFields.map(([key, attribute]) => [key, {
        default: DEFAULT_PAGE_MARGINS[key],
        parseHTML: (element: HTMLElement) => readPageMargin(key, element.getAttribute(attribute)),
        renderHTML: (attrs: Record<string, unknown>) => ({ [attribute]: readPageMargin(key, attrs[key]) }),
      }])),
    }
  },

  addKeyboardShortcuts() {
    return {
      Backspace: () => {
        const { state, view } = this.editor
        const { $from, empty } = state.selection
        if (!empty || !$from.parent.isTextblock || $from.parentOffset !== 0) return false

        let pageDepth = $from.depth
        while (pageDepth > 0 && $from.node(pageDepth).type.name !== 'page') pageDepth -= 1
        if (pageDepth === 0 || $from.index(pageDepth) !== 0 || $from.depth !== pageDepth + 1) return false

        const pageIndex = $from.index(pageDepth - 1)
        if (pageIndex === 0) return $from.index(pageDepth - 2) > 0

        const current = $from.node(pageDepth)
        const previous = $from.node(pageDepth - 1).child(pageIndex - 1)
        const currentPos = $from.before(pageDepth)
        const previousPos = currentPos - previous.nodeSize
        const joinPos = previousPos + 1 + previous.content.size
        const merged = previous.copy(previous.content.append(current.content))
        const transaction = state.tr.replaceWith(
          previousPos,
          currentPos + current.nodeSize,
          merged,
        )

        if (canJoin(transaction.doc, joinPos)) {
          transaction.join(joinPos)
          transaction.setSelection(TextSelection.near(transaction.doc.resolve(joinPos - 1)))
        } else {
          transaction.setSelection(TextSelection.near(transaction.doc.resolve(joinPos), -1))
        }

        view.dispatch(transaction.scrollIntoView())
        return true
      },
    }
  },

  parseHTML() {
    return [{ tag: 'section[data-page]' }]
  },

  renderHTML({ node, HTMLAttributes }) {
    const margins = pageMarginsFromNode(node)
    const { width, height } = pageDimensions(readPageOrientation(node.attrs.orientation))

    return [
      'section',
      mergeAttributes(HTMLAttributes, {
        'data-page': '',
        style: [
          `--page-width: ${width}mm`,
          `--page-height: ${height}mm`,
          `--page-margin-top: ${margins.marginTopCm}cm`,
          `--page-margin-right: ${margins.marginRightCm}cm`,
          `--page-margin-bottom: ${margins.marginBottomCm}cm`,
          `--page-margin-left: ${margins.marginLeftCm}cm`,
        ].join('; '),
      }),
      ['div', { 'data-page-content': '' }, 0],
    ]
  },
})

const Pagination = Extension.create({
  name: 'pagination',

  addProseMirrorPlugins() {
    return [
      new Plugin<Transaction | null>({
        key: paginationHistoryKey,
        state: {
          init: () => null,
          apply(transaction, origin) {
            if (transaction.getMeta(paginationHistoryKey)) return transaction
            if (!transaction.docChanged || transaction.getMeta('appendedTransaction') === origin) return origin
            return null
          },
        },
        view(editorView) {
          const dirtyPages = new Set<number>()
          const backwardFlowPages = new Set<number>()
          let animationFrame: number | null = null
          let destroyed = false
          let internalDispatch = false

          const dispatchPagination = (
            transaction: Parameters<typeof editorView.dispatch>[0],
          ) => {
            // Attach reflow to the format or table edit that triggered it.
            const origin = paginationHistoryKey.getState(editorView.state)
            if (origin) transaction.setMeta('appendedTransaction', origin)
            if (!transaction.getMeta(paginationReflowKey)) transaction.setMeta(paginationReflowKey, true)
            internalDispatch = true
            try {
              editorView.dispatch(transaction)
            } finally {
              internalDispatch = false
            }
          }

          const requestRun = (...indexes: number[]) => {
            indexes.forEach((index) => {
              if (index >= 0) dirtyPages.add(index)
            })

            if (animationFrame === null && !destroyed && dirtyPages.size > 0) {
              paginationPending.value = true
              animationFrame = window.requestAnimationFrame(() => {
                run()
                if (animationFrame === null) paginationPending.value = false
              })
            }
          }

          const nextInSection = (entries: PageEntry[], index: number) => {
            const next = entries[index + 1]
            return next?.section === entries[index]?.section ? next : undefined
          }

          // A page insertion/removal shifts queued indices in later sections.
          const shiftQueuedPages = (after: number, delta: number) => {
            for (const queue of [dirtyPages, backwardFlowPages]) {
              const shifted = [...queue].map(index => index > after ? index + delta : index)
              queue.clear()
              shifted.forEach(index => queue.add(index))
            }
          }

          const pixels = (value: string) => Number.parseFloat(value) || 0

          const contentBounds = (contentElement: HTMLElement) => {
            const rect = contentElement.getBoundingClientRect()
            const style = window.getComputedStyle(contentElement)

            return {
              rect,
              top: rect.top + pixels(style.paddingTop),
              bottom: rect.bottom - pixels(style.paddingBottom),
            }
          }

          const outerBlockBottom = (element: HTMLElement) => {
            const rect = element.getBoundingClientRect()
            const style = window.getComputedStyle(element)
            return rect.bottom + pixels(style.marginBottom)
          }

          const blockHeight = (element: Element) => {
            if (element.hasAttribute('data-hidden-block')) return 0
            const style = window.getComputedStyle(element)
            return element.getBoundingClientRect().height + pixels(style.marginTop) + pixels(style.marginBottom)
          }

          const lastVisibleBlock = (content: HTMLElement) => {
            let element = content.lastElementChild as HTMLElement | null
            while (element?.hasAttribute('data-hidden-block')) element = element.previousElementSibling as HTMLElement | null
            return element
          }

          function* candidateHeights(
            currentContent: HTMLElement, nextContent: HTMLElement,
            currentPage: ProseMirrorNode, nextPage: ProseMirrorNode,
            from = 0, to = nextPage.childCount,
          ) {
            const currentStyle = window.getComputedStyle(currentContent)
            const nextStyle = window.getComputedStyle(nextContent)
            const targetWidth = pageContentWidthCm(currentPage.attrs)
            const sameWidth = targetWidth === pageContentWidthCm(nextPage.attrs)
            const candidates = from === 0 && to === nextPage.childCount
              ? nextContent.children : Array.from(nextContent.children).slice(from, to)
            if (sameWidth && currentStyle.height === nextStyle.height
                && currentStyle.paddingTop === nextStyle.paddingTop
                && currentStyle.paddingBottom === nextStyle.paddingBottom) {
              for (const element of candidates) yield blockHeight(element)
              return
            }

            // Compare the blocks at the destination width without mutating ProseMirror's DOM.
            const measure = currentContent.cloneNode(false) as HTMLElement
            measure.classList.add('word-pagination-measure')
            measure.setAttribute('aria-hidden', 'true')
            measure.style.width = `${currentContent.getBoundingClientRect().width}px`
            measure.style.padding = `0 ${currentStyle.paddingRight} 0 ${currentStyle.paddingLeft}`
            for (const variable of ['--page-height', '--page-margin-top', '--page-margin-bottom', '--page-margin-right']) {
              measure.style.setProperty(variable, currentStyle.getPropertyValue(variable))
            }
            measure.append(...Array.from(candidates, (element, index) => {
              const clone = element.cloneNode(true) as HTMLElement
              const block = nextPage.maybeChild(from + index)
              if (!sameWidth && block) {
                const tables = clone.querySelectorAll<HTMLTableElement>('table[data-document-table]')
                let i = 0
                const fitTable = (node: ProseMirrorNode) => {
                  if (node.type.spec.tableRole !== 'table') return !node.isTextblock
                  const table = tables[i++]
                  if (table) applyTableWidthsToDOM(table, tableColumnWidthsForPage(node, targetWidth))
                  return false
                }
                if (tables.length && fitTable(block)) block.descendants(fitTable)
              }
              return clone
            }))
            editorView.dom.after(measure)
            try {
              for (const element of measure.children) yield blockHeight(element)
            } finally {
              measure.remove()
            }
          }

          const pageContent = (elements: ArrayLike<HTMLElement>, page: PageEntry) =>
            elements[page.index]?.querySelector<HTMLElement>('[data-page-content]')

          const fullContentHeight = (content: HTMLElement) => {
            const { top, bottom } = contentBounds(content)
            return bottom - top - 2
          }

          const groupFits = (
            spans: readonly PaginationBlockSpan[], destination: PageEntry, destinationContent: HTMLElement,
            elements: ArrayLike<HTMLElement>, limit = fullContentHeight(destinationContent),
          ) => {
            let usedHeight = 0
            for (const { page, from, to } of spans) {
              const source = pageContent(elements, page)
              if (!source) return false
              for (const height of candidateHeights(destinationContent, source, destination.node, page.node, from, to)) {
                usedHeight += height
                if (height > 0 && usedHeight > limit) return false
              }
            }
            return true
          }

          const preserveMovedSelection = (transaction: Transaction, from: number, to: number, destination: number) => {
            transaction.setMeta(paginationReflowKey, { from, to, destination })
            retainCommentDraftOnMove(transaction, from, to, destination)
            const { selection } = editorView.state
            const inside = (position: number) => position >= from && position < to
            const map = (position: number) =>
              inside(position) ? destination + position - from : transaction.mapping.map(position)
            if (selection instanceof NodeSelection && inside(selection.from)) {
              transaction.setSelection(NodeSelection.create(transaction.doc, map(selection.from)))
              if (editorView.hasFocus()) transaction.scrollIntoView()
              return
            }
            if (selection instanceof CellSelection && inside(selection.$anchorCell.pos) && inside(selection.$headCell.pos)) {
              transaction.setSelection(CellSelection.create(transaction.doc, map(selection.$anchorCell.pos), map(selection.$headCell.pos)))
              if (editorView.hasFocus()) transaction.scrollIntoView()
              return
            }
            if (!(selection instanceof TextSelection) || (!inside(selection.anchor) && !inside(selection.head))) return
            transaction.setSelection(TextSelection.between(
              transaction.doc.resolve(map(selection.anchor)),
              transaction.doc.resolve(map(selection.head)),
            ))
            if (editorView.hasFocus()) transaction.scrollIntoView()
          }

          const removeEmptyNextPage = (
            pageIndex: number,
            entries: PageEntry[],
          ) => {
            const next = nextInSection(entries, pageIndex)
            // A blank paragraph still occupies a line and may hold the caret after Enter.
            if (!next || next.node.childCount !== 0) return false

            const transaction = editorView.state.tr.delete(
              next.pos,
              next.pos + next.node.nodeSize,
            )
            dirtyPages.delete(pageIndex + 1)
            backwardFlowPages.delete(pageIndex + 1)
            shiftQueuedPages(pageIndex, -1)
            dispatchPagination(transaction)
            backwardFlowPages.add(pageIndex)
            requestRun(pageIndex)
            return true
          }

          const movePageTailForward = (pageIndex: number, entries: PageEntry[], movingFromIndex: number) => {
            const current = entries[pageIndex]
            if (!current || movingFromIndex <= 0) return false
            let movingOffset = 0

            for (let index = 0; index < movingFromIndex; index += 1) {
              movingOffset += current.node.child(index).nodeSize
            }

            const movingContent = current.node.content.cut(movingOffset)
            if (movingContent.size === 0) return false

            const movingFrom = current.pos + 1 + movingOffset
            const movingTo = current.pos + 1 + current.node.content.size
            const next = nextInSection(entries, pageIndex)
            const transaction = editorView.state.tr.delete(movingFrom, movingTo)
            let destination: number

            if (next) {
              destination = transaction.mapping.map(next.pos + 1)
              transaction.insert(destination, movingContent)
            } else {
              const pageType = editorView.state.schema.nodes.page
              if (!pageType) return false

              const newPage = pageType.create(current.node.attrs, movingContent)
              shiftQueuedPages(pageIndex, 1)
              const pagePosition = transaction.mapping.map(current.pos + current.node.nodeSize)
              transaction.insert(pagePosition, newPage)
              destination = pagePosition + 1
            }

            preserveMovedSelection(transaction, movingFrom, movingTo, destination)
            dispatchPagination(transaction)
            requestRun(pageIndex, pageIndex + 1)
            return true
          }

          const moveOverflowForward = (
            pageIndex: number, entries: PageEntry[], elements: ArrayLike<HTMLElement>, contentElement: HTMLElement,
            pageStartFrom: number | undefined,
          ) => {
            const current = entries[pageIndex]
            if (!current || current.node.childCount <= 1) return false

            const { bottom: contentBottom } = contentBounds(contentElement)
            const blocks = Array.from(contentElement.children) as HTMLElement[]
            const visible = (element: HTMLElement) => !element.hasAttribute('data-hidden-block')
            const first = blocks.findIndex(visible)
            const overflow = blocks.findIndex(element => visible(element) && outerBlockBottom(element) > contentBottom + 1)
            if (overflow < 0) return false

            // Leave the first block on a page when it is itself taller than the page.
            let movingFrom = overflow === first ? blocks.findIndex((element, index) => index > first && visible(element)) : overflow
            if (pageStartFrom !== undefined && (movingFrom < 0 || pageStartFrom <= movingFrom)) {
              return movePageTailForward(pageIndex, entries, pageStartFrom)
            }
            if (movingFrom < 0) return false
            if (samePaginationGroup(current.node.maybeChild(movingFrom - 1), current.node.maybeChild(movingFrom))) {
              const group = paginationGroupSpans(entries, current, movingFrom)
              const start = group[0]
              const next = nextInSection(entries, pageIndex) ?? current
              const nextContent = pageContent(elements, next)
              if (start?.page === current && start.from > first && nextContent && groupFits(group, next, nextContent, elements)) {
                movingFrom = start.from
              }
            }
            return movePageTailForward(pageIndex, entries, movingFrom)
          }

          const pullFirstBlockBackward = (
            pageIndex: number,
            entries: PageEntry[],
            elements: ArrayLike<HTMLElement>,
            boundaries: ReturnType<typeof pageStartBoundaries>,
          ) => {
            const current = entries[pageIndex]
            const next = nextInSection(entries, pageIndex)
            if (!current || !next || next.node.childCount === 0) return false
            const currentContent = pageContent(elements, current)
            const nextContent = pageContent(elements, next)
            if (!currentContent || !nextContent) return false

            if (currentContent.scrollTop !== 0) currentContent.scrollTop = 0
            if (nextContent.scrollTop !== 0) nextContent.scrollTop = 0

            const { top: contentTop, bottom: contentBottom } =
              contentBounds(currentContent)
            const lastElement = lastVisibleBlock(currentContent)
            const occupiedBottom = lastElement ? outerBlockBottom(lastElement) : contentTop
            const availableHeight = contentBottom - occupiedBottom
            const nextBoundaries = boundaries.get(next.index)
            const firstBoundary = nextBoundaries?.[0]
            // A break at the first visible block can move back when the preceding page becomes empty.
            const skipFirstBoundary = !lastElement && firstBoundary
              && next.node.children.findIndex(node => !isHiddenBlock(node)) === firstBoundary.firstVisible
            const scanTo = nextBoundaries?.[skipFirstBoundary ? 1 : 0]?.from ?? next.node.childCount
            if (scanTo === 0) return false

            if (samePaginationGroup(current.node.lastChild, next.node.firstChild)) {
              const splitGroup = paginationGroupSpans(entries, next, 0)
              const first = splitGroup[0]
              const remainder = splitGroup.filter(span => span.page.index >= next.index)
              if (first?.page === current && current.node.children.slice(0, first.from).some(node => !isHiddenBlock(node))
                && current.node.children.slice(first.from).some(node => !isHiddenBlock(node))
                && !groupFits(remainder, current, currentContent, elements, availableHeight - 2)
                && groupFits(splitGroup, next, nextContent, elements)) {
                return movePageTailForward(pageIndex, entries, first.from)
              }
            }
            if (lastElement && availableHeight <= 2 && !isHiddenBlock(next.node.firstChild)) return false

            let index = 0
            let usedHeight = 0
            const heights: number[] = []

            for (const height of candidateHeights(currentContent, nextContent, current.node, next.node, 0, scanTo)) {
              const mustKeepFirst = !lastElement && usedHeight === 0
              if (index >= scanTo || (height > 0 && !mustKeepFirst && usedHeight + height > availableHeight - 2)) break

              usedHeight += height
              heights.push(height)
              index += 1
            }

            if (index === 0) return false
            const group = paginationGroupSpans(entries, next, index - 1)
            const chosenSpan = group.find(span => span.page === next)
            const last = group.at(-1)
            if (chosenSpan && last && (chosenSpan.to > index || last.page !== next)) {
              const before = heights.slice(0, chosenSpan.from).reduce((sum, height) => sum + height, 0)
              const remainder = group.filter(span => span.page.index >= next.index)
              if (lastElement && !groupFits(remainder, current, currentContent, elements, availableHeight - before - 2)
                && (groupFits(group, next, nextContent, elements) || groupFits(group, current, currentContent, elements))) {
                index = chosenSpan.from
              }
            }
            if (index === 0) return false

            const movingFrom = next.pos + 1
            let movingSize = 0
            for (let child = 0; child < index; child++) movingSize += next.node.child(child).nodeSize
            const movingTo = movingFrom + movingSize
            const movingContent = next.node.content.cut(0, movingSize)
            const transaction = editorView.state.tr.delete(movingFrom, movingTo)
            const insertAt = current.pos + 1 + current.node.content.size

            transaction.insert(insertAt, movingContent)

            preserveMovedSelection(transaction, movingFrom, movingTo, insertAt)
            dispatchPagination(transaction)
            backwardFlowPages.add(pageIndex)
            backwardFlowPages.add(pageIndex + 1)
            requestRun(pageIndex, pageIndex + 1)
            return true
          }

          const run = () => {
            animationFrame = null
            if (destroyed || dirtyPages.size === 0) return

            const pageIndex = Math.min(...dirtyPages)
            dirtyPages.delete(pageIndex)

            const { doc } = editorView.state
            const entries = documentLayout(doc).pages
            const elements = documentPageElements(editorView.dom)
            const current = entries[pageIndex]
            const contentElement = elements[pageIndex]?.querySelector<HTMLElement>(
              '[data-page-content]',
            )

            editorView.dom.setAttribute(
              'aria-label',
              `文档编辑器，共 ${entries.length} 页`,
            )

            if (!current || !contentElement) {
              if (dirtyPages.size > 0) requestRun()
              return
            }

            // Browsers may scroll an overflow-hidden content box to reveal the
            // caret after a large paste. Pagination must always measure the page
            // from its top; the document workspace owns the visible scrolling.
            if (contentElement.scrollTop !== 0) {
              contentElement.scrollTop = 0
            }

            const lastElement = lastVisibleBlock(contentElement)
            const isOverflowing = Boolean(
              lastElement &&
                outerBlockBottom(lastElement) >
                  contentBounds(contentElement).bottom + 1,
            )

            const boundaries = pageStartBoundaries(doc)
            const firstVisible = boundaries.has(pageIndex) ? current.node.children.findIndex(node => !isHiddenBlock(node)) : -1
            const pageStartFrom = boundaries.get(pageIndex)?.find(boundary => boundary.firstVisible > firstVisible)?.from
            if (isOverflowing && moveOverflowForward(pageIndex, entries, elements, contentElement, pageStartFrom)) return
            if (pageStartFrom !== undefined && movePageTailForward(pageIndex, entries, pageStartFrom)) return

            const next = nextInSection(entries, pageIndex)
            if (isHiddenBlock(next?.node.firstChild) || (!isOverflowing && (backwardFlowPages.has(pageIndex)
              || samePaginationGroup(current.node.lastChild, next?.node.firstChild ?? null)))) {
              if (
                removeEmptyNextPage(pageIndex, entries) ||
                pullFirstBlockBackward(pageIndex, entries, elements, boundaries)
              ) {
                return
              }

              backwardFlowPages.delete(pageIndex)
            }

            if (dirtyPages.size > 0) requestRun()
          }

          const initialDoc = editorView.state.doc
          const initialPages = documentLayout(initialDoc).pages
          const initialStarts = pageStartBoundaries(initialDoc)
          for (const page of initialPages) {
            if (!hiddenRunsOnPage(page.node).length && !initialStarts.has(page.index)) continue
            backwardFlowPages.add(page.index)
            if (page.localIndex > 0) backwardFlowPages.add(page.index - 1)
          }
          requestRun(...initialPages.map(page => page.index))

          return {
            update(view, previousState) {
              if (internalDispatch || view.state.doc.content.eq(previousState.doc.content)) return

              const previous = documentLayout(previousState.doc)
              const current = documentLayout(view.state.doc)
              const oldPages = new Map(previous.pages.map(page => [page.node, page]))
              const newPages = new Map(current.pages.map(page => [page.node, page]))
              // Retain scheduled work by section and local page if a document command shifted it.
              for (const queue of [dirtyPages, backwardFlowPages]) {
                const pending = [...queue]
                queue.clear()
                for (const index of pending) {
                  const oldPage = previous.pages[index]
                  const section = oldPage && current.byId.get(oldPage.section.id)
                  const retained = oldPage && newPages.get(oldPage.node)
                  if (retained) queue.add(retained.index)
                  else if (section && oldPage.localIndex < section.node.childCount) {
                    queue.add(section.firstPage + oldPage.localIndex)
                  }
                }
              }

              const reflowAround = (page: PageEntry) => {
                dirtyPages.add(page.index)
                backwardFlowPages.add(page.index)
                if (page.localIndex > 0) {
                  dirtyPages.add(page.index - 1)
                  backwardFlowPages.add(page.index - 1)
                  const previousPage = current.pages[page.index - 1]!
                  if (samePaginationGroup(previousPage.node.lastChild, page.node.firstChild)) {
                    const first = paginationGroupSpans(current.pages, page, 0)[0]
                    if (first) {
                      dirtyPages.add(first.page.index)
                      backwardFlowPages.add(first.page.index)
                      if (first.page.localIndex > 0) {
                        dirtyPages.add(first.page.index - 1)
                        backwardFlowPages.add(first.page.index - 1)
                      }
                    }
                  }
                }
              }
              for (const page of current.pages) {
                const predecessor = current.pages[page.index - 1]
                const oldSection = previous.byId.get(page.section.id)
                const oldPage = oldPages.get(page.node)
                const oldPredecessor = predecessor && oldPages.get(predecessor.node)
                if (!oldPage ||
                    (page.localIndex > 0 && oldPredecessor && oldPage.section !== oldPredecessor.section) ||
                    (oldSection && page.localIndex === page.section.node.childCount - 1
                      && page.section.node.childCount < oldSection.node.childCount)) {
                  reflowAround(page)
                }
              }
              requestRun()
            },
            destroy() {
              destroyed = true
              paginationPending.value = false
              if (animationFrame !== null) {
                window.cancelAnimationFrame(animationFrame)
              }
            },
          }
        },
      }),
    ]
  },
})

const DocumentCodeBlock = CodeBlock.extend({
  marks: 'comment',
  addAttributes() {
    const inherited: Attributes = this.parent?.() ?? {}
    return {
      language: {
        ...inherited.language,
        parseHTML: (element: HTMLElement) =>
          element.firstElementChild?.getAttribute('data-language')
          ?? inherited.language?.parseHTML?.(element)
          ?? null,
      },
    }
  },
  renderHTML({ node, HTMLAttributes }) {
    return [
      'pre',
      HTMLAttributes,
      ['code', { 'data-language': node.attrs.language }, 0],
    ]
  },
})

const warnTableAction = (message: string) => ElMessage.warning({ message, grouping: true })

const commitTableEdit = (view: EditorView, transaction: Transaction) => {
  view.dispatch(closeHistory(transaction).setMeta(paginationHistoryKey, true).scrollIntoView())
  view.focus()
}

// Keep one ProseMirror instance for the whole document so 100+ pages do not
// create 100+ independent editors, histories, and event systems.
const editor = useEditor({
  extensions: [
    StarterKit.configure({ document: false, paragraph: false, heading: false, codeBlock: false, orderedList: false }),
    Superscript,
    Subscript,
    NumberedParagraph,
    ParagraphEndMarkers,
    OrderedList.extend({ addInputRules: () => [] }),
    TableKit.configure({
      table: false,
      tableCell: false,
      tableHeader: false,
      tableRow: false,
    }),
    DocumentTable,
    DocumentTableCell,
    DocumentTableRow,
    tableClipboard(commitTableEdit, warnTableAction),
    PreventNestedTables,
    ProtectRuledCells,
    DocumentCodeBlock,
    DocumentHeading,
    HeadingNumber,
    BlockIndentation,
    BlockAlignment,
    ParagraphLineSpacing,
    DocumentNumbering,
    BlockFontSize,
    InlineTextStyle,
    DocumentComment,
    ComparisonHighlights,
    PaginatedDocument,
    DocumentSection,
    sectionControls((id) => openSectionRename(id)),
    HiddenBlocks,
    PageStartElements,
    Page,
    PaginationGroups,
    Pagination,
  ],
  content: createBlankDocument(),
  onBeforeCreate: ({ editor: instance }) => {
    try {
      const saved = readLocalDocument(instance.schema)
      if (saved) instance.setOptions({ content: saved })
    } catch {
      ElMessage.warning('无法读取已保存的文档，已打开空白页。')
    }
  },
  editorProps: {
    transformCopied: removePageWrappersFromClipboard,
    attributes: {
      'data-document-root': '',
      spellcheck: 'true',
    },
  },
  onCreate: ({ editor: editorInstance }) => {
    const visibleCaret = moveCaretOutOfHiddenBlock(editorInstance.state.tr)
    if (visibleCaret) editorInstance.view.dispatch(visibleCaret)
    syncCurrentPage(editorInstance)
    syncSection(editorInstance)
    syncBlockIndent(editorInstance)
    syncBlockStyle(editorInstance)
    syncPageStartElement(editorInstance)
    syncInlineFormats(editorInstance)
    syncTableTools(editorInstance)
  },
  onTransaction: ({ editor: editorInstance }) => {
    syncCurrentPage(editorInstance)
    syncSection(editorInstance)
    syncBlockIndent(editorInstance)
    syncBlockStyle(editorInstance)
    syncPageStartElement(editorInstance)
    syncInlineFormats(editorInstance)
    syncTableTools(editorInstance)
  },
})

watch(() => props.showRulers, refreshTableRuler)
onBeforeUnmount(() => {
  cancelAnimationFrame(tableRulerFrame)
  observeRulerTable()
})

const startColumnResizeRuler = (target: ColumnResizeTarget) => {
  const instance = editor.value
  if (!instance) return
  const page = pageAtPosition(instance.state.doc, target.tablePos + 1)
  if (!page) return

  const dimensions = pageDimensions(readPageOrientation(page.node.attrs.orientation))
  const preview = readTableRuler(instance.view, dimensions.width, target)
  if (!preview) return

  columnResizeOffset.value = 0
  columnResizeRuler.value = {
    page: {
      number: page.index + 1,
      dimensions,
      margins: pageMarginsFromNode(page.node),
      offset: readPageOffset(instance, page.pos) ?? 0,
    },
    context: preview.context,
    index: target.index,
  }
}

const updateColumnResizeRuler = (offset: number) => {
  if (columnResizeRuler.value) columnResizeOffset.value = offset
}

const stopColumnResizeRuler = () => {
  columnResizeRuler.value = null
}

const updateTableColumns = (table: TableRulerContext['table'], widths: number[]) => {
  const instance = editor.value
  if (!instance) return
  const active = tableAtSelection(instance.state.selection)
  if (!active || active.node !== table) return
  const transaction = resizeTableColumnsFromPixels(instance.state, active.start - 1, table, widths)
  if (transaction) instance.view.dispatch(closeHistory(transaction))
}

const updateTableIndent = (originalTable: TableRulerContext['table'], indent: number) => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const table = tableAtSelection(state.selection)
  if (!table || table.node !== originalTable || readTableIndent(table.node.attrs.indentLeft) === indent) return
  view.dispatch(closeHistory(state.tr.setNodeAttribute(table.start - 1, 'indentLeft', indent)))
}

const setBlockStyle = (style: DocumentBlockStyle) => {
  const instance = editor.value
  if (!instance || (style !== 'paragraph' && !isHeadingLevel(style))) return
  const { state, view } = instance
  const { $head } = state.selection
  const block = $head.parent
  if (!isIndentableBlock(block)) return

  const target = state.schema.nodes[style === 'paragraph' ? 'paragraph' : 'heading']
  if (!target) return
  const parent = $head.node($head.depth - 1)
  const index = $head.index($head.depth - 1)
  if (!parent.canReplaceWith(index, index + 1, target, block.marks) ||
      !target.validContent(block.content)) return

  if (target !== block.type || (style !== 'paragraph' && block.attrs.level !== style)) {
    const formatting = {
      ...block.attrs,
      ...readParagraphIndent(block),
      fontSize: parseFontSize(block.attrs.fontSize),
      textAlign: block.attrs.textAlign,
      lineSpacing: readLineSpacing(block.attrs.lineSpacing),
    }
    const attrs = style === 'paragraph' ? formatting : { ...formatting, level: style }
    view.dispatch(state.tr.setNodeMarkup($head.before(), target, attrs).scrollIntoView())
  }
  view.focus()
}

const setParagraphAlignment = (alignment: ParagraphAlignment) => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const tr = alignParagraphs(state, alignment)
  if (tr.docChanged) view.dispatch(closeHistory(tr))
  view.focus()
}

const selectedParagraphBlocks = (selection: Selection) => {
  const blocks: { node: ProseMirrorNode; pos: number }[] = []
  forEachParagraphBlock(selection, (node, pos) => blocks.push({ node, pos }))
  return blocks
}

const prepareParagraphProperties = () => {
  const instance = editor.value
  if (!instance) return
  const { doc, selection } = instance.state
  const blocks = selectedParagraphBlocks(selection)
  const first = blocks[0]
  if (!first) return

  const { node, pos } = first
  const cell = cellAtPosition(doc.resolve(pos + 1))
  const marker = node.firstChild?.type.name === HeadingNumber.name ? node.firstChild : null
  const indent = readParagraphIndent(node)
  const properties: ParagraphProperties = {
    leftIndentCm: paragraphDialogLeft(indent),
    indentRight: indent.indentRight,
    firstLineOffset: indent.firstLineOffset,
    textAlign: effectiveParagraphAlignment(node, cell?.node),
    lineSpacing: readLineSpacing(node.attrs.lineSpacing),
  }
  return {
    properties,
    number: marker?.textContent ?? '',
    text: node.textBetween(marker?.nodeSize ?? 0, node.content.size, '', leaf =>
      leaf.type.name === 'hardBreak' ? '\n' : ''),
    apply(changes: Partial<ParagraphProperties>) {
      if (instance.isDestroyed) return false
      const { leftIndentCm, firstLineOffset, ...otherChanges } = changes
      const entries = Object.entries(otherChanges)
      const leftChanged = leftIndentCm !== undefined || firstLineOffset !== undefined
      if (!entries.length && !leftChanged) return true

      const { state, view } = instance
      const current = selectedParagraphBlocks(state.selection)
      if (current.length !== blocks.length || current.some((block, index) => block.node !== blocks[index]?.node)) {
        return false
      }

      const { tr } = state
      for (const { node, pos } of current) {
        if (leftChanged) {
          const before = readParagraphIndent(node)
          const offset = firstLineOffset ?? before.firstLineOffset
          const indentLeft = paragraphContinuationLeft(leftIndentCm ?? paragraphDialogLeft(before), offset)
          if (indentLeft !== before.indentLeft) tr.setNodeAttribute(pos, 'indentLeft', indentLeft)
          if (offset !== before.firstLineOffset) tr.setNodeAttribute(pos, 'firstLineOffset', offset)
        }
        for (const [key, value] of entries) {
          if (node.attrs[key] !== value) tr.setNodeAttribute(pos, key, value)
        }
      }
      if (tr.docChanged) view.dispatch(closeHistory(tr))
      return true
    },
  }
}

const setBlockFontSize = (size: number, focusEditor: boolean) => {
  const instance = editor.value
  if (!instance || parseFontSize(size) === null) return
  const { state, view } = instance
  const { selection } = state
  if (selection instanceof CellSelection) {
    const transaction = setFontSizeInCells(state, selection, size)
    if (transaction.docChanged) view.dispatch(closeHistory(transaction))
  } else if (!selection.empty) {
    instance.commands.setMark('textStyle', { fontSize: size })
  } else if (isIndentableBlock(selection.$head.parent)) {
    const transaction = setFontSizeAtCursor(state, size)
    if (transaction.docChanged || transaction.storedMarksSet) view.dispatch(transaction)
  } else {
    return
  }
  if (focusEditor) view.focus()
}

const updateBlockIndent = (handle: IndentHandle, delta: number) => {
  const instance = editor.value
  if (!instance || !delta) return
  const { doc, selection, tr } = instance.state
  const { view } = instance
  const cellWidths = new Map<number, number>()
  const update = (node: ProseMirrorNode, pos: number) => {
    if (!isIndentableBlock(node)) return
    const page = pageAtPosition(doc, pos + 1)
    if (!page) return false
    const { marginLeftCm, marginRightCm } = pageMarginsFromNode(page.node)
    const { width } = pageDimensions(readPageOrientation(page.node.attrs.orientation))
    const before = readParagraphIndent(node)
    const cell = cellAtPosition(doc.resolve(pos + 1))
    let after: ParagraphIndent
    if (cell) {
      let cellWidth = cellWidths.get(cell.pos)
      if (cellWidth === undefined) {
        const box = cellTextBox(view, cell.pos)
        const pageElement = view.nodeDOM(page.pos)
        if (!box || !(pageElement instanceof HTMLElement)) return false
        const pagePixels = pageElement.getBoundingClientRect().width
        if (!pagePixels) return false
        cellWidth = (box.end - box.start) / pagePixels * width / 10
        if (!cellWidth) return false
        cellWidths.set(cell.pos, cellWidth)
      }
      after = adjustCellIndent(before, handle, delta, cellWidth)
    } else {
      after = adjustIndent(before, handle, delta, width / 10 - marginLeftCm - marginRightCm, marginLeftCm, marginRightCm)
    }
    if (indentKeys.some(key => before[key] !== after[key])) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, ...after })
    }
    return false
  }
  if (selection.empty) {
    const { $from } = selection
    if (isIndentableBlock($from.parent)) update($from.parent, $from.before())
  } else {
    for (const { $from, $to } of selection.ranges) doc.nodesBetween($from.pos, $to.pos, update)
  }
  if (tr.docChanged) view.dispatch(tr)
}

const setCurrentPageMargins = (changes: Partial<PageMargins>, fromRuler = false) => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const page = pageAtPosition(state.doc, state.selection.head)
  if (!page) return

  const previous = pageMarginsFromNode(page.node)
  const margins = { ...previous, ...changes }
  if (!samePageMargins(previous, margins) && validPageMargins(margins, readPageOrientation(page.node.attrs.orientation))) {
    const transaction = state.tr.setNodeMarkup(page.pos, undefined, { ...page.node.attrs, ...margins })
    view.dispatch(fromRuler ? transaction.setMeta('addToHistory', false) : closeHistory(transaction).scrollIntoView())
  }
  if (!fromRuler) view.focus()
}

const updateCurrentPageMargin = (key: MarginKey, value: number) =>
  setCurrentPageMargins({ [key]: value }, true)

const setCurrentPageOrientation = (orientation: PageOrientation) => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const page = pageAtPosition(state.doc, state.selection.head)
  if (!page) return

  if (orientation !== readPageOrientation(page.node.attrs.orientation)) {
    const margins = fitPageMargins(pageMarginsFromNode(page.node), orientation)
    view.dispatch(closeHistory(state.tr.setNodeMarkup(page.pos, undefined, {
      ...page.node.attrs,
      ...margins,
      orientation,
    })).scrollIntoView())
  }
  view.focus()
}

const insertTable = (size: TableSize) => {
  const instance = editor.value
  if (!instance || !isValidTableSize(size) || tableAtSelection(instance.state.selection)) return

  const inserted = instance.chain()
    .command(({ tr }) => {
      closeHistory(tr)
      if (!tr.selection.empty) tr.setSelection(Selection.near(tr.selection.$head))
      return true
    })
    .insertTable({ ...size, withHeaderRow: false })
    .command(({ tr, state }) => {
      const table = findParentNodeClosestToPos(tr.selection.$head, node => node.type === state.schema.nodes.table)
      const paragraph = state.schema.nodes.paragraph
      if (!table || !paragraph) return true

      const afterTable = tr.doc.resolve(table.pos + table.node.nodeSize)
      const index = afterTable.index()
      if (index === afterTable.parent.childCount && afterTable.parent.canReplaceWith(index, index, paragraph)) {
        tr.insert(afterTable.pos, paragraph.create())
      }
      return true
    })
    .run()

  if (inserted) instance.view.focus()
}

const prepareTableBorders = () => {
  const instance = editor.value
  const table = instance && tableAtSelection(instance.state.selection)
  if (!instance || !table) return

  const position = table.start - 1
  const { node } = table
  const initial = readTableBorders(node.attrs.borders)
  return {
    initial,
    apply(draft: TableBorders) {
      if (instance.isDestroyed || instance.state.doc.nodeAt(position) !== node) return false
      const borders = readTableBorders(draft)
      if (!sameTableBorders(initial, borders)) {
        instance.view.dispatch(closeHistory(instance.state.tr.setNodeAttribute(position, 'borders', borders)))
      }
      return true
    },
  }
}

const prepareTableProperties = () => {
  const instance = editor.value
  const table = instance && tableAtSelection(instance.state.selection)
  if (!instance || !table) return

  const position = table.start - 1
  const { node } = table
  return {
    initial: readTableProperties(node.attrs),
    apply(draft: TableProperties) {
      if (instance.isDestroyed || instance.state.doc.nodeAt(position) !== node) return false
      if (countTableNameCharacters(draft.tableName) > MAX_TABLE_NAME_LENGTH) return false
      const properties = readTableProperties(draft)
      const tr = closeHistory(instance.state.tr)
      for (const key of Object.keys(properties) as (keyof TableProperties)[]) {
        if (node.attrs[key] !== properties[key]) tr.setNodeAttribute(position, key, properties[key])
      }
      if (tr.docChanged) instance.view.dispatch(tr)
      return true
    },
  }
}

const setTableCellLine = (line: CellLine | null) => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const transaction = state.tr
  let hasContent = false
  forEachCellAtSelection(state.selection, (cell, position) => {
    if (line && !isEmptyCell(cell)) hasContent = true
    if (cell.attrs.cellLine !== line) transaction.setNodeAttribute(position, 'cellLine', line)
  })
  if (hasContent) {
    ElMessage.warning({ message: '画线只适用于空单元格，选区中有内容。', grouping: true })
    return
  }

  if (transaction.docChanged) view.dispatch(closeHistory(transaction))
  view.focus()
}

const alignTableCells = (requested: TableCellAlignment) => {
  const instance = editor.value
  if (!instance) return

  const { state, view } = instance
  const { available, alignment } = readTableCellAlignment(state.selection)
  if (!available) return

  const reset = alignment?.textAlign === requested.textAlign
    && alignment?.verticalAlign === requested.verticalAlign
  const textAlign = reset ? null : requested.textAlign
  const verticalAlign = reset ? null : requested.verticalAlign
  const transaction = state.tr
  forEachCellAtSelection(state.selection, (cell, position) => {
    if (cell.attrs.textAlign !== textAlign) transaction.setNodeAttribute(position, 'textAlign', textAlign)
    if (cell.attrs.verticalAlign !== verticalAlign) transaction.setNodeAttribute(position, 'verticalAlign', verticalAlign)
  })
  if (transaction.docChanged) view.dispatch(closeHistory(transaction))
  view.focus()
}

const toggleTableNumbered = () => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const table = tableAtSelection(state.selection)
  if (!table) return

  const numbered = table.node.attrs.isNumbered !== true
  view.dispatch(closeHistory(state.tr.setNodeAttribute(table.start - 1, 'isNumbered', numbered)))
  view.focus()
}

const columnSettingsPageWidth = (doc: ProseMirrorNode, position: number) => {
  const page = pageAtPosition(doc, position)
  return page ? pageContentWidthCm(page.node.attrs) : null
}

const prepareTableColumnSettings = () => {
  const instance = editor.value
  if (!instance) return
  const { state } = instance
  const table = tableAtSelection(state.selection)
  if (!table) return
  const availableWidth = columnSettingsPageWidth(state.doc, table.start)
  if (availableWidth === null) return

  const { node } = table
  const position = table.start - 1
  const widths = readTableColumnWidths(node)
  if (!widths.length) return
  const settings: TableColumnSettings = {
    availableWidth,
    layout: { widths, indentLeft: readTableIndent(node.attrs.indentLeft) },
    subjectIndex: tableSubjectIndex(node.attrs.isNumbered === true, widths.length),
  }
  return {
    settings,
    apply(layout: TableColumnLayout) {
      if (instance.isDestroyed) return false
      const { state, view } = instance
      if (state.doc.nodeAt(position) !== node || columnSettingsPageWidth(state.doc, position + 1) !== availableWidth) {
        return false
      }
      if (layout.indentLeft === settings.layout.indentLeft
        && layout.widths.every((width, index) => width === settings.layout.widths[index])) return true

      const transaction = resizeTableColumns(state, position, node, layout.widths) ?? state.tr
      if (layout.indentLeft !== settings.layout.indentLeft) {
        transaction.setNodeAttribute(position, 'indentLeft', layout.indentLeft)
      }
      if (transaction.docChanged) view.dispatch(closeHistory(transaction))
      return true
    },
  }
}

const focusEditor = () => {
  const instance = editor.value
  if (instance && !instance.isDestroyed) instance.view.focus()
}

const applyTableStructure = (instance: Editor, result: Transaction | string) => {
  if (typeof result === 'string') {
    warnTableAction(result)
    instance.view.focus()
  } else {
    commitTableEdit(instance.view, result)
  }
}

let clipboardBusy = false
const runTableClipboardAction = async (action: TableClipboardAction) => {
  const instance = editor.value
  if (!instance || clipboardBusy) return
  const { state, view } = instance
  const unchanged = () => view.state.doc === state.doc && view.state.selection.eq(state.selection)

  clipboardBusy = true
  try {
    if (action === 'paste') {
      const location = tablePasteLocation(state)
      if (typeof location === 'string') {
        warnTableAction(location)
        return
      }
      const table = await readTableClipboard(view)
      if (view.isDestroyed) return
      if (!unchanged()) {
        warnTableAction('粘贴位置已发生变化，请重新选择位置后粘贴。')
        return
      }
      if (!table) {
        warnTableAction('剪贴板中没有可粘贴的单张表格。')
        return
      }
      applyTableStructure(instance, pasteWholeTable(view.state, table))
      return
    }

    const table = tableAtSelection(state.selection)
    if (!table) return
    await writeTableClipboard(view, table.node)
    if (view.isDestroyed) return
    if (action === 'cut') {
      if (!unchanged()) {
        warnTableAction('已复制表格。位置已发生变化，请回到要剪切的表格内再试一次。')
        return
      }
      commitTableEdit(view, cutWholeTable(view.state, { node: table.node, pos: table.start - 1 }))
    } else if (unchanged()) {
      view.focus()
    }
    ElMessage.success({ message: action === 'copy' ? '已复制表格' : '已剪切表格', grouping: true })
  } catch {
    if (!view.isDestroyed) warnTableAction(action === 'paste'
      ? '无法读取剪贴板，请允许访问剪贴板或使用粘贴快捷键。'
      : '无法写入剪贴板，请允许访问剪贴板或使用复制、剪切快捷键。')
  } finally {
    clipboardBusy = false
  }
}

const mergeAdjacentTable = (direction: -1 | 1) => {
  const instance = editor.value
  if (instance) applyTableStructure(instance, mergeTable(instance.state, direction))
}

const prepareTableSplit = () => {
  const instance = editor.value
  if (!instance) return
  const { state } = instance
  const pending = planTableSplit(state)
  if (typeof pending === 'string') {
    applyTableStructure(instance, pending)
    return
  }
  if (!pending.headers.length) {
    applyTableStructure(instance, splitTable(state, pending, false))
    return
  }

  return {
    headerCount: pending.headers.length,
    canCopyHeaders: pending.canCopyHeaders,
    apply(copyHeaders: boolean) {
      if (instance.isDestroyed || (copyHeaders && !pending.canCopyHeaders)) return
      const plan = planTableSplit(instance.state)
      if (typeof plan === 'string' || plan.table.node !== pending.table.node
          || plan.boundary - plan.table.pos !== pending.boundary - pending.table.pos) {
        applyTableStructure(instance, '表格或拆分位置已发生变化，请重新选择拆分位置。')
        return
      }
      applyTableStructure(instance, splitTable(instance.state, plan, copyHeaders))
    },
  }
}

const undo = () => {
  return editor.value?.chain().focus().undo().run() ?? false
}

const redo = () => {
  return editor.value?.chain().focus().redo().run() ?? false
}

const getJSON = () => {
  const instance = editor.value
  if (!instance) return
  finishNumberEditing(instance.view)
  return instance.getJSON()
}

const replaceDocument = (content: JSONContent) => {
  const instance = editor.value
  if (!instance) return false
  const previous = instance.state.doc
  const applied = instance.chain()
    .command(({ tr }) => {
      closeHistory(tr).setMeta(preserveImportedColumnWidths, true)
      return true
    })
    .setContent(content, { errorOnInvalidContent: true })
    .command(({ tr }) => {
      tr.setSelection(Selection.atStart(tr.doc)).scrollIntoView()
      return true
    })
    .run()
  if (!applied || instance.state.doc === previous) return false
  instance.commands.focus()
  return true
}

const syncSection = (instance: Editor) => {
  const section = currentSection(instance)
  if (!section) return
  const status = {
    number: section.index + 1,
    name: String(section.node.attrs.name ?? ''),
    total: documentLayout(instance.state.doc).sections.length,
    canSplit: sectionBlockBoundary(instance.state.selection.$head) !== null,
  }
  const previous = sectionStatus.value
  if (status.number === previous.number && status.name === previous.name &&
      status.total === previous.total && status.canSplit === previous.canSplit) return
  sectionStatus.value = status
  emit('sectionChange', status)
}

const readSectionForRename = (id?: string) => {
  const instance = editor.value
  if (!instance) return
  const section = id === undefined ? currentSection(instance) : documentLayout(instance.state.doc).byId.get(id)
  if (section) return { id: section.id, name: String(section.node.attrs.name ?? '') }
}

const openSectionRename = (id: string) => {
  const section = readSectionForRename(id)
  if (section) sectionRenameDialog.value?.show(section)
}

const renameSection = (id: string, name: string) => {
  const instance = editor.value
  const section = instance && documentLayout(instance.state.doc).byId.get(id)
  if (instance && section && name !== section.node.attrs.name) {
    instance.view.dispatch(closeHistory(instance.state.tr.setNodeAttribute(section.pos, 'name', name)))
  }
}

const runSectionAction = (action: SectionAction) => {
  const instance = editor.value
  if (!instance) return
  const { state, view } = instance
  const section = currentSection(instance)
  const sectionType = state.schema.nodes.section
  if (!section || !sectionType) return
  const tr = closeHistory(state.tr)
  let focus: number
  if (action === 'merge') {
    if (section.index === 0 || !canJoin(tr.doc, section.pos)) return
    tr.join(section.pos)
    focus = tr.mapping.map(state.selection.head)
  } else {
    const page = pageAtPosition(state.doc, state.selection.head)
    const attributes = { id: newSectionId(), name: '' }
    const after = section.pos + section.node.nodeSize

    if (action === 'insert') {
      tr.insert(after, sectionType.create(attributes, emptyPage(state.doc, section.node.lastChild)))
      focus = after + 2
    } else {
      const boundary = sectionBlockBoundary(state.selection.$head)
      if (!page || boundary === null) return
      const localOffset = boundary - page.pos - 1
      const left = section.node.children.slice(0, page.localIndex)
      if (localOffset > 0) left.push(page.node.copy(page.node.content.cut(0, localOffset)))
      if (!left.length) left.push(emptyPage(state.doc, page.node))
      const right = [page.node.copy(page.node.content.cut(localOffset)), ...section.node.children.slice(page.localIndex + 1)]
      const previous = section.node.copy(Fragment.fromArray(left))
      const next = sectionType.create(attributes, right)
      tr.replaceWith(section.pos, after, [previous, next])
      focus = section.pos + previous.nodeSize + 2
      retainCommentDraftOnMove(tr, boundary, after - 1, focus)
    }
  }

  tr.setSelection(Selection.near(tr.doc.resolve(focus)))
  view.dispatch(tr.scrollIntoView())
  view.focus()
}

const toggleInlineFormat = (format: InlineFormat) => {
  const instance = editor.value
  if (!instance) return
  instance.chain().focus()[inlineFormatCommands[format]]().run()
}

const toggleCurrentPageStartElement = () => {
  if (editor.value) togglePageStartElement(editor.value)
}

defineExpose({
  getJSON, replaceDocument, undo, redo, runSectionAction, setBlockStyle, setBlockFontSize, setParagraphAlignment, toggleInlineFormat,
  prepareParagraphProperties, toggleCurrentPageStartElement,
  setCurrentPageOrientation, setCurrentPageMargins, insertTable,
  toggleTableNumbered, prepareTableBorders, prepareTableProperties, prepareTableColumnSettings, alignTableCells, setTableCellLine,
  prepareTableSplit, mergeAdjacentTable, runTableClipboardAction, focusEditor, readSectionForRename, renameSection,
})
</script>

<template>
  <div class="word-editor-layout" :class="{ 'is-ribbon-panel-pinned': ribbonPanelPinned }">
    <WordDocumentOutline v-if="editor" :editor="editor" :is-pagination-pending="isPaginationPending" />
    <div
      class="word-editor-canvas"
      :class="{
        'is-table-gridlines-hidden': !showTableGridlines,
        'is-cell-alignment-visible': showCellAlignment,
        'has-comment-lane': commentLaneVisible,
        'has-comparison-lane': showDocumentComparison,
        'has-highlighted-heading-numbers': highlightHeadingNumbers,
        'has-hidden-paragraph-marks': !showParagraphMarks,
      }"
      :style="{
        '--document-width': `${documentWidth}mm`,
        '--current-page-width': `${rulerPage.dimensions.width}mm`,
        '--current-page-height': `${rulerPage.dimensions.height}mm`,
      }"
    >
      <WordRulers
        v-if="showRulers"
        :current-page-number="rulerPage.number"
        :page-width="rulerPage.dimensions.width"
        :page-height="rulerPage.dimensions.height"
        :page-offset="rulerPage.offset"
        :margins="rulerPage.margins"
        :paragraph-indent="columnResizeRuler && !columnResizeRuler.context.cell ? null : paragraphIndent"
        :table-ruler="columnResizeRuler?.context ?? tableRuler"
        :column-resize-preview="rulerColumnPreview"
        @column-resize="updateTableColumns"
        @table-indent-change="updateTableIndent"
        @margin-change="updateCurrentPageMargin"
        @indent-change="updateBlockIndent"
      />

      <main class="document-workspace">
        <EditorContent v-if="editor" :editor="editor" class="paginated-editor" />
        <WordPaginationMarkers v-if="editor" :editor="editor" :show-groups="showPaginationGroups" />
        <WordHiddenBlockMarkers v-if="editor" :editor="editor" />
        <WordComments v-if="editor" :editor="editor" @lane-change="commentLaneVisible = $event" />
        <WordComparison
          v-if="editor && showDocumentComparison"
          :editor="editor"
          :comment-lane-visible="commentLaneVisible"
          @close="emit('closeDocumentComparison')"
        />
      </main>
      <div class="word-section-status" :title="sectionLabel(sectionStatus.number, sectionStatus.name)">
        <span>{{ sectionLabel(sectionStatus.number, sectionStatus.name) }}</span>
        <span>共 {{ sectionStatus.total }} 节</span>
      </div>
      <SectionRenameDialog ref="sectionRenameDialog" @apply="renameSection" />
      <WordEditorContextMenu v-if="editor" :editor="editor" />
      <WordTableInsertControls v-if="editor" :editor="editor" />
      <WordTableResizeControls
        v-if="editor"
        :editor="editor"
        @column-resize-start="startColumnResizeRuler"
        @column-resize-preview="updateColumnResizeRuler"
        @column-resize-end="stopColumnResizeRuler"
      />
    </div>
  </div>
</template>

<style src="./WordEditor.css"></style>
