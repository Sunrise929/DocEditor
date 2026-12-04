import { Extension } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { ChangeAnchor, ChangeKind, DocumentChange } from './documentComparison'

type Range = ChangeAnchor & { ids: number[]; kind: ChangeKind }
type ComparisonHighlights = { base: DecorationSet; displayed: DecorationSet; active: number | null }
type Update = { changes: DocumentChange[] } | { active: number | null }
type PageContentMove = { from: number; to: number; destination: number }

export const comparisonHighlightsKey = new PluginKey<ComparisonHighlights>('comparisonHighlights')
export const paginationReflowKey = new PluginKey<PageContentMove | true>('paginationReflow')

const highlight = ({ from, to, inline, ids, kind }: Range) => {
  const attrs = { 'data-document-change': ids.join(' '), 'data-document-change-kind': kind }
  const spec = { ids, kind, inline }
  return inline ? Decoration.inline(from, to, attrs, spec) : Decoration.node(from, to, attrs, spec)
}

const createRanges = (changes: DocumentChange[]) => {
  const ranges = new Map<string, Range>()
  changes.forEach((change, id) => {
    for (const anchor of change.anchors) {
      const key = `${anchor.from}:${anchor.to}:${Boolean(anchor.inline)}`
      const range = ranges.get(key)
      if (range) range.ids.push(id)
      else ranges.set(key, { ...anchor, ids: [id], kind: change.details[0]!.kind })
    }
  })
  return [...ranges.values()].map(highlight)
}

export const ComparisonHighlights = Extension.create({
  name: 'documentComparisonHighlights',
  addProseMirrorPlugins() {
    return [new Plugin<ComparisonHighlights>({
      key: comparisonHighlightsKey,
      state: {
        init: () => ({ base: DecorationSet.empty, displayed: DecorationSet.empty, active: null }),
        apply(tr, state) {
          const action = tr.getMeta(comparisonHighlightsKey) as Update | undefined
          if (!action && (!tr.docChanged || state.base === DecorationSet.empty)) return state

          if (action && 'changes' in action) {
            const base = DecorationSet.create(tr.doc, createRanges(action.changes))
            return { base, displayed: base, active: null }
          }
          const active = action ? action.active : state.active
          if (!tr.docChanged && active === state.active) return state
          let base = state.base
          if (tr.docChanged) {
            const move = tr.getMeta(paginationReflowKey) as PageContentMove | true | undefined
            const relocated: Decoration[] = []
            if (move && move !== true) {
              for (const range of base.find(move.from, move.to)) {
                if (range.from < move.from || range.to > move.to) continue
                const offset = move.destination - move.from
                relocated.push(highlight({
                  ...range.spec, ids: range.spec.ids, kind: range.spec.kind,
                  from: range.from + offset, to: range.to + offset,
                }))
              }
            }
            base = base.map(tr.mapping, tr.doc).add(tr.doc, relocated)
          }
          const selected = active === null ? [] : base.find(undefined, undefined, spec => spec.ids.includes(active))
          const displayed = selected.length ? base.add(tr.doc, selected.map(item =>
            (item.spec.inline ? Decoration.inline : Decoration.node)(item.from, item.to, { class: 'is-document-change-active' }),
          )) : base
          return { base, displayed, active }
        },
      },
      props: { decorations: state => comparisonHighlightsKey.getState(state)?.displayed },
    })]
  },
})
