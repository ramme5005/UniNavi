import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Building2, DoorOpen, Search, Users, X } from 'lucide-react'
import { search, type IndexEntry, type SearchResult } from './search'

let indexPromise: Promise<IndexEntry[]> | null = null
export const loadIndex = () => (indexPromise ??= fetch('/data/search-index.json').then((r) => r.json()))

const ICON = { building: Building2, department: Users, room: DoorOpen } as const

type Props = {
  onPick: (result: SearchResult) => void
  placeholder?: string
  /** smaller field (used inside the directions sheet); no "/" shortcut */
  compact?: boolean
}

export default function SearchBox({ onPick, placeholder = 'Search buildings, departments, rooms…', compact = false }: Props) {
  const [index, setIndex] = useState<IndexEntry[] | null>(null)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const listId = useId()

  useEffect(() => { loadIndex().then(setIndex) }, [])

  const results = useMemo(() => (index ? search(index, query) : []), [index, query])
  useEffect(() => setActive(0), [query])

  // "/" focuses the main search, like many map apps
  useEffect(() => {
    if (compact) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '')) {
        e.preventDefault()
        input.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [compact])

  const pick = (r: SearchResult) => {
    onPick(r)
    setQuery(r.kind === 'building' ? r.title : `${r.title} · ${r.entry.abbr ?? r.entry.name}`)
    setOpen(false)
    input.current?.blur()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((a) => Math.min(a + 1, results.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
    else if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]) }
    else if (e.key === 'Escape') { setOpen(false); input.current?.blur() }
  }

  const showList = open && query.trim().length > 0

  return (
    <div className={`searchbox ${compact ? 'compact' : ''}`}>
      <Search className="search-icon" size={18} aria-hidden />
      <input
        ref={input}
        className="search"
        type="search"
        placeholder={placeholder}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
        role="combobox"
        aria-label={placeholder}
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
      />
      {query && (
        <button className="clear" aria-label="Clear search" onMouseDown={(e) => e.preventDefault()} onClick={() => { setQuery(''); input.current?.focus() }}>
          <X size={16} />
        </button>
      )}
      {showList && (
        <ul className="results" id={listId} role="listbox">
          {results.map((r, i) => {
            const Icon = ICON[r.kind]
            return (
              <li
                key={`${r.kind}-${r.entry.uofmId}-${r.title}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'active' : ''}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(r)}
              >
                <span className="result-icon" aria-hidden><Icon size={16} /></span>
                <span className="result-text">
                  <strong>{r.title}</strong>
                  <small>{r.subtitle}</small>
                </span>
              </li>
            )
          })}
          {!index && <li className="muted empty">Loading…</li>}
          {index && results.length === 0 && <li className="muted empty">No places match “{query}”</li>}
        </ul>
      )}
    </div>
  )
}
