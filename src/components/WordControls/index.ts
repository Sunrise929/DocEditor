import BlockStyleControl from './BlockStyleControl.vue'
import FontSizeControl from './FontSizeControl.vue'
import RulerToggleButton from './RulerToggleButton.vue'
import PageMarginsButton from './PageMarginsButton.vue'
import PageOrientationButton from './PageOrientationButton.vue'
import SectionMenuButton from './SectionMenuButton.vue'
import InsertTableButton from './InsertTableButton.vue'
import MergeTableButton from './MergeTableButton.vue'
import SplitTableButton from './SplitTableButton.vue'
import TableBordersButton from './TableBordersButton.vue'
import TableColumnSettingsButton from './TableColumnSettingsButton.vue'
import { inlineFormatButtons } from './inlineFormatButtons'
import { paragraphAlignmentButtons } from './paragraphAlignmentButtons'
import { cellAlignmentButtons, ToggleCellAlignmentButton } from './cellAlignmentButtons'
import { cellLineButtons, ToggleGridlinesButton } from './cellLineButtons'
import { NumberedTableButton, CopyTableButton, CutTableButton, PasteTableButton } from './tableButtons'

export {
  BlockStyleControl, FontSizeControl, RulerToggleButton, PageMarginsButton, PageOrientationButton,
  SectionMenuButton, InsertTableButton, MergeTableButton, SplitTableButton, TableBordersButton,
  TableColumnSettingsButton,
}
export * from './inlineFormatButtons'
export * from './paragraphAlignmentButtons'
export * from './cellAlignmentButtons'
export * from './cellLineButtons'
export * from './tableButtons'
export { provideWordControls } from './wordControlsContext'
export type { ControlLabelPlacement } from './controlLabelPlacement'

export const wordControls = [
  BlockStyleControl, FontSizeControl, ...inlineFormatButtons, ...paragraphAlignmentButtons,
  InsertTableButton, NumberedTableButton, TableColumnSettingsButton, TableBordersButton,
  SplitTableButton, MergeTableButton, CopyTableButton, CutTableButton, PasteTableButton,
  ...cellAlignmentButtons, ToggleCellAlignmentButton,
  ...cellLineButtons, ToggleGridlinesButton, RulerToggleButton,
  PageMarginsButton, PageOrientationButton, SectionMenuButton,
]
