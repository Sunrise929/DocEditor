import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { EditorView, NodeView } from '@tiptap/pm/view'

export const createNumberMarkerView = (
  initialNode: ProseMirrorNode,
  view: EditorView,
  commit: (text: string, focusBody: boolean) => boolean,
  focusBody: () => void,
): NodeView => {
  const doc = view.dom.ownerDocument
  const dom = doc.createElement('span')
  const field = doc.createElement('span')
  dom.contentEditable = 'false'
  dom.setAttribute('data-number-marker', '')
  field.contentEditable = 'plaintext-only'
  field.spellcheck = false
  field.tabIndex = -1
  field.setAttribute('data-number-text', '')
  field.setAttribute('role', 'textbox')
  field.setAttribute('aria-label', '序号')
  dom.append(field)

  let node = initialNode
  let editing = false

  const render = () => {
    dom.setAttribute('data-heading-number', JSON.stringify(node.attrs))
    dom.setAttribute('data-number-label', node.textContent)
    if (field.textContent !== node.textContent) field.textContent = node.textContent
  }

  const finish = (moveToBody: boolean, cancel = false) => {
    if (!editing) return
    const draft = field.textContent?.trim() ?? ''
    const changed = draft !== node.textContent

    editing = false
    if (!cancel && changed && !commit(draft, moveToBody) && moveToBody) {
      editing = true
      field.setAttribute('aria-invalid', 'true')
      return
    }

    dom.removeAttribute('data-number-editing')
    field.removeAttribute('aria-invalid')
    render()
    if (moveToBody && (cancel || !changed)) focusBody()
  }

  field.addEventListener('focus', () => {
    editing = true
    dom.setAttribute('data-number-editing', '')
  })
  field.addEventListener('blur', () => finish(false))
  field.addEventListener('input', () => field.removeAttribute('aria-invalid'))
  field.addEventListener('keydown', event => {
    if (event.isComposing || (event.key !== ' ' && event.key !== 'Enter' && event.key !== 'Escape')) return
    event.preventDefault()
    finish(true, event.key === 'Escape')
  })
  field.addEventListener('beforeinput', event => {
    if (!(event instanceof InputEvent) || event.isComposing ||
        (event.inputType !== 'insertParagraph' && event.inputType !== 'insertLineBreak')) return
    event.preventDefault()
    finish(true)
  })

  render()
  return {
    dom,
    update(next) {
      if (next.type !== node.type) return false
      node = next
      if (!editing) render()
      return true
    },
    stopEvent: event => event.target instanceof Node && field.contains(event.target),
    ignoreMutation: () => true,
    destroy() { editing = false },
  }
}

export const finishNumberEditing = (view: EditorView) => {
  const active = view.dom.ownerDocument.activeElement
  if (active instanceof HTMLElement && active.matches('[data-number-text]') && view.dom.contains(active)) {
    active.blur()
  }
}
