export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '')
}

export function isMaskedDocument(value?: string | null): boolean {
  return Boolean(value && (value.includes('*') || value.startsWith('ANON-')))
}

export function formatCpfInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`
}

export function formatCnpjInput(value: string): string {
  const digits = digitsOnly(value).slice(0, 14)
  if (digits.length <= 2) return digits
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`
  if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
}

export function applyMaskedInput(input: HTMLInputElement, formatter: (value: string) => string): void {
  const rawValue = input.value
  const selectionStart = input.selectionStart
  const digitsBeforeCursor =
    selectionStart === null ? null : digitsOnly(rawValue.slice(0, selectionStart)).length

  const formatted = formatter(rawValue)
  input.value = formatted

  if (digitsBeforeCursor === null) return

  let nextCursor = formatted.length
  if (digitsBeforeCursor === 0) {
    nextCursor = 0
  } else {
    let seenDigits = 0
    for (let index = 0; index < formatted.length; index += 1) {
      if (/\d/.test(formatted[index] ?? '')) {
        seenDigits += 1
        if (seenDigits === digitsBeforeCursor) {
          nextCursor = index + 1
          break
        }
      }
    }
  }

  try {
    input.setSelectionRange(nextCursor, nextCursor)
  } catch {
    // Some input environments disallow setSelectionRange synchronously
  }
}

export function formatCpfInitial(value?: string | null): string {
  if (!value) return ''
  if (isMaskedDocument(value)) return value
  return formatCpfInput(value)
}

export function formatCnpjInitial(value?: string | null): string {
  if (!value) return ''
  if (isMaskedDocument(value)) return value
  return formatCnpjInput(value)
}

export function formatCpfDisplay(value?: string | null): string {
  if (!value) return '—'
  if (isMaskedDocument(value)) return value
  const digits = digitsOnly(value)
  if (digits.length === 11) return formatCpfInput(digits)
  return value
}

export function formatCnpjDisplay(value?: string | null): string {
  if (!value) return '—'
  if (isMaskedDocument(value)) return value
  const digits = digitsOnly(value)
  if (digits.length === 14) return formatCnpjInput(digits)
  if (digits.length === 11) return formatCpfInput(digits)
  return value
}
