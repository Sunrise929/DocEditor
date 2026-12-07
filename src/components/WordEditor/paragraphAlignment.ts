import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { EditorState, Selection } from '@tiptap/pm/state'
import { CellSelection } from '@tiptap/pm/tables'
import { cellAtPosition } from './tableRuler'

export const paragraphAlignments = ['left', 'center', 'right', 'justify'] as const
export type ParagraphAlignment = typeof paragraphAlignments[number]
export type ParagraphAlignmentState = { available: boolean; alignment: ParagraphAlignment | null }

export const defaultParagraphAlignment: ParagraphAlignment = 'justify'

const blockTypes = ['paragraph', 'heading']

const readAlignment = (value: unknown): ParagraphAlignment | null =>
  paragraphAlignments.find(alignment => alignment === value) ?? null

export const BlockAlignment = Extension.create({
  name: 'blockAlignment',

  addGlobalAttributes() {
    return [{
      types: blockTypes,
      attributes: {
        textAlign: {
          default: null,
          parseHTML: element => readAlignment(element.style.textAlign),
          renderHTML: attrs => ({
            style: `text-align: ${readAlignment(attrs.textAlign)
              ?? `var(--word-table-cell-text-align, ${defaultParagraphAlignment})`}`,
          }),
        },
      },
    }]
  },
})

export const forEachParagraphBlock = (selection: Selection, visit: (block: ProseMirrorNode, pos: number) => void) => {
  const visitNode = (node: ProseMirrorNode, pos: number) => {
    if (blockTypes.includes(node.type.name)) visit(node, pos)
    return !node.isTextblock
  }

  if (selection instanceof CellSelection) {
    selection.forEachCell((cell, pos) => cell.descendants((node, offset) => visitNode(node, pos + 1 + offset)))
  } else if (selection.empty) {
    const { $head } = selection
    if (blockTypes.includes($head.parent.type.name)) visit($head.parent, $head.before())
  } else {
    for (const { $from, $to } of selection.ranges) $from.doc.nodesBetween($from.pos, $to.pos, visitNode)
  }
}

export const effectiveParagraphAlignment = (node: ProseMirrorNode, cell?: ProseMirrorNode): ParagraphAlignment =>
  readAlignment(node.attrs.textAlign) ?? readAlignment(cell?.attrs.textAlign) ?? defaultParagraphAlignment

export const readParagraphAlignment = ({ doc, selection }: EditorState): ParagraphAlignmentState => {
  const result: ParagraphAlignmentState = { available: false, alignment: null }
  forEachParagraphBlock(selection, (node, pos) => {
    const cell = cellAtPosition(doc.resolve(pos + 1))
    const alignment = effectiveParagraphAlignment(node, cell?.node)
    if (!result.available) result.alignment = alignment
    else if (result.alignment !== alignment) result.alignment = null
    result.available = true
  })
  return result
}

export const setParagraphAlignment = ({ selection, tr }: EditorState, alignment: ParagraphAlignment) => {
  forEachParagraphBlock(selection, (node, pos) => {
    if (node.attrs.textAlign !== alignment) tr.setNodeAttribute(pos, 'textAlign', alignment)
  })
  return tr
}
