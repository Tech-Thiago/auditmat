import { auditDocumentDetailed } from '../core/engine'
import { parseDocx } from '../parsers/docxParser'
import { parseLatex } from '../parsers/latexParser'
import { parsePlainText } from '../parsers/plainTextParser'
import type { AuditWorkerRequest, AuditWorkerResponse } from './auditClient'

interface DedicatedWorkerScopeLike {
  onmessage: ((event: MessageEvent<AuditWorkerRequest>) => void) | null
  postMessage: (message: AuditWorkerResponse) => void
}

const workerScope = self as unknown as DedicatedWorkerScopeLike

workerScope.onmessage = async (event: MessageEvent<AuditWorkerRequest>) => {
  const req = event.data
  const startedAt = performance.now()

  try {
    let document
    if (req.type === 'audit-text') {
      document = parsePlainText(req.text, req.sourceName)
    } else if (req.type === 'audit-docx') {
      document = await parseDocx(req.buffer, req.fileName)
    } else if (req.type === 'audit-latex') {
      document = parseLatex(req.text, req.fileName)
    } else {
      document = req.document
    }

    const { issues, stats } = auditDocumentDetailed(document, req.config)
    const durationMs = Math.round((performance.now() - startedAt) * 100) / 100

    workerScope.postMessage({
      type: 'result',
      requestId: req.requestId,
      document,
      issues,
      stats,
      durationMs,
    })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Erro desconhecido durante a auditoria.'
    workerScope.postMessage({
      type: 'error',
      requestId: req.requestId,
      message,
    })
  }
}
