<script setup lang="ts">
import { ElButton, ElInput, ElMessage, ElMessageBox } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/input/style/css'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'
import { computed, nextTick, onBeforeUnmount, ref, shallowReactive, useId, watch } from 'vue'
import { ribbonAbilities, type RibbonAbilityId } from '../WordControls/ribbonAbilities'
import {
  newRibbonId, readLocalRibbonMenus, writeLocalRibbonMenus,
  type CustomRibbonArea, type CustomRibbonGroup, type CustomRibbonMenu,
} from './customRibbonMenus'
import WordRibbonArea from './WordRibbonArea.vue'
import WordRibbonAreaLayoutDialog from './WordRibbonAreaLayoutDialog.vue'
import { defaultRibbonAreaLayout, type RibbonAreaLayout } from './ribbonAreaLayout'

defineOptions({ name: 'WordRibbon' })

const panelPinned = defineModel<boolean>('panelPinned', { default: true })
const customMenus = ref(readLocalRibbonMenus())
const menuDrafts = shallowReactive(new Map<string, CustomRibbonGroup[]>())
const capabilityTab = { id: '能力', name: '能力' }
const tabs = computed(() => [capabilityTab, ...customMenus.value])
const activeTab = ref<string | null>(capabilityTab.id)
const activeMenu = computed(() => customMenus.value.find(menu => menu.id === activeTab.value))
const activeDraft = computed(() => activeMenu.value && menuDrafts.get(activeMenu.value.id))
const activeGroups = computed(() => activeDraft.value ?? activeMenu.value?.groups ?? [])
const editingMenu = computed(() => activeDraft.value !== undefined)
const menuModeLabel = computed(() => editingMenu.value ? '保存工具栏' : '编辑工具栏')

const renameInputId = useId()
const renameTarget = ref<{ menuId: string; groupId?: string }>()
const renameDraft = ref('')
const renamingId = computed(() => renameTarget.value?.groupId ?? renameTarget.value?.menuId)
let singleClickTimer: ReturnType<typeof setTimeout> | null = null

const clearSingleClickTimer = () => {
  if (singleClickTimer === null) return
  window.clearTimeout(singleClickTimer)
  singleClickTimer = null
}

const pinPanel = (tab: string) => {
  clearSingleClickTimer()
  activeTab.value = tab
  panelPinned.value = true
}

const handleTabClick = (tab: string, event: MouseEvent, nameToEdit?: string) => {
  if (event.detail >= 2) {
    pinPanel(tab)
    return
  }

  clearSingleClickTimer()
  singleClickTimer = window.setTimeout(() => {
    singleClickTimer = null
    if (nameToEdit !== undefined) {
      void renameTab(tab, nameToEdit)
      return
    }
    if (activeTab.value === tab) {
      activeTab.value = null
      panelPinned.value = false
    } else {
      activeTab.value = tab
    }
  }, 220)
}

const persistMenus = (menus: CustomRibbonMenu[]) => {
  try {
    writeLocalRibbonMenus(menus)
  } catch {
    ElMessage.error({ message: '工具栏设置保存失败，无法写入浏览器本地存储。', grouping: true })
    return false
  }
  customMenus.value = menus
  return true
}

const updateSavedMenu = (id: string, update: (menu: CustomRibbonMenu) => CustomRibbonMenu) =>
  persistMenus(customMenus.value.map(menu => menu.id === id ? update(menu) : menu))

const updateDraft = (id: string, update: (groups: CustomRibbonGroup[]) => CustomRibbonGroup[]) => {
  const groups = menuDrafts.get(id)
  if (groups) menuDrafts.set(id, update(groups))
}

const updateGroup = (
  menuId: string, groupId: string, update: (group: CustomRibbonGroup) => CustomRibbonGroup,
) => {
  updateDraft(menuId, groups => groups.map(group => group.id === groupId ? update(group) : group))
}

const nextRibbonName = (prefix: string, items: readonly { name: string }[]) => {
  const names = new Set(items.map(item => item.name))
  let number = items.length + 1
  while (names.has(prefix + number)) number += 1
  return prefix + number
}

