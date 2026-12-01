import type { JSONContent } from '@tiptap/core'
import { formatNumberLabel, type NumberFormat } from '../WordEditor/numberFormats'
import {
  attr, child, children, numberAttr, on, twipsToCm, type DocxWarnings,
} from './wordXml'

const properties = (sources: (Element | undefined)[], name: string) =>
  sources.map(source => child(source, name)).filter((element): element is Element => Boolean(element))

const inherited = (sources: (Element | undefined)[], name: string) => properties(sources, name)[0]

export const readStyles = (styles: Element | undefined) => {
  const entries = new Map(children(styles, 'style').map(style => [attr(style, 'styleId'), style]))
  const defaults = child(styles, 'docDefaults')
  const defaultParagraphStyle = children(styles, 'style').find(style =>
    attr(style, 'type') === 'paragraph' && attr(style, 'default') === '1')
  const defaultTableStyle = children(styles, 'style').find(style =>
    attr(style, 'type') === 'table' && attr(style, 'default') === '1')
  const cache = new Map<string, Element[]>()
  const chain = (id: string | undefined) => {
    if (!id) return []
    const cached = cache.get(id)
    if (cached) return cached
    const visited = new Set<string>()
    const styles: Element[] = []
    let current: string | undefined = id
    while (current && !visited.has(current)) {
      visited.add(current)
      const style = entries.get(current)
      if (!style) break
      styles.push(style)
      current = attr(child(style, 'basedOn'))
    }
    cache.set(id, styles)
    return styles
  }
  return {
    chain,
    defaultParagraphStyle: attr(defaultParagraphStyle, 'styleId'),
    defaultTableStyle: attr(defaultTableStyle, 'styleId'),
    paragraph: child(child(defaults, 'pPrDefault'), 'pPr'),
    run: child(child(defaults, 'rPrDefault'), 'rPr'),
  }
}

type Styles = ReturnType<typeof readStyles>
type NumberingLevel = { definition: Element; start: number }
const numberFormats: Record<string, NumberFormat> = {
  decimal: 'decimal', upperLetter: 'alpha', lowerLetter: 'alpha',
  upperRoman: 'roman', lowerRoman: 'roman',
  chineseCounting: 'chinese', chineseCountingThousand: 'chinese', ideographDigital: 'chinese',
  chineseLegalSimplified: 'chinese', decimalEnclosedCircle: 'circled',
}

const formatValue = (value: number, format: string) => {
  if (format === 'decimalZero') return String(value).padStart(2, '0')
  const style = numberFormats[format]
  if (!style) return String(value)
  if (value < 1) return String(value)
  return formatNumberLabel(value, { format: style, uppercase: format.startsWith('upper'), suffix: '', wrapper: '' }) ?? String(value)
}

