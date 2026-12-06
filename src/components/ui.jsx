import { useEffect, useRef } from 'react'

// Small shared pieces: icons, iOS-style switch and segmented control,
// and the sliding layers (side menu and bottom sheet).

const PATHS = {
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  home: <path d="M4 11l8-7 8 7v8.5a1.5 1.5 0 0 1-1.5 1.5H15v-6H9v6H5.5A1.5 1.5 0 0 1 4 19.5z" />,
  play: <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" className="solid" />,
  bolt: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  notes: <><path d="M9 18V5.5l11-2V16" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
  chart: <path d="M5 20V11M12 20V4M19 20v-6" />,
  metronome: <path d="M9.5 3h5l4.5 18H5zM12 16l5.5-9.5M7.5 16h9" />,
  sliders: <><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></>,
  chevron: <path d="M9 6l6 6-6 6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  auto: <><circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" className="solid" /></>,
  goose: <path d="M7 20c-2-3-1-7 3-8l2-.5c1.5-.5 2-2 1.5-3.5L13 6c-.5-1.5.5-3 2-3 1.2 0 2 .8 2.2 1.8L20 5.5l-2.6 1.2.6 3.3c.6 3.5-1 7-4.5 8.5L11 20z" />,
  bell: <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0" />,
  sound: <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />,
  snow: <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M9.5 4.5 12 7l2.5-2.5M9.5 19.5 12 17l2.5 2.5" />,
}

export function Icon({ name }) {
  return <svg viewBox="0 0 24 24" className="icon" aria-hidden="true">{PATHS[name]}</svg>
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className="switch" onClick={() => onChange(!checked)}>
      <span />
    </button>
  )
}

export function Segmented({ value, options, onChange, label }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button type="button" key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

// Shared behaviour for the menu and sheets: Escape closes, focus moves to the
// panel on open, and the layer is inert (not focusable) while closed.
function Layer({ open, onClose, className, children }) {
  const panel = useRef(null)
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    if (!open) return
    panel.current?.focus({ preventScroll: true })
    const onKey = (e) => e.key === 'Escape' && close.current()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <div className={'layer' + (open ? ' open' : '')} inert={!open}>
      <div className="backdrop" onClick={onClose} />
      <div ref={panel} className={className} role="dialog" aria-modal="true" tabIndex={-1}>{children}</div>
    </div>
  )
}

export function Sheet({ open, onClose, title, children }) {
  return (
    <Layer open={open} onClose={onClose} className="sheet">
      <div className="grabber" />
      <div className="sheet-head">
        <h2>{title}</h2>
        <button className="icon-btn close" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      </div>
      {children}
    </Layer>
  )
}

export function Drawer({ open, onClose, items, current, onPick }) {
  return (
    <Layer open={open} onClose={onClose} className="drawer">
      <div className="drawer-head">
        <span>Practice Room</span>
        <button className="icon-btn" onClick={onClose} aria-label="Close menu"><Icon name="close" /></button>
      </div>
      <nav aria-label="Pages">
        {items.map((it) => (
          <button key={it.id} className={'nav-item' + (current === it.id ? ' on' : '')} aria-current={current === it.id ? 'page' : undefined} onClick={() => onPick(it.id)}>
            <Icon name={it.icon} />
            {it.label}
            {it.badge && <span className="badge">{it.badge}</span>}
          </button>
        ))}
      </nav>
    </Layer>
  )
}
