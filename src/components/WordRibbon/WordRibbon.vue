<script setup lang="ts">
import { ElButton, ElInput, ElMessage, ElMessageBox } from 'element-plus'
import 'element-plus/es/components/button/style/css'
import 'element-plus/es/components/input/style/css'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import { PageMarginsButton, ParagraphAlignLeftButton, RulerToggleButton, wordControls } from '../WordControls'
import { newRibbonId, type CustomRibbonGroup, type CustomRibbonMenu } from './customRibbonMenus'
import WordRibbonArea from './WordRibbonArea.vue'

defineOptions({ name: 'WordRibbon' })

const panelPinned = defineModel<boolean>('panelPinned', { default: true })
const customMenus = defineModel<CustomRibbonMenu[]>('customMenus', { required: true })
const systemTabs = [
  { id: '能力', name: '能力' },
  { id: '临时', name: '临时' },
]
const tabs = computed(() => [...systemTabs, ...customMenus.value])
const activeTab = ref<string | null>('能力')
const activeMenu = computed(() => customMenus.value.find(menu => menu.id === activeTab.value))

const previewControls = [
  { control: PageMarginsButton, placement: 'bottom' },
  { control: RulerToggleButton, placement: 'right' },
  { control: ParagraphAlignLeftButton, placement: 'tooltip' },
] as const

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
    activeTab.value = activeTab.value === tab ? null : tab
    panelPinned.value = false
  }, 220)
}

const updateMenu = (id: string, update: (menu: CustomRibbonMenu) => CustomRibbonMenu) => {
  customMenus.value = customMenus.value.map(menu => menu.id === id ? update(menu) : menu)
}

const updateGroup = (
  menuId: string, groupId: string, update: (group: CustomRibbonGroup) => CustomRibbonGroup,
) => {
  updateMenu(menuId, menu => ({
    ...menu,
    groups: menu.groups.map(group => group.id === groupId ? update(group) : group),
  }))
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
  customMenus.value = [...customMenus.value, { id, name, groups: [] }]
  activeTab.value = id
  await nextTick()
  document.getElementById('word-tab-' + id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const addGroup = async (menu: CustomRibbonMenu) => {
  const id = newRibbonId()
  updateMenu(menu.id, current => ({
    ...current,
    groups: [...current.groups, {
      id,
      name: nextRibbonName('分类', current.groups),
      areas: [{ id: newRibbonId() }],
    }],
  }))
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
  customMenus.value = customMenus.value.filter(item => item.id !== menu.id)
  if (activeTab.value === menu.id) activeTab.value = '能力'
}

const deleteGroup = async (menu: CustomRibbonMenu, group: CustomRibbonGroup) => {
  if (!await confirmDeletion('删除分类', '确定要删除分类「' + group.name + '」吗？')) return
  updateMenu(menu.id, current => ({
    ...current,
    groups: current.groups.filter(item => item.id !== group.id),
  }))
}

const editArea = () => {
  ElMessage.info({ message: '区的内容编辑尚未开放。', grouping: true })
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

  if (target.groupId) updateGroup(target.menuId, target.groupId, group => ({ ...group, name }))
  else updateMenu(target.menuId, menu => ({ ...menu, name }))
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

const renameTab = (id: string, name: string) => {
  clearSingleClickTimer()
  activeTab.value = id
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
              v-if="'groups' in tab"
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
          <ElButton
            v-if="'groups' in tab && renamingId !== tab.id"
            text bg
            class="word-ribbon-round-action word-ribbon-delete-button"
            :aria-label="'删除菜单 ' + tab.name"
            title="删除菜单"
            @click="deleteMenu(tab.id)"
          >
            <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6m0-6-6 6" /></svg>
          </ElButton>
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
        <template v-if="activeTab === '能力'">
          <div v-for="(control, index) in wordControls" :key="index" class="word-component-control">
            <component :is="control" />
          </div>
        </template>
        <template v-else-if="activeTab === '临时'">
          <div v-for="{ control, placement } in previewControls" :key="placement" class="word-component-control">
            <component :is="control" :button-height="50" :label-placement="placement" />
          </div>
        </template>
        <template v-else-if="activeMenu">
          <div v-if="activeMenu.groups.length" class="word-ribbon-custom-groups">
            <section
              v-for="group in activeMenu.groups"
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
                  @edit="editArea"
                  @remove="deleteArea(activeMenu.id, group, area.id, index)"
                />
                <ElButton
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
                  v-if="renamingId === group.id"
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
                  text
                  class="word-ribbon-custom-group-name"
                  :class="{ 'is-renaming': renamingId === group.id }"
                  @click="startRename(activeMenu.id, group.name, group.id)"
                >{{ group.name }}</ElButton>
              </div>
              <ElButton
                text bg
                class="word-ribbon-round-action word-ribbon-delete-button"
                :aria-label="'删除分类 ' + group.name"
                title="删除分类"
                @click="deleteGroup(activeMenu, group)"
              >
                <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6m0-6-6 6" /></svg>
              </ElButton>
            </section>
          </div>
          <ElButton text class="word-ribbon-add-button word-ribbon-group-add" aria-label="新增分类" title="新增分类" @click="addGroup(activeMenu)">
            <span class="word-ribbon-plus-icon" aria-hidden="true" />
          </ElButton>
        </template>
      </div>
    </div>
  </div>
</template>

<style src="./WordRibbon.css"></style>
