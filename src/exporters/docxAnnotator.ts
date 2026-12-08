import { XMLBuilder, XMLParser } from 'fast-xml-parser'
import JSZip from 'jszip'
import type { LintIssue, ParsedDocument } from '../core/types'
import { CATEGORY_LABELS, SEVERITY_LABELS } from './types'

interface XmlNode {
  ':@'?: Record<string, string>
  '#text'?: string
  [tag: string]: unknown
}

export interface AnnotatedDocxResult {
  blob: Blob
  insertedCount: number
  skippedCount: number
}

const COMMENTS_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml'
const COMMENTS_REL_TYPE =
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments'
const WORDPROCESSING_NS =
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const PACKAGE_RELS_NS =
  'http://schemas.openxmlformats.org/package/2006/relationships'

const xmlParser = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  trimValues: false,
  parseTagValue: false,
  parseAttributeValue: false,
})

const xmlBuilder = new XMLBuilder({
  preserveOrder: true,
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  suppressEmptyNode: true,
  processEntities: true,
})

function getTagName(node: XmlNode): string | undefined {
  for (const key of Object.keys(node)) {
    if (key !== ':@' && key !== '#text') {
      return key
    }
  }
  return undefined
}

function getChildren(node: XmlNode, tagName: string): XmlNode[] {
  const val = node[tagName]
  return Array.isArray(val) ? (val as XmlNode[]) : []
}

function findChild(children: readonly XmlNode[], tagName: string): XmlNode | undefined {
  for (const child of children) {
    if (tagName in child) {
      return child
    }
  }
  return undefined
}

function getAttr(node: XmlNode, attrName: string): string | undefined {
  return node[':@']?.[attrName]
}

function collectMathText(nodes: readonly XmlNode[], insideTextTag = false): string {
  let out = ''
  for (const node of nodes) {
    if (typeof node['#text'] === 'string') {
      if (insideTextTag) {
        out += node['#text']
      }
      continue
    }
    const tag = getTagName(node)
    if (!tag) continue
    if (tag === 'm:rPr' || tag === 'w:rPr' || tag === 'm:ctrlPr') continue
    const isTextTag = insideTextTag || tag === 'm:t' || tag === 'w:t'
    out += collectMathText(getChildren(node, tag), isTextTag)
  }
  return out
}

function extractRunText(rNode: XmlNode): string {
  let out = ''
  for (const child of getChildren(rNode, 'w:r')) {
    const tag = getTagName(child)
    if (!tag) continue
    if (tag === 'w:t') {
      for (const tn of getChildren(child, 'w:t')) {
        if (typeof tn['#text'] === 'string') {
          out += tn['#text']
        }
      }
    } else if (tag === 'w:tab') {
      out += '\t'
    } else if (tag === 'w:br' || tag === 'w:cr') {
      out += '\n'
    } else if (tag === 'w:noBreakHyphen') {
      out += '-'
    }
  }
  return out
}

function extractChildContentText(node: XmlNode): string {
  const tag = getTagName(node)
  if (!tag) return ''

  if (tag === 'w:r') {
    return extractRunText(node)
  }
  if (tag === 'm:oMath' || tag === 'm:oMathPara') {
    return collectMathText(getChildren(node, tag))
  }
  if (
    tag === 'w:hyperlink' ||
    tag === 'w:ins' ||
    tag === 'w:smartTag' ||
    tag === 'w:fldSimple'
  ) {
    let out = ''
    for (const child of getChildren(node, tag)) {
      out += extractChildContentText(child)
    }
    return out
  }
  if (tag === 'w:sdt') {
    const sdtContent = findChild(getChildren(node, 'w:sdt'), 'w:sdtContent')
    if (!sdtContent) return ''
    let out = ''
    for (const child of getChildren(sdtContent, 'w:sdtContent')) {
      out += extractChildContentText(child)
    }
    return out
  }
  return ''
}

function createXmlDeclarationNode(): XmlNode {
  return {
    '?xml': [{ '#text': '' }],
    ':@': {
      '@_version': '1.0',
      '@_encoding': 'UTF-8',
      '@_standalone': 'yes',
    },
  }
}