const numberingReader = (root: Element | undefined, warnings: DocxWarnings) => {
  const abstractDefinitions = new Map(children(root, 'abstractNum').map(node => [
    attr(node, 'abstractNumId'), new Map(children(node, 'lvl').map(level => [numberAttr(level, 'ilvl'), level])),
  ]))
  const lists = new Map(children(root, 'num').map(node => {
    const abstract = abstractDefinitions.get(attr(child(node, 'abstractNumId')))
    const levels = new Map<number, NumberingLevel>()
    for (const [index, definition] of abstract ?? []) {
      if (index !== undefined) levels.set(index, { definition, start: numberAttr(child(definition, 'start')) ?? 1 })
    }
    for (const override of children(node, 'lvlOverride')) {
      const index = numberAttr(override, 'ilvl')
      if (index === undefined) continue
      const definition = child(override, 'lvl') ?? levels.get(index)?.definition
      if (definition) levels.set(index, { definition,
        start: numberAttr(child(override, 'startOverride')) ?? numberAttr(child(definition, 'start')) ?? 1 })
    }
    return [attr(node, 'numId'), { levels, counters: new Map<number, number>() }] as const
  }))

  return (source: Element | undefined, defaults: (Element | undefined)[], styleId: string | undefined) => {
    const definitions = properties([source, ...defaults], 'numPr')
    const id = attr(inherited(definitions, 'numId'))
    if (!id || id === '0') return
    warnings.add('自动编号（保留为文本）')
    const list = lists.get(id)
    if (!list) return
    const index = numberAttr(inherited(definitions, 'ilvl')) ?? [...list.levels]
      .find(([, level]) => styleId && attr(child(level.definition, 'pStyle')) === styleId)?.[0] ?? 0
    const level = list.levels.get(index)
    if (!level) return
    const { definition, start } = level
    const { counters, levels } = list
    for (const deeper of counters.keys()) {
      if (deeper <= index) continue
      const restart = numberAttr(child(levels.get(deeper)?.definition, 'lvlRestart')) ?? deeper
      if (restart && index < restart) counters.delete(deeper)
    }
    counters.set(index, (counters.get(index) ?? start - 1) + 1)
    const format = attr(child(definition, 'numFmt')) ?? 'decimal'
    const pattern = attr(child(definition, 'lvlText')) ?? (format === 'bullet' ? '•' : `%${index + 1}.`)
    const label = pattern.replace(/%([1-9])/g, (_match, digit: string) => {
      const at = Number(digit) - 1
      const parent = levels.get(at)
      if (!parent) return ''
      const value = counters.get(at) ?? parent.start
      return formatValue(value, on(child(definition, 'isLgl')) ? 'decimal' : attr(child(parent.definition, 'numFmt')) ?? 'decimal')
    })
    return {
      text: format === 'none' || !label ? '' : label + (attr(child(definition, 'suff')) === 'nothing' ? '' : ' '),
      paragraph: child(definition, 'pPr'),
    }
  }
}

const skippedInline: Record<string, string> = {
  drawing: '图片或浮动对象', pict: '图片或浮动对象', object: '嵌入对象',
  commentRangeStart: '批注及回复', commentRangeEnd: '批注及回复', commentReference: '批注及回复',
  del: '修订标记', ins: '修订标记', moveFrom: '修订标记', moveTo: '修订标记',
  footnoteReference: '脚注或尾注', endnoteReference: '脚注或尾注', fldChar: '域',
  instrText: '域', fldSimple: '域', hyperlink: '超链接地址', sdt: '内容控件',
  sym: '特殊符号',
}

const normalizedAlignment = (value: string | undefined) => {
  if (value === 'both' || value === 'distribute') return 'justify'
  if (value === 'end' || value === 'right') return 'right'
  if (value === 'center') return 'center'
  return 'left'
}

