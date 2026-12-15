import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'

export type NfTypeOption = {
  id: string
  name: string
  active: boolean
}

type NfTypeGroupId = 'servicos' | 'produtos' | 'varejo' | 'transporte' | 'utilidades' | 'outros'

type NfTypeGroupMeta = {
  id: NfTypeGroupId
  label: string
  badge: string
}

const GROUP_ORDER: NfTypeGroupMeta[] = [
  { id: 'servicos', label: 'Serviços (NFS-e)', badge: 'NFS-e' },
  { id: 'produtos', label: 'Produtos e Mercadorias (NF-e)', badge: 'NF-e' },
  { id: 'varejo', label: 'Consumidor e Varejo', badge: 'Varejo' },
  { id: 'transporte', label: 'Transporte e Logística', badge: 'Transp.' },
  { id: 'utilidades', label: 'Concessionárias e Utilidades', badge: 'Util.' },
  { id: 'outros', label: 'Rural, Locação e Outros', badge: 'Outros' },
]

const GROUP_META_MAP = new Map<NfTypeGroupId, NfTypeGroupMeta>(
  GROUP_ORDER.map((group) => [group.id, group]),
)

function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function classifyNfTypeGroup(name: string): NfTypeGroupMeta {
  const norm = normalizeSearch(name)
  if (
    norm.startsWith('nfs-e') ||
    norm.includes('servico prestado') ||
    norm.includes('servico tomado')
  ) {
    return GROUP_META_MAP.get('servicos')!
  }
  if (
    norm.startsWith('nf-e') ||
    norm.startsWith('nfa-e') ||
    norm.includes('aquisicao de material')
  ) {
    return GROUP_META_MAP.get('produtos')!
  }
  if (norm.startsWith('nfc-e') || norm.startsWith('cf-e sat')) {
    return GROUP_META_MAP.get('varejo')!
  }
  if (norm.startsWith('ct-e') || norm.startsWith('mdf-e')) {
    return GROUP_META_MAP.get('transporte')!
  }
  if (
    norm.startsWith('nf3e') ||
    norm.startsWith('nfcom') ||
    norm.startsWith('fatura de agua') ||
    norm.startsWith('fatura de gas')
  ) {
    return GROUP_META_MAP.get('utilidades')!
  }
  return GROUP_META_MAP.get('outros')!
}

type EnrichedNfType = NfTypeOption & {
  group: NfTypeGroupMeta
  searchText: string
}

type NfTypeComboboxProps = {
  types: NfTypeOption[]
  value: string
  disabled?: boolean
  isLoading?: boolean
  onChange: (typeId: string) => void
}

