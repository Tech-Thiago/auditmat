export function buildExportFileName(
  sourceName: string,
  ext: 'json' | 'csv' | 'md',
): string {
  const base = sourceName.replace(/\.[^/.]+$/, '').trim() || 'auditoria'
  const safeBase = base.replace(/[^a-zA-Z0-9_-]+/g, '_')
  return `${safeBase}_auditmat.${ext}`
}

export function buildAnnotatedDocxFileName(sourceName: string): string {
  const base = sourceName.replace(/\.[^/.]+$/, '').trim() || 'auditoria'
  const safeBase = base.replace(/[^a-zA-Z0-9_-]+/g, '_')
  return `${safeBase}_auditado.docx`
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.style.display = 'none'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function downloadFile(
  content: string,
  fileName: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType })
  downloadBlob(blob, fileName)
}