function buildCommentNodes(
  id: number,
  issue: LintIssue,
  dateIso: string,
): XmlNode {
  const sevLabel = SEVERITY_LABELS[issue.severity] ?? issue.severity
  const catLabel = CATEGORY_LABELS[issue.category] ?? issue.category
  const line1 = `[${sevLabel} · ${catLabel}]`
  const line2 = issue.suggestion
    ? `Trecho: "${issue.matchedText}" -> Sugestão: "${issue.suggestion}"`
    : `Trecho: "${issue.matchedText}"`
  const line3 = `${issue.message} (Norma: ${issue.standardRef})`

  const makeParagraph = (text: string): XmlNode => ({
    'w:p': [
      {
        'w:r': [
          {
            'w:t': [{ '#text': text }],
            ':@': { '@_xml:space': 'preserve' },
          },
        ],
      },
    ],
  })

  return {
    'w:comment': [
      makeParagraph(line1),
      makeParagraph(line2),
      makeParagraph(line3),
    ],
    ':@': {
      '@_w:id': String(id),
      '@_w:author': 'AuditMat',
      '@_w:initials': 'AM',
      '@_w:date': dateIso,
    },
  }
}

function annotateParagraphNode(
  pNode: XmlNode,
  paragraphIssues: readonly LintIssue[],
  allocateCommentId: () => number,
  commentsToAdd: Array<{ id: number; issue: LintIssue }>,
): void {
  const pChildren = getChildren(pNode, 'w:p')
  if (pChildren.length === 0) return

  let rawText = ''
  const childSpans: Array<{
    childIdx: number
    rawStart: number
    rawEnd: number
    isContentNode: boolean
  }> = []

  let firstContentChildIdx = -1
  let lastContentChildIdx = -1

  for (let i = 0; i < pChildren.length; i++) {
    const child = pChildren[i]
    const tag = getTagName(child)
    if (!tag || tag === 'w:pPr' || tag === '?xml') {
      continue
    }

    const isContentNode =
      tag === 'w:r' ||
      tag === 'm:oMath' ||
      tag === 'm:oMathPara' ||
      tag === 'w:hyperlink' ||
      tag === 'w:ins' ||
      tag === 'w:smartTag' ||
      tag === 'w:fldSimple' ||
      tag === 'w:sdt'

    if (isContentNode) {
      if (firstContentChildIdx === -1) firstContentChildIdx = i
      lastContentChildIdx = i
    }

    const chunk = extractChildContentText(child)
    const rawStart = rawText.length
    rawText += chunk
    const rawEnd = rawText.length

    if (chunk.length > 0) {
      childSpans.push({ childIdx: i, rawStart, rawEnd, isContentNode })
    }
  }

  if (firstContentChildIdx === -1) {
    return
  }

  const leadingTrim = rawText.length - rawText.trimStart().length
  const beforeChild = new Map<number, XmlNode[]>()
  const afterChild = new Map<number, XmlNode[]>()

  const pushBefore = (idx: number, node: XmlNode) => {
    const list = beforeChild.get(idx) ?? []
    list.push(node)
    beforeChild.set(idx, list)
  }
  const pushAfter = (idx: number, node: XmlNode) => {
    const list = afterChild.get(idx) ?? []
    list.push(node)
    afterChild.set(idx, list)
  }

  for (const issue of paragraphIssues) {
    const id = allocateCommentId()
    commentsToAdd.push({ id, issue })

    const issueStartRaw = issue.start + leadingTrim
    const issueEndRaw = Math.max(issueStartRaw + 1, issue.end + leadingTrim)

    const overlapping = childSpans.filter(
      (s) => s.rawStart < issueEndRaw && s.rawEnd > issueStartRaw,
    )

    const startChildIdx =
      overlapping.length > 0 ? overlapping[0].childIdx : firstContentChildIdx
    const endChildIdx =
      overlapping.length > 0
        ? Math.max(startChildIdx, overlapping[overlapping.length - 1].childIdx)
        : lastContentChildIdx

    pushBefore(startChildIdx, {
      'w:commentRangeStart': [],
      ':@': { '@_w:id': String(id) },
    })

    pushAfter(endChildIdx, {
      'w:commentRangeEnd': [],
      ':@': { '@_w:id': String(id) },
    })
    pushAfter(endChildIdx, {
      'w:r': [
        {
          'w:commentReference': [],
          ':@': { '@_w:id': String(id) },
        },
      ],
    })
  }

  const rebuilt: XmlNode[] = []
  for (let i = 0; i < pChildren.length; i++) {
    const before = beforeChild.get(i)
    if (before) rebuilt.push(...before)
    rebuilt.push(pChildren[i])
    const after = afterChild.get(i)
    if (after) rebuilt.push(...after)
  }

  pNode['w:p'] = rebuilt
}

