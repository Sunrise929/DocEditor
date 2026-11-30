import { Extension } from '@tiptap/core'
import { DOMParser, Fragment, Slice, type Node as ProseMirrorNode } from '@tiptap/pm/model'
import { NodeSelection, Plugin, Selection, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import { CellSelection, selectedRect } from '@tiptap/pm/tables'
import type { EditorView } from '@tiptap/pm/view'
import { sectionBlockBoundary } from './documentSections'
import { tableAtSelection } from './documentTable'

export type TableClipboardAction = 'copy' | 'cut' | 'paste'
type TableTarget = { node: ProseMirrorNode; pos: number }
type CommitTableEdit = (view: EditorView, transaction: Transaction) => void

const selectedWholeTable = (state: EditorState): TableTarget | null => {
  const { selection } = state
  if (selection instanceof NodeSelection && selection.node.type.name === 'table') {
    return { node: selection.node, pos: selection.from }
  }
  if (!(selection instanceof CellSelection)) return null
  const { top, bottom, left, right, map, table, tableStart } = selectedRect(state)
  return top === 0 && left === 0 && bottom === map.height && right === map.width
    ? { node: table, pos: tableStart - 1 } : null
}

const completeTable = (slice: Slice) => {
  const first = slice.content.firstChild
  return slice.openStart === 0 && slice.openEnd === 0 && slice.content.childCount === 1 && first?.type.name === 'table'
    ? first : null
}

const tableSlice = (table: ProseMirrorNode) => new Slice(Fragment.from(table), 0, 0)

export const writeTableClipboard = async (view: EditorView, table: ProseMirrorNode) => {
  const { dom, text } = view.serializeForClipboard(tableSlice(table))
  await navigator.clipboard.write([new ClipboardItem({
    'text/html': new Blob([dom.innerHTML], { type: 'text/html' }),
    'text/plain': new Blob([text], { type: 'text/plain' }),
  })])
}

export const readTableClipboard = async (view: EditorView) => {
  const items = await navigator.clipboard.read()
  const item = items.find(entry => entry.types.includes('text/html'))
  if (!item) return null

  const template = view.dom.ownerDocument.createElement('template')
  template.innerHTML = await (await item.getType('text/html')).text()
  if (view.isDestroyed) return null
  const tables = template.content.querySelectorAll('table')
  if (tables.length !== 1) return null

  const table = tables[0]!
  const sliceData = table.closest('[data-pm-slice]')?.getAttribute('data-pm-slice')
  if (sliceData && !/^0 0\s/.test(sliceData)) return null

  template.content.replaceChildren(table)
  const parsed = DOMParser.fromSchema(view.state.schema).parseSlice(template.content, {
    preserveWhitespace: Boolean(sliceData),
  })
  const node = parsed.content.firstChild
  if (parsed.content.childCount !== 1 || node?.type.name !== 'table' || !node.childCount) return null

  let slice = tableSlice(node)
  view.someProp('transformPasted', transform => { slice = transform(slice, view, false) })
  return completeTable(slice)
}

export const tablePasteLocation = (state: EditorState) => {
  const { doc, selection } = state
  if (tableAtSelection(selection)) return '请将光标移到表格外再粘贴表格。'
  const boundary = selection instanceof TextSelection ? sectionBlockBoundary(selection.$head) : null
  if (boundary === null) return '请先将光标放在要粘贴表格的位置。'

  const block = doc.nodeAt(boundary)
  if (!block) return { from: boundary, to: boundary }
  const after = boundary + block.nodeSize
  return { from: block.type.name === 'paragraph' && block.content.size === 0 ? boundary : after, to: after }
}

export const pasteWholeTable = (state: EditorState, table: ProseMirrorNode) => {
  const location = tablePasteLocation(state)
  if (typeof location === 'string') return location
  const { from, to } = location
  const tr = state.tr.replaceWith(from, to, table)
  return tr.setSelection(Selection.near(tr.doc.resolve(from + 1), 1))
    .setMeta('paste', true).setMeta('uiEvent', 'paste')
}

export const cutWholeTable = (state: EditorState, { node, pos }: TableTarget) => {
  const $pos = state.doc.resolve(pos)
  const index = $pos.index()
  const needsParagraph = ($pos.parent.type.name === 'page' && $pos.parent.childCount === 1 && $pos.node(-1).childCount === 1)
    || !$pos.parent.canReplace(index, index + 1)
  const end = pos + node.nodeSize
  const tr = needsParagraph ? state.tr.replaceWith(pos, end, state.schema.nodes.paragraph!.create())
    : state.tr.delete(pos, end)
  return tr.setSelection(Selection.near(tr.doc.resolve(pos), 1)).setMeta('uiEvent', 'cut')
}

export const tableClipboard = (commit: CommitTableEdit, warn: (message: string) => void) => Extension.create({
  name: 'tableClipboard',
  priority: 1100,

  addProseMirrorPlugins() {
    const copyOrCut = (view: EditorView, event: ClipboardEvent) => {
      const target = selectedWholeTable(view.state)
      if (!target) return false
      event.preventDefault()
      const data = event.clipboardData
      if (!data) {
        warn('无法访问剪贴板，请使用工具栏的复制或剪切表格按钮。')
        return true
      }
      const { dom, text } = view.serializeForClipboard(tableSlice(target.node))
      data.setData('text/html', dom.innerHTML)
      data.setData('text/plain', text)
      if (event.type === 'cut' && view.editable) commit(view, cutWholeTable(view.state, target))
      return true
    }

    return [new Plugin({
      props: {
        handleDOMEvents: { copy: copyOrCut, cut: copyOrCut },
        handlePaste(view, _event, slice) {
          const table = completeTable(slice)
          if (!table) return false
          const result = pasteWholeTable(view.state, table)
          if (typeof result === 'string') warn(result)
          else commit(view, result)
          return true
        },
      },
    })]
  },
})
