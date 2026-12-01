import type { ExtractPropTypes } from 'vue'
import { labelPlacementProp } from './controlLabelPlacement'

const defaultButtonHeight = 70
const isButtonHeight = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0

export const buttonControlProps = {
  labelPlacement: labelPlacementProp,
  buttonHeight: { type: Number, default: defaultButtonHeight, validator: isButtonHeight },
} as const

export type ButtonControlProps = ExtractPropTypes<typeof buttonControlProps>

export const buttonHeightStyle = (height: number) => {
  const resolvedHeight = isButtonHeight(height) ? height : defaultButtonHeight
  return {
    height: `${resolvedHeight}px`,
    '--word-control-height': resolvedHeight,
    '--word-control-height-scale': resolvedHeight / defaultButtonHeight,
  }
}