function ensureContentTypesOverride(zip: JSZip): Promise<void> {
  const ctFile = zip.file('[Content_Types].xml')
  if (!ctFile) return Promise.resolve()

  return ctFile.async('string').then((xml) => {
    const parsed = xmlParser.parse(xml) as XmlNode[]
    const typesNode = findChild(parsed, 'Types')
    if (!typesNode) return

    const children = getChildren(typesNode, 'Types')
    const alreadyExists = children.some(
      (child) =>
        'Override' in child &&
        getAttr(child, '@_PartName') === '/word/comments.xml',
    )
    if (alreadyExists) return

    children.push({
      Override: [],
      ':@': {
        '@_PartName': '/word/comments.xml',
        '@_ContentType': COMMENTS_CONTENT_TYPE,
      },
    })
    typesNode['Types'] = children
    zip.file('[Content_Types].xml', xmlBuilder.build(parsed))
  })
}

async function ensureCommentsRelationship(zip: JSZip): Promise<void> {
  const relsPath = 'word/_rels/document.xml.rels'
  const existing = zip.file(relsPath)

  let parsed: XmlNode[]
  if (existing) {
    const xml = await existing.async('string')
    parsed = xmlParser.parse(xml) as XmlNode[]
  } else {
    parsed = [
      createXmlDeclarationNode(),
      {
        Relationships: [],
        ':@': { '@_xmlns': PACKAGE_RELS_NS },
      },
    ]
  }

  let relsNode = findChild(parsed, 'Relationships')
  if (!relsNode) {
    relsNode = {
      Relationships: [],
      ':@': { '@_xmlns': PACKAGE_RELS_NS },
    }
    parsed.push(relsNode)
  }

  const children = getChildren(relsNode, 'Relationships')
  const hasCommentsRel = children.some(
    (child) =>
      'Relationship' in child &&
      getAttr(child, '@_Type') === COMMENTS_REL_TYPE,
  )
  if (hasCommentsRel) {
    return
  }

  let maxRIdNum = 0
  for (const child of children) {
    if ('Relationship' in child) {
      const idAttr = getAttr(child, '@_Id') ?? ''
      const m = /^rId(\d+)$/i.exec(idAttr)
      if (m) {
        maxRIdNum = Math.max(maxRIdNum, Number(m[1]))
      }
    }
  }

  children.push({
    Relationship: [],
    ':@': {
      '@_Id': `rId${maxRIdNum + 1}`,
      '@_Type': COMMENTS_REL_TYPE,
      '@_Target': 'comments.xml',
    },
  })
  relsNode['Relationships'] = children
  zip.file(relsPath, xmlBuilder.build(parsed))
}

/**
 * Exports a copy of the original .docx file with native Word comments (word/comments.xml)
 * anchored to the exact runs of each audited paragraph in word/document.xml.
 */