export const createParagraphReader = (styles: Styles, numbering: Element | undefined, warnings: DocxWarnings) => {
  const readNumber = numberingReader(numbering, warnings)
  return (paragraph: Element) => {
    const direct = child(paragraph, 'pPr')
    const styleId = attr(child(direct, 'pStyle')) ?? styles.defaultParagraphStyle
    const chain = styles.chain(styleId)
    const fromStyle = properties(chain, 'pPr')
    const number = readNumber(direct, fromStyle, styleId)
    const paragraphSources = [direct, number?.paragraph, ...fromStyle, styles.paragraph]
    const fromStyleRun = properties(chain, 'rPr')
    const pointSize = (sources: (Element | undefined)[]) => {
      const size = numberAttr(inherited(sources, 'sz')) ?? numberAttr(inherited(sources, 'szCs'))
      return size !== undefined && size > 0 ? size / 2 : null
    }
    const defaultSize = pointSize([styles.run])
    const blockSize = pointSize([child(direct, 'rPr'), ...fromStyleRun])
      ?? (defaultSize === 12 ? null : defaultSize)
    const indents = properties(paragraphSources, 'ind')
    for (const indent of indents) {
      if (attr(indent, 'leftChars') || attr(indent, 'rightChars') || attr(indent, 'firstLineChars') || attr(indent, 'hangingChars')) {
        warnings.add('按字符计量的缩进')
        break
      }
    }
    const left = indents.map(indent => numberAttr(indent, 'start') ?? numberAttr(indent, 'left')).find(value => value !== undefined)
    const right = indents.map(indent => numberAttr(indent, 'end') ?? numberAttr(indent, 'right')).find(value => value !== undefined)
    const first = indents.map(indent => {
      const hanging = numberAttr(indent, 'hanging')
      return hanging === undefined ? numberAttr(indent, 'firstLine') : -hanging
    }).find(value => value !== undefined)
    const outline = numberAttr(inherited(paragraphSources, 'outlineLvl'))
    const headingStyle = /^heading\s*([1-9])$/i.exec(styleId ?? '')
      ?? /^heading\s*([1-9])$/i.exec(attr(child(chain[0], 'name')) ?? '')
    const level = /^title$/i.test(styleId ?? '') ? 1
      : outline !== undefined && outline < 9 && outline >= 0 ? outline + 2
        : headingStyle ? Number(headingStyle[1]) + 1 : 0
    const attrs = {
      ...(level ? { level } : {}),
      textAlign: normalizedAlignment(attr(inherited(paragraphSources, 'jc'))),
      indentLeft: twipsToCm(left ?? 0),
      indentRight: twipsToCm(right ?? 0),
      firstLineOffset: twipsToCm(first ?? 0),
      fontSize: blockSize,
    }
    const content: JSONContent[] = number?.text ? [{ type: 'text', text: number.text }] : []
    let pageBreakBefore = on(child(direct, 'pageBreakBefore'))
    let pageBreakAfter = false

    const readInline = (element: Element) => {
      if (skippedInline[element.localName]) warnings.add(skippedInline[element.localName]!)
      if (element.localName === 'del' || element.localName === 'moveFrom') return
      if (element.localName === 'r') {
        const directRun = child(element, 'rPr')
        const charStyle = styles.chain(attr(child(directRun, 'rStyle')))
        const runSources = [directRun, ...properties(charStyle, 'rPr'), ...fromStyleRun, styles.run]
        const marks: { type: string; attrs?: Record<string, unknown> }[] = []
        for (const [name, type] of [['b', 'bold'], ['i', 'italic'], ['strike', 'strike']] as const) {
          if (on(inherited(runSources, name))) marks.push({ type })
        }
        const underline = inherited(runSources, 'u')
        if (underline && attr(underline) !== 'none') marks.push({ type: 'underline' })
        const vertical = attr(inherited(runSources, 'vertAlign'))
        if (vertical === 'superscript' || vertical === 'subscript') marks.push({ type: vertical })
        const size = pointSize([directRun, ...properties(charStyle, 'rPr')])
        if (size !== null && size !== blockSize) marks.push({ type: 'textStyle', attrs: { fontSize: size } })
        const addText = (text: string) => {
          if (text) content.push({ type: 'text', text, ...(marks.length ? { marks } : {}) })
        }
        for (const part of children(element)) {
          const name = part.localName
          if (name === 't') addText(part.textContent ?? '')
          else if (name === 'tab') addText('\t')
          else if (name === 'noBreakHyphen') addText('‑')
          else if (name === 'softHyphen') addText('\u00ad')
          else if (name === 'br' || name === 'cr') {
            if (attr(part, 'type') === 'page') {
              if (content.length) pageBreakAfter = true
              else pageBreakBefore = true
            } else content.push({ type: 'hardBreak' })
          } else if (skippedInline[name]) warnings.add(skippedInline[name]!)
        }
      } else if (['hyperlink', 'ins', 'moveTo', 'fldSimple', 'sdt', 'sdtContent', 'smartTag', 'customXml'].includes(element.localName)) {
        children(element).forEach(readInline)
      }
    }
    children(paragraph).forEach(readInline)
    const node: JSONContent = { type: level ? 'heading' : 'paragraph', attrs, content }
    return { node, pageBreakBefore, pageBreakAfter, styleId }
  }
}
