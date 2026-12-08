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
import TablePropertiesButton from './TablePropertiesButton.vue'
import DocumentComparisonButton from './DocumentComparisonButton.vue'
import HeadingNumberHighlightButton from './HeadingNumberHighlightButton.vue'
import ParagraphMarksToggleButton from './ParagraphMarksToggleButton.vue'
import PaginationGroupsToggleButton from './PaginationGroupsToggleButton.vue'
import PageStartElementButton from './PageStartElementButton.vue'
import ParagraphPropertiesButton from './ParagraphPropertiesButton.vue'

export {
  BlockStyleControl, FontSizeControl, RulerToggleButton, PageMarginsButton, PageOrientationButton,
  SectionMenuButton, InsertTableButton, MergeTableButton, SplitTableButton, TableBordersButton,
  TableColumnSettingsButton, DocumentComparisonButton, HeadingNumberHighlightButton, ParagraphMarksToggleButton,
  PaginationGroupsToggleButton, PageStartElementButton, ParagraphPropertiesButton, TablePropertiesButton,
}
export * from './inlineFormatButtons'
export * from './paragraphAlignmentButtons'
export * from './cellAlignmentButtons'
export * from './cellLineButtons'
export * from './tableButtons'
export { provideWordControls } from './wordControlsContext'
export type { ControlLabelPlacement } from './controlLabelPlacement'
