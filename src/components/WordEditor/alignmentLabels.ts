export const horizontalAlignmentLabels = { left: '左对齐', center: '居中对齐', right: '右对齐', justify: '两端对齐' }
const verticalAlignmentLabels = { top: '靠上', middle: '中部', bottom: '靠下' }

export const horizontalAlignmentLabel = (value: unknown) =>
  typeof value === 'string' && Object.hasOwn(horizontalAlignmentLabels, value)
    ? horizontalAlignmentLabels[value as keyof typeof horizontalAlignmentLabels] : ''

export const cellAlignmentLabel = (vertical: unknown, horizontal: unknown) => {
  const prefix = typeof vertical === 'string' && Object.hasOwn(verticalAlignmentLabels, vertical)
    ? verticalAlignmentLabels[vertical as keyof typeof verticalAlignmentLabels] : ''
  return prefix + horizontalAlignmentLabel(horizontal) || '未设置'
}