export function NfTypeCombobox({
  types,
  value,
  disabled = false,
  isLoading = false,
  onChange,
}: NfTypeComboboxProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [selectedGroup, setSelectedGroup] = useState<NfTypeGroupId | 'all'>('all')
  const [highlightedIndex, setHighlightedIndex] = useState(0)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)

  const labelId = useId()
  const triggerId = useId()
  const listboxId = useId()

  const enrichedTypes = useMemo<EnrichedNfType[]>(
    () =>
      types.map((item) => {
        const group = classifyNfTypeGroup(item.name)
        return {
          ...item,
          group,
          searchText: `${normalizeSearch(item.name)} ${normalizeSearch(group.label)} ${normalizeSearch(group.badge)}`,
        }
      }),
    [types],
  )

  const selectedItem = useMemo(
    () => enrichedTypes.find((item) => item.id === value) ?? null,
    [enrichedTypes, value],
  )

  const availableGroups = useMemo(() => {
    const counts = new Map<NfTypeGroupId, number>()
    for (const item of enrichedTypes) {
      counts.set(item.group.id, (counts.get(item.group.id) ?? 0) + 1)
    }
    return GROUP_ORDER.filter((group) => (counts.get(group.id) ?? 0) > 0).map((group) => ({
      ...group,
      count: counts.get(group.id) ?? 0,
    }))
  }, [enrichedTypes])

  const filteredItems = useMemo(() => {
    const query = normalizeSearch(search)
    return enrichedTypes.filter((item) => {
      if (selectedGroup !== 'all' && item.group.id !== selectedGroup) return false
      if (!query) return true
      return item.searchText.includes(query)
    })
  }, [enrichedTypes, search, selectedGroup])

  const groupedSections = useMemo(() => {
    const byGroup = new Map<NfTypeGroupId, EnrichedNfType[]>()
    for (const item of filteredItems) {
      const bucket = byGroup.get(item.group.id) ?? []
      bucket.push(item)
      byGroup.set(item.group.id, bucket)
    }

    const sections: Array<{ group: NfTypeGroupMeta; items: EnrichedNfType[] }> = []
    for (const group of GROUP_ORDER) {
      const items = byGroup.get(group.id)
      if (items?.length) {
        sections.push({ group, items })
      }
    }
    return sections
  }, [filteredItems])

  const flatOrderedItems = useMemo(
    () => groupedSections.flatMap((section) => section.items),
    [groupedSections],
  )

  const clampedHighlightedIndex = flatOrderedItems.length
    ? Math.min(highlightedIndex, flatOrderedItems.length - 1)
    : -1

  useEffect(() => {
    if (!isOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const timer = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus()
    })
    return () => window.cancelAnimationFrame(timer)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen || clampedHighlightedIndex < 0) return
    const targetItem = flatOrderedItems[clampedHighlightedIndex]
    if (!targetItem || !listRef.current) return
    const optionEl = listRef.current.querySelector<HTMLElement>(
      `[data-type-id="${CSS.escape(targetItem.id)}"]`,
    )
    optionEl?.scrollIntoView({ block: 'nearest' })
  }, [clampedHighlightedIndex, flatOrderedItems, isOpen])

  function handleToggle() {
    if (disabled) return
    if (isOpen) {
      setIsOpen(false)
      return
    }
    setSearch('')
    setSelectedGroup('all')
    const selectedPos = enrichedTypes.findIndex((item) => item.id === value)
    setHighlightedIndex(selectedPos >= 0 ? selectedPos : 0)
    setIsOpen(true)
  }

  function focusTrigger() {
    window.requestAnimationFrame(() => {
      document.getElementById(triggerId)?.focus()
    })
  }

  function handleSelect(typeId: string) {
    onChange(typeId)
    setIsOpen(false)
    focusTrigger()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      if (isOpen) {
        event.preventDefault()
        setIsOpen(false)
        focusTrigger()
      }
      return
    }

    if (!isOpen) {
      if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        handleToggle()
      }
      return
    }

    if (!flatOrderedItems.length) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev + 1) % flatOrderedItems.length)
      return
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlightedIndex((prev) => (prev - 1 + flatOrderedItems.length) % flatOrderedItems.length)
      return
    }

    if (event.key === 'Enter') {
      event.preventDefault()
      const chosen = flatOrderedItems[clampedHighlightedIndex] ?? flatOrderedItems[0]
      if (chosen) {
        handleSelect(chosen.id)
      }
    }
  }

  const triggerPlaceholder = isLoading
    ? 'Carregando tipos...'
    : types.length
      ? 'Selecione um tipo de NF'
      : 'Nenhum tipo ativo disponível'

  const optionIndexMap = useMemo(
    () => new Map(flatOrderedItems.map((item, idx) => [item.id, idx])),
    [flatOrderedItems],
  )

  return (
    <div className="nf-type-field" ref={containerRef} onKeyDown={handleKeyDown}>
      <span className="nf-type-field-label" id={labelId}>
        Tipo de NF
      </span>
      <input name="typeId" type="hidden" value={value} />

      <div className={`nf-type-combobox ${isOpen ? 'is-open' : ''}`}>
        <button
          aria-controls={listboxId}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-labelledby={labelId}
          className={`nf-type-trigger ${selectedItem ? 'has-value' : ''}`}
          disabled={disabled}
          id={triggerId}
          onClick={handleToggle}
          type="button"
        >
          <span className="nf-type-trigger-main">
            {selectedItem ? (
              <>
                <span className="nf-type-trigger-badge">{selectedItem.group.badge}</span>
                <span className="nf-type-trigger-text" title={selectedItem.name}>
                  {selectedItem.name}
                </span>
              </>
            ) : (
              <span className="nf-type-trigger-placeholder">{triggerPlaceholder}</span>
            )}
          </span>

          <span className="nf-type-trigger-controls">
            {selectedItem && !disabled && (
              <span
                aria-label="Limpar tipo selecionado"
                className="nf-type-clear"
                onClick={(event) => {
                  event.stopPropagation()
                  onChange('')
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    event.stopPropagation()
                    onChange('')
                  }
                }}
                role="button"
                tabIndex={0}
                title="Limpar seleção"
              >
                ×
              </span>
            )}
            <span aria-hidden="true" className="nf-type-chevron">
              ▾
            </span>
          </span>
        </button>

        {isOpen && (
          <div className="nf-type-popover">
            <div className="nf-type-search-row">
              <input
                aria-label="Buscar tipo de nota fiscal"
                className="nf-type-search"
                onChange={(event) => {
                  setSearch(event.target.value)
                  setHighlightedIndex(0)
                }}
                placeholder="Buscar tipo (ex.: NF-e, NFS-e, CT-e, energia, material...)"
                ref={searchInputRef}
                type="search"
                value={search}
              />
              <span className="nf-type-count" aria-live="polite">
                {flatOrderedItems.length} de {enrichedTypes.length}
              </span>
            </div>

            {availableGroups.length > 1 && (
              <div className="nf-type-group-tabs" role="tablist" aria-label="Filtrar por categoria">
                <button
                  aria-selected={selectedGroup === 'all'}
                  className={`nf-type-group-tab ${selectedGroup === 'all' ? 'is-active' : ''}`}
                  onClick={() => {
                    setSelectedGroup('all')
                    setHighlightedIndex(0)
                  }}
                  role="tab"
                  type="button"
                >
                  Todos ({enrichedTypes.length})
                </button>
                {availableGroups.map((group) => (
                  <button
                    aria-selected={selectedGroup === group.id}
                    className={`nf-type-group-tab ${selectedGroup === group.id ? 'is-active' : ''}`}
                    key={group.id}
                    onClick={() => {
                      setSelectedGroup(group.id)
                      setHighlightedIndex(0)
                    }}
                    role="tab"
                    type="button"
                  >
                    {group.badge} ({group.count})
                  </button>
                ))}
              </div>
            )}

            <div
              aria-labelledby={labelId}
              className="nf-type-list"
              id={listboxId}
              ref={listRef}
              role="listbox"
            >
              {groupedSections.length > 0 ? (
                groupedSections.map((section) => (
                  <div className="nf-type-group" key={section.group.id}>
                    <div className="nf-type-group-heading">
                      <span>{section.group.label}</span>
                      <span>{section.items.length}</span>
                    </div>
                    {section.items.map((item) => {
                      const idx = optionIndexMap.get(item.id) ?? -1
                      const isSelected = item.id === value
                      const isHighlighted = idx === clampedHighlightedIndex
                      return (
                        <button
                          aria-selected={isSelected}
                          className={`nf-type-option ${isSelected ? 'is-selected' : ''} ${isHighlighted ? 'is-highlighted' : ''}`}
                          data-type-id={item.id}
                          key={item.id}
                          onClick={() => handleSelect(item.id)}
                          onMouseEnter={() => setHighlightedIndex(idx)}
                          role="option"
                          type="button"
                        >
                          <span className="nf-type-option-name">{item.name}</span>
                          {isSelected && (
                            <span aria-hidden="true" className="nf-type-option-check">
                              ✓
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                ))
              ) : (
                <div className="nf-type-empty">
                  <p>Nenhum tipo encontrado para "{search.trim()}".</p>
                  <button
                    className="nf-type-empty-reset"
                    onClick={() => {
                      setSearch('')
                      setSelectedGroup('all')
                      setHighlightedIndex(0)
                      searchInputRef.current?.focus()
                    }}
                    type="button"
                  >
                    Limpar busca
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