const addMenu = async () => {
  clearSingleClickTimer()
  const id = newRibbonId()
  const name = nextRibbonName('自定义', customMenus.value)
  const menu: CustomRibbonMenu = { id, name, groups: [] }
  if (!persistMenus([...customMenus.value, menu])) return
  menuDrafts.set(id, menu.groups)
  activeTab.value = id
  await nextTick()
  document.getElementById('word-tab-' + id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const addGroup = async (menuId: string) => {
  const id = newRibbonId()
  updateDraft(menuId, groups => [...groups, {
    id,
    name: nextRibbonName('分类', groups),
    areas: [{ id: newRibbonId() }],
  }])
  await nextTick()
  document.getElementById('word-ribbon-group-' + id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const addArea = async (menuId: string, groupId: string) => {
  updateGroup(menuId, groupId, group => ({
    ...group,
    areas: [...(group.areas ?? []), { id: newRibbonId() }],
  }))
  await nextTick()
  document.getElementById('word-ribbon-group-' + groupId)
    ?.querySelector('.word-ribbon-area-add')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const confirmDeletion = (title: string, message: string) => {
  clearSingleClickTimer()
  return ElMessageBox.confirm(message, title, {
    type: 'warning',
    confirmButtonText: '删除',
    confirmButtonType: 'danger',
    cancelButtonText: '取消',
    closeOnClickModal: false,
  }).then(() => true, () => false)
}

const deleteMenu = async (id: string) => {
  const menu = customMenus.value.find(item => item.id === id)
  if (!menu || !await confirmDeletion('删除菜单', '确定要删除菜单「' + menu.name + '」及其下的分类吗？')) return
  if (!persistMenus(customMenus.value.filter(item => item.id !== menu.id))) return
  menuDrafts.delete(menu.id)
  if (activeTab.value === menu.id) activeTab.value = capabilityTab.id
}

const deleteGroup = async (menuId: string, group: CustomRibbonGroup) => {
  if (!await confirmDeletion('删除分类', '确定要删除分类「' + group.name + '」吗？')) return
  updateDraft(menuId, groups => groups.filter(item => item.id !== group.id))
}

const layoutDialog = ref<InstanceType<typeof WordRibbonAreaLayoutDialog> | null>(null)
let layoutTarget: { menuId: string; groupId: string; areaId: string } | undefined

const editAreaLayout = (menuId: string, groupId: string, area: CustomRibbonArea) => {
  layoutTarget = { menuId, groupId, areaId: area.id }
  layoutDialog.value?.show(area.layout ?? defaultRibbonAreaLayout, area.abilityIds ?? [])
}

const applyAreaLayout = (layout: RibbonAreaLayout, abilityIds: RibbonAbilityId[]) => {
  if (!layoutTarget) return
  const { menuId, groupId, areaId } = layoutTarget
  updateGroup(menuId, groupId, group => ({
    ...group,
    areas: group.areas?.map(area => area.id === areaId ? { ...area, layout, abilityIds } : area),
  }))
}

const deleteArea = async (menuId: string, group: CustomRibbonGroup, areaId: string, index: number) => {
  const message = '确定要删除「' + group.name + '」里的第 ' + (index + 1) + ' 个区吗？'
  if (!await confirmDeletion('删除区', message)) return
  updateGroup(menuId, group.id, current => ({
    ...current,
    areas: current.areas?.filter(area => area.id !== areaId),
  }))
}

const renameInput = () => document.getElementById(renameInputId) as HTMLInputElement | null

const finishRename = () => {
  const target = renameTarget.value
  if (!target) return
  renameTarget.value = undefined
  const name = renameDraft.value.trim()
  if (!name) return

  if (target.groupId) {
    updateGroup(target.menuId, target.groupId, group => ({ ...group, name }))
    return
  }
  const menu = customMenus.value.find(item => item.id === target.menuId)
  if (menu && name !== menu.name) updateSavedMenu(menu.id, current => ({ ...current, name }))
}

const toggleMenuEditing = (menu: CustomRibbonMenu) => {
  clearSingleClickTimer()
  finishRename()
  const groups = menuDrafts.get(menu.id)
  if (!groups) {
    menuDrafts.set(menu.id, menu.groups)
    return
  }
  const nonEmptyGroups = groups.flatMap(group => {
    const areas = group.areas?.filter(area => area.abilityIds?.length)
    return areas?.length ? [{ ...group, areas }] : []
  })
  if (!updateSavedMenu(menu.id, current => ({ ...current, groups: nonEmptyGroups }))) return
  menuDrafts.delete(menu.id)
  ElMessage.success({ message: '工具栏设置已保存', grouping: true })
}

const startRename = async (menuId: string, name: string, groupId?: string) => {
  finishRename()
  renameDraft.value = name
  renameTarget.value = { menuId, groupId }
  await nextTick()
  if (renamingId.value !== (groupId ?? menuId)) return
  const input = renameInput()
  input?.focus({ preventScroll: true })
  input?.select()
  input?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const canRenameTab = (id: string) => activeTab.value === id && menuDrafts.has(id)

const renameTab = (id: string, name: string) => {
  if (!canRenameTab(id)) return
  clearSingleClickTimer()
  return startRename(id, name)
}

const finishRenameOnKey = async (event: Event) => {
  if (!(event instanceof KeyboardEvent) || !renameTarget.value || event.isComposing || event.keyCode === 229) return
  event.preventDefault()
  const { menuId, groupId } = renameTarget.value
  if (event.key === 'Escape') renameTarget.value = undefined
  else finishRename()
  await nextTick()
  if (groupId) {
    document.getElementById('word-ribbon-group-' + groupId)
      ?.querySelector<HTMLButtonElement>('.word-ribbon-custom-group-name')?.focus()
  } else document.getElementById('word-tab-' + menuId)?.focus()
}

watch(renameTarget, (target, _previous, onCleanup) => {
  if (!target) return
  // Some editor controls prevent pointer focus changes, including the Save button.
  const blurOutside = (event: PointerEvent) => {
    const input = renameInput()
    if (input && event.target instanceof Node && !input.closest('.word-ribbon-name-editor')?.contains(event.target)) {
      input.blur()
    }
  }
  document.addEventListener('pointerdown', blurOutside, true)
  onCleanup(() => document.removeEventListener('pointerdown', blurOutside, true))
})

onBeforeUnmount(clearSingleClickTimer)
</script>

<template>
  <div class="word-ribbon">
    <div class="word-ribbon-tabs">
      <nav class="word-ribbon-tab-list" role="tablist" aria-label="编辑器功能区">
        <div v-for="tab in tabs" :key="tab.id" class="word-ribbon-tab-entry">
          <ElButton
            :id="'word-tab-' + tab.id"
            text
            class="word-ribbon-tab"
            :class="{ 'is-active': activeTab === tab.id, 'is-renaming': renamingId === tab.id }"
            :tabindex="renamingId === tab.id ? -1 : undefined"
            role="tab"
            :aria-label="tab.name"
            :aria-selected="activeTab === tab.id"
            :aria-controls="activeTab === tab.id ? 'word-panel-' + tab.id : undefined"
            @click="handleTabClick(tab.id, $event)"
            @dblclick.prevent="pinPanel(tab.id)"
            @keydown.f2="'groups' in tab && renameTab(tab.id, tab.name)"
          >
            <span
              v-if="canRenameTab(tab.id)"
              class="word-ribbon-tab-name"
              @click.stop="handleTabClick(tab.id, $event, tab.name)"
            >{{ tab.name }}</span>
            <template v-else>{{ tab.name }}</template>
          </ElButton>
          <ElInput
            v-if="renamingId === tab.id"
            :id="renameInputId"
            v-model="renameDraft"
            size="small"
            class="word-ribbon-name-editor"
            aria-label="菜单名称"
            @blur="finishRename"
            @keydown.enter="finishRenameOnKey"
            @keydown.esc.stop="finishRenameOnKey"
          />
        </div>
      </nav>
      <ElButton text class="word-ribbon-add-button" aria-label="新增菜单" title="新增菜单" @click="addMenu">
        <span class="word-ribbon-plus-icon" aria-hidden="true" />
      </ElButton>
    </div>

    <div
      v-if="activeTab"
      class="word-ribbon-panel"
      :class="panelPinned ? 'is-pinned' : 'is-floating'"
    >
      <div
        :id="'word-panel-' + activeTab"
        class="word-ribbon-panel-content"
        :class="{ 'is-custom-menu': activeMenu }"
        role="tabpanel"
        :aria-labelledby="'word-tab-' + activeTab"
      >
        <template v-if="activeTab === capabilityTab.id">
          <div v-for="ability in ribbonAbilities" :key="ability.id" class="word-component-control">
            <component :is="ability.component" />
          </div>
        </template>
        <template v-else-if="activeMenu">
          <div v-if="activeGroups.length" class="word-ribbon-custom-groups">
            <section
              v-for="group in activeGroups"
              :key="group.id"
              :id="'word-ribbon-group-' + group.id"
              class="word-ribbon-custom-group"
              :aria-label="group.name"
            >
              <div class="word-ribbon-custom-areas">
                <WordRibbonArea
                  v-for="(area, index) in group.areas"
                  :key="area.id"
                  :number="index + 1"
                  :editing="editingMenu"
                  :layout="area.layout"
                  :ability-ids="area.abilityIds"
                  @edit-layout="editAreaLayout(activeMenu.id, group.id, area)"
                  @remove="deleteArea(activeMenu.id, group, area.id, index)"
                />
                <ElButton
                  v-if="editingMenu"
                  text
                  class="word-ribbon-add-button word-ribbon-area-add"
                  aria-label="新增区"
                  title="新增区"
                  @click="addArea(activeMenu.id, group.id)"
                >
                  <span class="word-ribbon-plus-icon" aria-hidden="true" />
                </ElButton>
              </div>
              <div class="word-ribbon-custom-group-footer">
                <ElInput
                  v-if="editingMenu && renamingId === group.id"
                  :id="renameInputId"
                  v-model="renameDraft"
                  size="small"
                  class="word-ribbon-name-editor"
                  aria-label="分类名称"
                  @blur="finishRename"
                  @keydown.enter="finishRenameOnKey"
                  @keydown.esc.stop="finishRenameOnKey"
                />
                <ElButton
                  v-if="editingMenu"
                  text
                  class="word-ribbon-custom-group-name"
                  :class="{ 'is-renaming': renamingId === group.id }"
                  @click="startRename(activeMenu.id, group.name, group.id)"
                >{{ group.name }}</ElButton>
                <span v-else class="word-ribbon-custom-group-name">{{ group.name }}</span>
              </div>
              <ElButton
                v-if="editingMenu"
                text bg
                class="word-ribbon-round-action word-ribbon-delete-button"
                :aria-label="'删除分类 ' + group.name"
                title="删除分类"
                @click="deleteGroup(activeMenu.id, group)"
              >
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6m0-6-6 6" /></svg>
              </ElButton>
            </section>
          </div>
          <ElButton
            v-if="editingMenu"
            text
            class="word-ribbon-add-button word-ribbon-group-add"
            aria-label="新增分类"
            title="新增分类"
            @click="addGroup(activeMenu.id)"
          >
            <span class="word-ribbon-plus-icon" aria-hidden="true" />
          </ElButton>
          <ElButton
            text bg
            class="word-ribbon-round-action word-ribbon-delete-button word-ribbon-menu-delete-button"
            :aria-label="'删除菜单 ' + activeMenu.name"
            title="删除菜单"
            @click="deleteMenu(activeMenu.id)"
          >
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6m0-6-6 6" /></svg>
          </ElButton>
          <ElButton
            text bg
            class="word-ribbon-round-action word-ribbon-menu-mode-button"
            :class="{ 'is-save-action': editingMenu }"
            :aria-label="menuModeLabel"
            :title="menuModeLabel"
            @click="toggleMenuEditing(activeMenu)"
          >
            <svg viewBox="0 0 16 16" aria-hidden="true">
              <path v-if="editingMenu" d="M3 2.5h8.5L13.5 4.5v9H3zM5.5 2.5v4h5v-4m-5 11v-4h5v4" />
              <path v-else d="m3 11.25 7.6-7.6 2 2L5 13.25l-2 .5v-2.5ZM9.4 4.85l2 2" />
            </svg>
          </ElButton>
        </template>
      </div>
    </div>
    <WordRibbonAreaLayoutDialog ref="layoutDialog" @apply="applyAreaLayout" />
  </div>
</template>

<style src="./WordRibbon.css"></style>
