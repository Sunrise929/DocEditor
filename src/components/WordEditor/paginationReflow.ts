import { PluginKey } from '@tiptap/pm/state'

export type PageContentMove = { from: number; to: number; destination: number }
export const paginationReflowKey = new PluginKey<PageContentMove | true>('paginationReflow')
