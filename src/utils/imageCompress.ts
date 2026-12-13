export type PreparedAttachment = {
  file: File
  originalBytes: number
  finalBytes: number
  compressed: boolean
  isPdf: boolean
}

const MAX_PDF_BYTES = 10 * 1024 * 1024
const MAX_IMAGE_INPUT_BYTES = 20 * 1024 * 1024
const MAX_IMAGE_OUTPUT_BYTES = 5 * 1024 * 1024
const MAX_DIMENSION_PX = 1600
const JPEG_QUALITY = 0.82

async function hasPdfMagicHeader(file: File): Promise<boolean> {
  const slice = file.slice(0, 5)
  const buf = new Uint8Array(await slice.arrayBuffer())
  if (buf.length < 5) return false
  return (
    buf[0] === 0x25 && // %
    buf[1] === 0x50 && // P
    buf[2] === 0x44 && // D
    buf[3] === 0x46 && // F
    buf[4] === 0x2d // -
  )
}

function replaceExtensionWithJpg(filename: string): string {
  const cleaned = filename.replace(/\.[^.]+$/, '').trim() || 'comprovante'
  return `${cleaned}.jpg`
}

/**
 * Valida PDFs (até 10 MB) e redimensiona/recomprime imagens (máx. 1600 px, JPEG 0.82),
 * removendo metadados EXIF/GPS ao redesenhar em Canvas antes do upload.
 */
export async function prepareReceiptAttachment(file: File): Promise<PreparedAttachment> {
  const originalBytes = file.size
  const lowerName = file.name.toLowerCase()
  const looksLikePdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf')

  if (looksLikePdf) {
    if (originalBytes === 0) {
      throw new Error('O arquivo PDF selecionado está vazio.')
    }
    if (originalBytes > MAX_PDF_BYTES) {
      throw new Error('O arquivo PDF excede o limite de 10 MB.')
    }
    const validPdf = await hasPdfMagicHeader(file)
    if (!validPdf) {
      throw new Error('O arquivo informado não possui cabeçalho PDF válido.')
    }
    return {
      file,
      originalBytes,
      finalBytes: originalBytes,
      compressed: false,
      isPdf: true,
    }
  }

  const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp'])
  const looksLikeImage =
    allowedImageTypes.has(file.type) || /\.(jpe?g|png|webp)$/i.test(lowerName)

  if (!looksLikeImage) {
    throw new Error('Formato não suportado. Envie uma imagem (JPEG, PNG, WEBP) ou PDF.')
  }
  if (originalBytes === 0) {
    throw new Error('A imagem selecionada está vazia.')
  }
  if (originalBytes > MAX_IMAGE_INPUT_BYTES) {
    throw new Error('Imagem muito grande. Utilize uma foto de até 20 MB.')
  }

  const objectUrl = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = () => reject(new Error('Não foi possível ler os pixels desta imagem.'))
      el.src = objectUrl
    })

    const maxSide = Math.max(img.naturalWidth || 1, img.naturalHeight || 1)
    const scale = maxSide > MAX_DIMENSION_PX ? MAX_DIMENSION_PX / maxSide : 1
    const targetWidth = Math.max(1, Math.round((img.naturalWidth || 1) * scale))
    const targetHeight = Math.max(1, Math.round((img.naturalHeight || 1) * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Seu navegador não suportou a otimização local da imagem.')
    }

    // Fundo branco evita transparência preta ao converter PNGs em JPEG
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetWidth, targetHeight)
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight)

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result)
          else reject(new Error('Falha ao comprimir a imagem no navegador.'))
        },
        'image/jpeg',
        JPEG_QUALITY,
      )
    })

    if (blob.size > MAX_IMAGE_OUTPUT_BYTES) {
      throw new Error('Mesmo otimizada, a imagem excedeu o limite de 5 MB.')
    }

    const optimizedFile = new File([blob], replaceExtensionWithJpg(file.name), {
      type: 'image/jpeg',
      lastModified: Date.now(),
    })

    return {
      file: optimizedFile,
      originalBytes,
      finalBytes: optimizedFile.size,
      compressed: true,
      isPdf: false,
    }
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(0)} KB`
  return `${(kb / 1024).toFixed(2)} MB`
}
