import { defineComponent, type VNode } from 'vue'
import { buttonControlProps, type ButtonControlProps } from './buttonHeight'
import { useWordControls, type WordControlsContext } from './wordControlsContext'

export const defineWordControl = (
  name: string,
  render: (context: WordControlsContext, appearance: ButtonControlProps) => VNode,
) =>
  defineComponent({
    name,
    props: buttonControlProps,
    setup(props) {
      const context = useWordControls()
      return () => render(context, props)
    },
  })

export const preserveEditorSelection = (event: MouseEvent) => event.preventDefault()
