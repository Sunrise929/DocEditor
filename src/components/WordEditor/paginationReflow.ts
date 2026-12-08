import { PluginKey, type Transaction } from '@tiptap/pm/state'

export type PageContentMove = { from: number; to: number; destination: number }
export const paginationReflowKey = new PluginKey<PageContentMove | true>('paginationReflow')
export const paginationHistoryKey = new PluginKey<Transaction | null>('paginationHistory')
