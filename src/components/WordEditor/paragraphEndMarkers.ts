import { Extension } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view'
import { documentLayout, type PageEntry } from './documentSections'

const renderMarker = (view: EditorView) => {
  const marker = view.dom.ownerDocument.createElement('span')
  marker.className = 'word-paragraph-end'
  marker.setAttribute('aria-hidden', 'true')
  return marker
}

const markerOptions = { side: 1, key: 'paragraph-end', ignoreSelection: true }
const markerKey = new PluginKey<DecorationSet>('paragraphEndMarkers')

const pageMarkers = ({ node, pos }: PageEntry) => {
  const markers: Decoration[] = []
  const contentStart = pos + 1
  node.descendants((child, offset) => {
    if (child.type.spec.tableRole === 'table') return false
    if (child.type.name !== 'paragraph' && child.type.name !== 'heading') return
    const end = contentStart + offset + child.nodeSize - 1
    markers.push(Decoration.widget(end, renderMarker, markerOptions))
    return false
  })
  return markers
}

export const ParagraphEndMarkers = Extension.create({
  name: 'paragraphEndMarkers',

  addProseMirrorPlugins() {
    return [new Plugin<DecorationSet>({
      key: markerKey,
      state: {
        init: (_, { doc }) => DecorationSet.create(doc, documentLayout(doc).pages.flatMap(pageMarkers)),
        apply(transaction, markers) {
          const { before, doc, mapping } = transaction
          if (before.content === doc.content) return markers

          const previousPages = new Map<number, ProseMirrorNode>()
          for (const { node, pos } of documentLayout(before).pages) {
            const mapped = mapping.mapResult(pos, 1)
            if (!mapped.deleted) previousPages.set(mapped.pos, node)
          }

          // Map untouched pages and rebuild only pages whose content changed or moved.
          const mappedMarkers = markers.map(mapping, doc)
          const stale: Decoration[] = []
          const fresh: Decoration[] = []
          for (const page of documentLayout(doc).pages) {
            if (previousPages.get(page.pos) === page.node) continue
            stale.push(...mappedMarkers.find(page.pos + 1, page.pos + page.node.nodeSize - 1))
            fresh.push(...pageMarkers(page))
          }
          return mappedMarkers.remove(stale).add(doc, fresh)
        },
      },
      props: {
        decorations: state => markerKey.getState(state),
      },
    })]
  },
})