export async function exportAnnotatedDocx(
  originalBuffer: ArrayBuffer | Uint8Array,
  document: ParsedDocument,
  issues: readonly LintIssue[],
): Promise<AnnotatedDocxResult> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(originalBuffer)
  } catch {
    throw new Error('Arquivo .docx original inválido ou corrompido.')
  }

  const documentFile = zip.file('word/document.xml')
  if (!documentFile) {
    throw new Error(
      'Arquivo .docx inválido: word/document.xml não encontrado.',
    )
  }

  const blockById = new Map(document.blocks.map((b) => [b.id, b]))
  const issuesByParagraph = new Map<number, LintIssue[]>()
  let skippedCount = 0

  for (const issue of issues) {
    const block = blockById.get(issue.blockId)
    if (!block || block.docxParagraphIndex === undefined) {
      skippedCount++
      continue
    }
    const list = issuesByParagraph.get(block.docxParagraphIndex) ?? []
    list.push(issue)
    issuesByParagraph.set(block.docxParagraphIndex, list)
  }

  // Load or initialize word/comments.xml and find max existing w:id
  const commentsFile = zip.file('word/comments.xml')
  let commentsParsed: XmlNode[]
  let maxCommentId = -1

  if (commentsFile) {
    const commentsXml = await commentsFile.async('string')
    commentsParsed = xmlParser.parse(commentsXml) as XmlNode[]
    const commentsRoot = findChild(commentsParsed, 'w:comments')
    if (commentsRoot) {
      for (const child of getChildren(commentsRoot, 'w:comments')) {
        if ('w:comment' in child) {
          const rawId = Number(getAttr(child, '@_w:id'))
          if (Number.isInteger(rawId) && rawId > maxCommentId) {
            maxCommentId = rawId
          }
        }
      }
    }
  } else {
    commentsParsed = [
      createXmlDeclarationNode(),
      {
        'w:comments': [],
        ':@': { '@_xmlns:w': WORDPROCESSING_NS },
      },
    ]
  }

  let nextCommentId = maxCommentId + 1
  const allocateCommentId = () => nextCommentId++
  const commentsToAdd: Array<{ id: number; issue: LintIssue }> = []

  // Traverse word/document.xml in exact docxParser order
  const documentXml = await documentFile.async('string')
  const parsedDoc = xmlParser.parse(documentXml) as XmlNode[]
  const wDocument = findChild(parsedDoc, 'w:document')
  if (!wDocument) {
    throw new Error('Estrutura <w:document> ausente em word/document.xml.')
  }
  const wBody = findChild(getChildren(wDocument, 'w:document'), 'w:body')
  if (!wBody) {
    throw new Error('Estrutura <w:body> ausente em word/document.xml.')
  }

  const paragraphCounter = { value: 0 }

  const walkContainer = (nodes: readonly XmlNode[]): void => {
    for (const node of nodes) {
      const tag = getTagName(node)
      if (!tag) continue

      if (tag === 'w:p') {
        const pIndex = paragraphCounter.value++
        const pIssues = issuesByParagraph.get(pIndex)
        if (pIssues && pIssues.length > 0) {
          annotateParagraphNode(node, pIssues, allocateCommentId, commentsToAdd)
        }
      } else if (tag === 'w:tbl') {
        const rows = getChildren(node, 'w:tbl').filter((n) => 'w:tr' in n)
        for (const row of rows) {
          const cells = getChildren(row, 'w:tr').filter((n) => 'w:tc' in n)
          for (const cell of cells) {
            walkTableCell(getChildren(cell, 'w:tc'))
          }
        }
      } else if (tag === 'w:sdt') {
        const sdtContent = findChild(getChildren(node, 'w:sdt'), 'w:sdtContent')
        if (sdtContent) {
          walkContainer(getChildren(sdtContent, 'w:sdtContent'))
        }
      }
    }
  }

  const walkTableCell = (cellChildren: readonly XmlNode[]): void => {
    for (const node of cellChildren) {
      const tag = getTagName(node)
      if (!tag) continue

      if (tag === 'w:p') {
        const pIndex = paragraphCounter.value++
        const pIssues = issuesByParagraph.get(pIndex)
        if (pIssues && pIssues.length > 0) {
          annotateParagraphNode(node, pIssues, allocateCommentId, commentsToAdd)
        }
      } else if (tag === 'w:tbl') {
        walkContainer([node])
      } else if (tag === 'w:sdt') {
        const sdtContent = findChild(getChildren(node, 'w:sdt'), 'w:sdtContent')
        if (sdtContent) {
          walkTableCell(getChildren(sdtContent, 'w:sdtContent'))
        }
      }
    }
  }

  walkContainer(getChildren(wBody, 'w:body'))

  const insertedCount = commentsToAdd.length
  if (insertedCount > 0) {
    let commentsRoot = findChild(commentsParsed, 'w:comments')
    if (!commentsRoot) {
      commentsRoot = {
        'w:comments': [],
        ':@': { '@_xmlns:w': WORDPROCESSING_NS },
      }
      commentsParsed.push(commentsRoot)
    }

    const existingComments = getChildren(commentsRoot, 'w:comments')
    const dateIso = new Date().toISOString()
    for (const { id, issue } of commentsToAdd) {
      existingComments.push(buildCommentNodes(id, issue, dateIso))
    }
    commentsRoot['w:comments'] = existingComments

    zip.file('word/document.xml', xmlBuilder.build(parsedDoc))
    zip.file('word/comments.xml', xmlBuilder.build(commentsParsed))

    await ensureContentTypesOverride(zip)
    await ensureCommentsRelationship(zip)
  }

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })

  return { blob, insertedCount, skippedCount }
}
