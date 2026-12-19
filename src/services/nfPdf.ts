import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url'

export type ExtractedNfFields = {
  numberNf: string
  acessKey: string
  emissionDate: string
  totalValue: string
}

export type NfPdfField = keyof ExtractedNfFields

export type NfPdfExtraction = {
  fields: ExtractedNfFields
  missing: NfPdfField[]
}

const emptyFields: ExtractedNfFields = {
  numberNf: '',
  acessKey: '',
  emissionDate: '',
  totalValue: '',
}

function valueAfterLabel(text: string, label: string, pattern: RegExp) {
  const start = text.indexOf(label)
  if (start < 0) return null
  return text.slice(start + label.length).match(pattern)?.[1] ?? null
}

function valueAfterRegex(text: string, labelPattern: RegExp, valuePattern: RegExp) {
  const match = labelPattern.exec(text)
  if (!match) return null
  const start = match.index + match[0].length
  return text.slice(start, start + 180).match(valuePattern)?.[1] ?? null
}

function normalizeDocNumber(value: string) {
  const digits = value.replace(/[.\s]/g, '')
  if (/^\d+$/.test(digits)) {
    return digits.replace(/^0+(?=\d)/, '')
  }
  return value.trim()
}

function normalizeAccessKey(value: string) {
  return value.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
}

function normalizeIsoDate(raw: string) {
  const br = raw.match(/(\d{2})\/(\d{2})\/(\d{4})/)
  if (br) return `${br[3]}-${br[2]}-${br[1]}`
  const iso = raw.match(/(\d{4})-(\d{2})-(\d{2})/)
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : ''
}

function normalizeMoney(value: string) {
  const cleaned = value.trim()
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(?:\.\d{3})+$/.test(cleaned)
      ? cleaned.replace(/\./g, '')
      : cleaned
  const amount = Number(normalized)
  return Number.isFinite(amount) ? String(amount) : ''
}

const MAX_PDF_BYTES = 10 * 1024 * 1024
const MAX_PDF_PAGES = 20

export async function extractNfFields(file: File): Promise<NfPdfExtraction> {
  if (file.size === 0 || file.size > MAX_PDF_BYTES) {
    throw new Error('O arquivo PDF deve ter entre 1 byte e 10 MB.')
  }
  const buffer = await file.arrayBuffer()
  const header = new Uint8Array(buffer.slice(0, 5))
  const isPdfMagic =
    header[0] === 0x25 && // %
    header[1] === 0x50 && // P
    header[2] === 0x44 && // D
    header[3] === 0x46 && // F
    header[4] === 0x2d // -
  if (!isPdfMagic) {
    throw new Error('O arquivo selecionado não possui assinatura PDF válida.')
  }
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const loadingTask = pdfjs.getDocument({
    data: buffer,
    enableXfa: false,
    disableFontFace: true,
    useSystemFonts: false,
  })
  const pdf = await loadingTask.promise
  const pageTexts: string[] = []

  try {
    if (pdf.numPages > MAX_PDF_PAGES) {
      throw new Error(`O PDF excede o limite de ${MAX_PDF_PAGES} páginas.`)
    }
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber)
      const content = await page.getTextContent()
      pageTexts.push(content.items
        .map((item) => ('str' in item && typeof item.str === 'string' ? item.str : ''))
        .filter(Boolean)
        .join(' '))
    }
  } finally {
    await loadingTask.destroy()
  }

  const text = pageTexts.join(' ').replace(/\s+/g, ' ').trim()
  if (!text) throw new Error('O PDF não contém texto selecionável. Preencha os campos manualmente.')

  const rawNumber =
    valueAfterLabel(text, 'NÚMERO DA NFS-e', /\s*(\d+)/) ??
    valueAfterRegex(
      text,
      /(?:DANFE|DACTE|NÚMERO DA NFS-e|NUMERO DA NFS-e|NÚMERO DA NOTA|NUMERO DA NOTA|NÚMERO|NUMERO)\s*(?:N[º°o.]\s*)?/i,
      /^\s*[:#-]?\s*(\d{1,3}(?:\.\d{3})+|\d+)/,
    ) ??
    text.match(/\bN[º°]\s*[:#]?\s*(\d{1,3}(?:\.\d{3})+|\d+)\b/i)?.[1] ??
    ''
  const numberNf = rawNumber ? normalizeDocNumber(rawNumber) : ''

  const rawKey =
    valueAfterLabel(
      text,
      'CHAVE DE ACESSO DA NFS-e',
      /\s*([A-Za-z0-9]{50}|[A-Za-z0-9]{44})(?![A-Za-z0-9])/,
    ) ??
    valueAfterRegex(
      text,
      /CHAVE DE ACESSO(?:\s+DA\s+[A-Z0-9-]+)?\s*[:#-]?\s*/i,
      /^\s*((?:[A-Za-z0-9]{4}\s+){10}[A-Za-z0-9]{4}|[A-Za-z0-9]{50}|[A-Za-z0-9]{44})(?![A-Za-z0-9])/,
    ) ??
    text.match(/(?<!\d)((?:\d{4}\s+){10}\d{4})(?!\d)/)?.[1] ??
    text.match(/(?<![A-Za-z0-9])([A-Za-z0-9]{50}|\d{44})(?![A-Za-z0-9])/)?.[1] ??
    ''
  const acessKey = rawKey ? normalizeAccessKey(rawKey) : ''

  const rawDate =
    valueAfterLabel(text, 'DATA E HORA DA EMISSÃO DA NFS-e', /\s*(\d{2}\/\d{2}\/\d{4})/) ??
    valueAfterRegex(
      text,
      /DATA\s+(?:E\s+HORA\s+)?(?:DA\s+|DE\s+)?EMISS[ÃA]O(?:\s+DA\s+[A-Z0-9-]+)?\s*[:#-]?\s*/i,
      /(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})/,
    ) ??
    valueAfterRegex(
      text,
      /\bEMISS[ÃA]O\s*[:#-]\s*/i,
      /(\d{2}\/\d{2}\/\d{4}|\d{4}-\d{2}-\d{2})/,
    ) ??
    ''
  const emissionDate = rawDate ? normalizeIsoDate(rawDate) : ''

  const rawTotal =
    valueAfterLabel(
      text,
      'VALOR TOTAL DA NFS-e VALOR DA OPERAÇÃO / SERVIÇO',
      /R\$\s*([\d.,]+)/,
    ) ??
    valueAfterRegex(text, /VALOR\s+TOTAL\s+DA\s+NOTA\s*[:#-]?\s*/i, /(?:R\$\s*)?([\d.,]+)/i) ??
    valueAfterRegex(text, /VALOR\s+TOTAL\s+DO\s+SERVI[ÇC]O\s*[:#-]?\s*/i, /(?:R\$\s*)?([\d.,]+)/i) ??
    valueAfterRegex(text, /VALOR\s+A\s+RECEBER\s*[:#-]?\s*/i, /(?:R\$\s*)?([\d.,]+)/i) ??
    valueAfterRegex(text, /VALOR\s+A\s+PAGAR\s*[:#-]?\s*/i, /(?:R\$\s*)?([\d.,]+)/i) ??
    valueAfterRegex(text, /VALOR\s+TOTAL\s*[:#-]?\s*/i, /(?:R\$\s*)?([\d.,]+)/i)
  const totalValue = rawTotal ? normalizeMoney(rawTotal) : ''

  const fields = { numberNf, acessKey, emissionDate, totalValue }
  const missing = (Object.keys(emptyFields) as NfPdfField[]).filter((field) => !fields[field])
  return { fields, missing }
}