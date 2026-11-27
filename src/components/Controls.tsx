import { useId, useState, type ReactNode } from 'react'

export function Segments<T extends string>({ label, options, value, onChange }: {
  label: string; options: readonly T[]; value: T; onChange: (value: T) => void
}) {
  return <div className="segments" role="group" aria-label={label}>
    {options.map(option => <button key={option} type="button" aria-pressed={value === option}
      onClick={() => onChange(option)}>{option}</button>)}
  </div>
}

export function SeriesToggles({ names, selected, onChange, colors }: {
  names: string[]; selected: string[]; onChange: (names: string[]) => void; colors: Record<string, string>
}) {
  return <div className="series-toggles" role="group" aria-label="Visible chart series">
    {names.map(name => <button key={name} type="button" aria-pressed={selected.includes(name)}
      onClick={() => onChange(selected.includes(name) ? selected.filter(n => n !== name) : [...selected, name])}>
      <span className="swatch" style={{ background: colors[name] }} />{name}<span aria-hidden="true">{selected.includes(name) ? '✓' : '+'}</span>
    </button>)}
  </div>
}

export function Slider({ label, value, min, max, onChange, description, step = 1 }: {
  label: string; value: number; min: number; max: number; onChange: (value: number) => void; description?: string; step?: number
}) {
  const id = useId()
  const [draft, setDraft] = useState<{ baseline: number; text: string } | null>(null)
  const inputValue = draft?.baseline === value ? draft.text : String(value)
  const commit = () => {
    if (!draft) return
    const next = inputValue.trim() === '' ? NaN : Number(inputValue)
    if (Number.isFinite(next)) {
      const committed = Math.max(min, Math.min(max, Math.round(next / step) * step))
      if (committed !== value) onChange(committed)
    }
    setDraft(null)
  }
  return <div className="slider-field">
    <div className="slider-heading"><label htmlFor={`${id}-range`}>{label}</label>
      <div className="number-wrap"><input id={`${id}-number`} aria-label={`${label} value`} type="number" min={min} max={max} step={step} value={inputValue}
        aria-describedby={description ? `${id}-hint` : undefined}
        onChange={event => setDraft({ baseline: value, text: event.currentTarget.value })}
        onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') commit(); if (event.key === 'Escape') setDraft(null) }}
        /><span aria-hidden="true">%</span></div></div>
    {description && <p id={`${id}-hint`} className="control-hint">{description}</p>}
    <input id={`${id}-range`} type="range" min={min} max={max} step={step} value={value}
      aria-describedby={description ? `${id}-hint` : undefined} onChange={event => { setDraft(null); onChange(Number(event.currentTarget.value)) }} />
    <div className="range-ends" aria-hidden="true"><span>{min}%</span><span>{max}%</span></div>
  </div>
}

export function Note({ title, children, open = false }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="research-note" open={open}><summary>{title}<span aria-hidden="true" className="expand-mark" /></summary><div className="note-body">{children}</div></details>
}

export function PreviewBadge() {
  return <span className="preview-badge">Illustrative Data — UI Preview</span>
}

export function MetricHelp({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return <span className="metric-help"><button className="help-button" type="button" aria-label={`Explain ${title}`} popoverTarget={id}>?</button>
    <span id={id} popover="auto" role="note" aria-labelledby={`${id}-title`} className="metric-popover glass"><strong id={`${id}-title`}>{title}</strong><span className="popover-copy">{children}</span><button type="button" className="text-button" popoverTarget={id} popoverTargetAction="hide">Dismiss explanation</button></span>
  </span>
}

export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return <div className="empty-state"><span className="empty-symbol" aria-hidden="true">∅</span><strong>{title}</strong><p>{children}</p></div>
}
