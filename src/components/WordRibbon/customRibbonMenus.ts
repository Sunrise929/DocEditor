export type CustomRibbonArea = {
  id: string
}

export type CustomRibbonGroup = {
  id: string
  name: string
  areas?: CustomRibbonArea[]
}

export type CustomRibbonMenu = {
  id: string
  name: string
  groups: CustomRibbonGroup[]
}

const storageKey = 'doceditor.custom-ribbon'

export const newRibbonId = () => {
  const id = globalThis.crypto.randomUUID?.()
    ?? Array.from(globalThis.crypto.getRandomValues(new Uint32Array(4)), part => part.toString(36)).join('-')
  return 'custom-' + id
}

const hasRibbonId = (value: unknown): value is CustomRibbonArea =>
  typeof value === 'object' && value !== null
  && 'id' in value && typeof value.id === 'string' && value.id.startsWith('custom-')

const isNamedItem = (value: unknown): value is { id: string; name: string } =>
  hasRibbonId(value) && 'name' in value && typeof value.name === 'string' && value.name.trim().length > 0

const hasUniqueIds = (items: CustomRibbonArea[]) =>
  new Set(items.map(item => item.id)).size === items.length

const isCustomGroup = (value: unknown): value is CustomRibbonGroup =>
  isNamedItem(value) && (!('areas' in value) || (
    Array.isArray(value.areas) && value.areas.every(hasRibbonId) && hasUniqueIds(value.areas)
  ))

const isCustomMenu = (value: unknown): value is CustomRibbonMenu =>
  isNamedItem(value) && 'groups' in value && Array.isArray(value.groups)
  && value.groups.every(isCustomGroup) && hasUniqueIds(value.groups)

export const readLocalRibbonMenus = (): CustomRibbonMenu[] => {
  try {
    const saved = window.localStorage.getItem(storageKey)
    if (saved === null) return []
    const menus: unknown = JSON.parse(saved)
    return Array.isArray(menus) && menus.every(isCustomMenu) && hasUniqueIds(menus) ? menus : []
  } catch {
    return []
  }
}

export const writeLocalRibbonMenus = (menus: readonly CustomRibbonMenu[]) => {
  window.localStorage.setItem(storageKey, JSON.stringify(menus))
}
