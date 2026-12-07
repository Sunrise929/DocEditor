import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { ParagraphIndent } from '../WordRulers/paragraphIndent'
import { marginValue } from './pageGeometry'
import type { ParagraphAlignment } from './paragraphAlignment'

export type ParagraphProperties = Omit<ParagraphIndent, 'indentLeft'> & {
  leftIndentCm: number
  textAlign: ParagraphAlignment
  lineSpacing: number | null
}

export const readParagraphIndent = (node: ProseMirrorNode): ParagraphIndent => ({
  indentLeft: marginValue(node.attrs.indentLeft, 0),
  indentRight: marginValue(node.attrs.indentRight, 0),
  firstLineOffset: marginValue(node.attrs.firstLineOffset, 0),
})

export const hangingIndentCm = (firstLineOffset: unknown) => Math.max(0, -marginValue(firstLineOffset, 0))

export const paragraphDialogLeft = ({ indentLeft, firstLineOffset }: ParagraphIndent) =>
  firstLineOffset < 0 ? Number((indentLeft + firstLineOffset).toFixed(12)) : indentLeft

export const paragraphContinuationLeft = (leftIndentCm: number, firstLineOffset: number) =>
  firstLineOffset < 0 ? Number((leftIndentCm - firstLineOffset).toFixed(12)) : leftIndentCm

export const readLineSpacing = (value: unknown) =>
  typeof value === 'number' && value > 0 && Number.isFinite(value * 1.5) ? value : null

export const paragraphLineHeight = (spacing: number | null) => 1.5 * (spacing ?? 1)

export const ParagraphLineSpacing = Extension.create({
  name: 'paragraphLineSpacing',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        lineSpacing: {
          default: null,
          parseHTML: element => readLineSpacing(Number(element.getAttribute('data-line-spacing'))),
          renderHTML: attrs => {
            const spacing = readLineSpacing(attrs.lineSpacing)
            return spacing === null ? {} : {
              'data-line-spacing': spacing,
              style: `line-height: ${paragraphLineHeight(spacing)}`,
            }
          },
        },
      },
    }]
  },
})
