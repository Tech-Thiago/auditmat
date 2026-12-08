import type { AuditConfig, AuditStats, LintIssue, ParsedDocument } from '../core/types'

export type AuditWorkerRequest =
  | {
      type: 'audit-text'
      requestId: number
      text: string
      sourceName?: string
      config: AuditConfig
    }
  | {
      type: 'audit-docx'
      requestId: number
      buffer: ArrayBuffer
      fileName: string
      config: AuditConfig
    }
  | {
      type: 'audit-latex'
      requestId: number
      text: string
      fileName: string
      config: AuditConfig
    }
  | {
      type: 'reaudit-document'
      requestId: number
      document: ParsedDocument
      config: AuditConfig
    }

export type AuditWorkerResponse =
  | {
      type: 'result'
      requestId: number
      document: ParsedDocument
      issues: LintIssue[]
      stats: AuditStats
      durationMs: number
    }
  | {
      type: 'error'
      requestId: number
      message: string
    }

export interface AuditResult {
  document: ParsedDocument
  issues: LintIssue[]
  stats: AuditStats
  durationMs: number
}

interface PendingRequest {
  requestId: number
  resolve: (result: AuditResult) => void
  reject: (reason: Error) => void
}

/**
 * Typed client wrapper around the AuditMat Web Worker.
 * Automatically discards stale responses when a newer audit request is dispatched.
 */
export class AuditWorkerClient {
  private worker: Worker
  private nextRequestId = 1
  private latestRequestId = 0
  private pending: PendingRequest | null = null
  private disposed = false

  constructor() {
    this.worker = new Worker(new URL('./audit.worker.ts', import.meta.url), {
      type: 'module',
    })

    this.worker.onmessage = (event: MessageEvent<AuditWorkerResponse>) => {
      const data = event.data
      if (!this.pending || data.requestId !== this.latestRequestId) {
        return
      }

      const active = this.pending
      this.pending = null

      if (data.type === 'result') {
        active.resolve({
          document: data.document,
          issues: data.issues,
          stats: data.stats,
          durationMs: data.durationMs,
        })
      } else {
        active.reject(new Error(data.message))
      }
    }

    this.worker.onerror = (event: ErrorEvent) => {
      if (!this.pending) return
      const active = this.pending
      this.pending = null
      active.reject(new Error(event.message || 'Erro interno no Web Worker de auditoria.'))
    }
  }

  private dispatch(
    buildRequest: (requestId: number) => AuditWorkerRequest,
    transfer?: Transferable[],
  ): Promise<AuditResult> {
    if (this.disposed) {
      return Promise.reject(new Error('AuditWorkerClient já foi encerrado.'))
    }

    const requestId = this.nextRequestId++
    this.latestRequestId = requestId

    if (this.pending) {
      this.pending.reject(new Error('Auditoria substituída por uma nova solicitação.'))
      this.pending = null
    }

    return new Promise<AuditResult>((resolve, reject) => {
      this.pending = { requestId, resolve, reject }
      const message = buildRequest(requestId)
      if (transfer && transfer.length > 0) {
        this.worker.postMessage(message, transfer)
      } else {
        this.worker.postMessage(message)
      }
    })
  }

  auditText(
    text: string,
    config: AuditConfig,
    sourceName = 'document.txt',
  ): Promise<AuditResult> {
    return this.dispatch((requestId) => ({
      type: 'audit-text',
      requestId,
      text,
      sourceName,
      config,
    }))
  }

  auditDocx(
    buffer: ArrayBuffer,
    fileName: string,
    config: AuditConfig,
  ): Promise<AuditResult> {
    const transferableCopy = buffer.slice(0)
    return this.dispatch(
      (requestId) => ({
        type: 'audit-docx',
        requestId,
        buffer: transferableCopy,
        fileName,
        config,
      }),
      [transferableCopy],
    )
  }

  auditLatex(
    text: string,
    fileName: string,
    config: AuditConfig,
  ): Promise<AuditResult> {
    return this.dispatch((requestId) => ({
      type: 'audit-latex',
      requestId,
      text,
      fileName,
      config,
    }))
  }

  reauditDocument(
    document: ParsedDocument,
    config: AuditConfig,
  ): Promise<AuditResult> {
    return this.dispatch((requestId) => ({
      type: 'reaudit-document',
      requestId,
      document,
      config,
    }))
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    if (this.pending) {
      this.pending.reject(new Error('AuditWorkerClient encerrado.'))
      this.pending = null
    }
    this.worker.terminate()
  }
}

export function createAuditClient(): AuditWorkerClient {
  return new AuditWorkerClient()
}
