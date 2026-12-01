import { strFromU8, strToU8 } from 'fflate'

export const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const strictWordNamespace = 'http://purl.oclc.org/ooxml/wordprocessingml/main'
export const packageRelations = 'http://schemas.openxmlformats.org/package/2006/relationships'
export const officeRelations = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
export const docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

type XmlAttrs = Record<string, string | number>
export type DocxWarnings = Set<string>

const escapeXml = (value: string | number) => String(value)
  .replace(/[^	\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
  .replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character]!)

export const word = (name: string, attrs: XmlAttrs = {}, content = '') => {
  const attributes = Object.entries(attrs).map(([key, value]) => ` w:${key}="${escapeXml(value)}"`).join('')
  return content ? `<w:${name}${attributes}>${content}</w:${name}>` : `<w:${name}${attributes}/>`
}

export const textRun = (text: string, properties = '') => word('r', {}, properties + text
  .split(/(\t|\r\n|\r|\n)/)
  .map(part => {
    if (!part) return ''
    if (part === '\t') return word('tab')
    if (part.includes('\r') || part.includes('\n')) return word('br')
    return `<w:t xml:space="preserve">${escapeXml(part)}</w:t>`
  }).join(''))

export const xmlPart = (content: string) => strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>${content}`)

export const parseXml = (part: Uint8Array | undefined) => {
  if (!part) return undefined
  const text = strFromU8(part)
  if (/<!DOCTYPE/i.test(text)) throw new Error('Word 文件含有无法读取的 XML。')
  const root = new DOMParser().parseFromString(text, 'application/xml').documentElement
  if (root.localName === 'parsererror' || root.getElementsByTagName('parsererror').length) {
    throw new Error('Word 文件含有损坏的 XML。')
  }
  return root
}

export const isWordElement = (element: Element, name?: string) =>
  (element.namespaceURI === wordNamespace || element.namespaceURI === strictWordNamespace)
  && (name === undefined || element.localName === name)

export const children = (element: Element | undefined, name?: string) =>
  element ? Array.from(element.children).filter(child => isWordElement(child, name)) : []

export const child = (element: Element | undefined, name: string) =>
  children(element, name)[0]

export const attr = (element: Element | undefined, name = 'val') =>
  element?.getAttributeNS(element.namespaceURI, name) ?? undefined

export const numberAttr = (element: Element | undefined, name = 'val') => {
  const value = attr(element, name)
  return value !== undefined && /^-?\d+$/.test(value) && Number.isSafeInteger(Number(value))
    ? Number(value) : undefined
}

export const on = (element: Element | undefined) =>
  Boolean(element && !['0', 'false', 'off'].includes(attr(element) ?? ''))

export const mmToTwips = (mm: number) => Math.round(mm * 1440 / 25.4)
export const twipsToMm = (twips: number) => twips * 25.4 / 1440
export const cmToTwips = (cm: number) => mmToTwips(cm * 10)
export const twipsToCm = (twips: number) => twipsToMm(twips) / 10
