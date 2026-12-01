import type { PropType } from 'vue'

export type ControlLabelPlacement = 'tooltip' | 'bottom' | 'right'

export const labelPlacementProp = {
  type: String as PropType<ControlLabelPlacement>,
  default: 'bottom',
  validator: (value: unknown) => value === 'tooltip' || value === 'bottom' || value === 'right',
} as const
