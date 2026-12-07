export type PageOrientation = 'portrait' | 'landscape'

export type PageMargins = {
  marginTopCm: number
  marginRightCm: number
  marginBottomCm: number
  marginLeftCm: number
}

export const DEFAULT_PAGE_MARGINS: PageMargins = {
  marginTopCm: 2.5,
  marginRightCm: 2,
  marginBottomCm: 2.5,
  marginLeftCm: 2,
}

export const MIN_CONTENT_WIDTH_CM = 2
export const MIN_CONTENT_HEIGHT_CM = 0.5

export const readPageOrientation = (value: unknown): PageOrientation =>
  value === 'landscape' ? 'landscape' : 'portrait'

export const pageDimensions = (orientation: PageOrientation) =>
  orientation === 'landscape' ? { width: 297, height: 210 } : { width: 210, height: 297 }

export const marginValue = (value: unknown, fallback: number) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const readPageMargin = (key: keyof PageMargins, value: unknown): number => {
  const fallback = DEFAULT_PAGE_MARGINS[key]
  const margin = marginValue(value ?? fallback, fallback)
  return margin >= 0 ? margin : fallback
}

export const readPageMargins = (attrs: Record<string, unknown>): PageMargins => ({
  marginTopCm: readPageMargin('marginTopCm', attrs.marginTopCm),
  marginRightCm: readPageMargin('marginRightCm', attrs.marginRightCm),
  marginBottomCm: readPageMargin('marginBottomCm', attrs.marginBottomCm),
  marginLeftCm: readPageMargin('marginLeftCm', attrs.marginLeftCm),
})

export const pageContentWidthCm = (attrs: Record<string, unknown>) => {
  const { width } = pageDimensions(readPageOrientation(attrs.orientation))
  const { marginLeftCm, marginRightCm } = readPageMargins(attrs)
  return width / 10 - marginLeftCm - marginRightCm
}

export const samePageMargins = (first: PageMargins, second: PageMargins) =>
  first.marginTopCm === second.marginTopCm && first.marginRightCm === second.marginRightCm
  && first.marginBottomCm === second.marginBottomCm && first.marginLeftCm === second.marginLeftCm

export const validPageMargins = (margins: PageMargins, orientation: PageOrientation) => {
  const { width, height } = pageDimensions(orientation)
  const { marginTopCm, marginRightCm, marginBottomCm, marginLeftCm } = margins
  const tolerance = 1e-9
  return [marginTopCm, marginRightCm, marginBottomCm, marginLeftCm].every(value => Number.isFinite(value) && value >= 0)
    && marginLeftCm + marginRightCm <= width / 10 - MIN_CONTENT_WIDTH_CM + tolerance
    && marginTopCm + marginBottomCm <= height / 10 - MIN_CONTENT_HEIGHT_CM + tolerance
}

export const fitPageMargins = (margins: PageMargins, orientation: PageOrientation): PageMargins => {
  const { width, height } = pageDimensions(orientation)
  const horizontalScale = Math.min(1, (width / 10 - MIN_CONTENT_WIDTH_CM) / (margins.marginLeftCm + margins.marginRightCm))
  const verticalScale = Math.min(1, (height / 10 - MIN_CONTENT_HEIGHT_CM) / (margins.marginTopCm + margins.marginBottomCm))

  return {
    marginTopCm: margins.marginTopCm * verticalScale,
    marginRightCm: margins.marginRightCm * horizontalScale,
    marginBottomCm: margins.marginBottomCm * verticalScale,
    marginLeftCm: margins.marginLeftCm * horizontalScale,
  }
}
