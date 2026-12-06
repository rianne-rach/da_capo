import { useEffect, useState } from 'react'
import { Icon, Toggle, Segmented } from './ui.jsx'

export const DEFAULT_SETTINGS = { auto: true, dark: false, accent: 'velvet', header: 'color', density: 'comfortable', text: 'standard', goose: true, seasonal: true }

const ACCENTS = [
  ['velvet', 'Velvet', '#c2335a'],
  ['ocean', 'Ocean', '#1a73d9'],
  ['forest', 'Forest', '#2f8f4e'],
  ['lavender', 'Lavender', '#8a5cd6'],
  ['sunset', 'Sunset', '#e0702a'],
  ['graphite', 'Graphite', '#636366'],
]

function useSystemDark() {
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = (e) => setDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return dark
}

// Writes the settings onto <html> as data attributes; App.css does the rest.
export function useApplySettings(s) {
  const systemDark = useSystemDark()
  useEffect(() => {
    const r = document.documentElement.dataset
    r.theme = (s.auto ? systemDark : s.dark) ? 'dark' : 'light'
    r.accent = s.accent
    r.header = s.header
    r.density = s.density
    r.text = s.text
  }, [s, systemDark])
}

export default function Settings({ settings, setSettings, onReset }) {
  const systemDark = useSystemDark()
  const dark = settings.auto ? systemDark : settings.dark
  const set = (k) => (v) => setSettings({ ...settings, [k]: v })

  return (
    <div className="settings">
      <h3 className="group-label">Appearance</h3>
      <div className="group">
        <div className="row">
          <span className="label"><span className="tile indigo"><Icon name="moon" /></span>Dark Mode</span>
          <Toggle checked={dark} onChange={(v) => setSettings({ ...settings, auto: false, dark: v })} label="Dark mode" />
        </div>
        <div className="row">
          <span className="label"><span className="tile gray"><Icon name="auto" /></span>Match system</span>
          <Toggle checked={settings.auto} onChange={(v) => setSettings({ ...settings, auto: v, dark })} label="Match system appearance" />
        </div>
      </div>

      <h3 className="group-label">Home screen</h3>
      <div className="group">
        <div className="row">
          <span className="label"><span className="tile orange"><Icon name="goose" /></span>Goose</span>
          <Toggle checked={settings.goose !== false} onChange={set('goose')} label="Show the goose" />
        </div>
        <div className="row">
          <span className="label"><span className="tile teal"><Icon name="snow" /></span>Seasonal decorations</span>
          <Toggle checked={settings.seasonal !== false} onChange={set('seasonal')} label="Seasonal decorations" />
        </div>
      </div>
      <p className="group-note">Drag the goose around or tap him to honk. In December it snows; tap the snowdrift to call the plow.</p>

      <h3 className="group-label">Color</h3>
      <div className="group">
        <div className="swatches" role="radiogroup" aria-label="Color theme">
          {ACCENTS.map(([k, label, color]) => (
            <button key={k} role="radio" aria-checked={settings.accent === k} className={'swatch' + (settings.accent === k ? ' on' : '')} onClick={() => set('accent')(k)}>
              <span className="dot" style={{ background: color }} />
              {label}
            </button>
          ))}
        </div>
      </div>

      <h3 className="group-label">Layout</h3>
      <div className="group">
        <div className="row">
          <span>Header</span>
          <Segmented label="Header style" value={settings.header} onChange={set('header')} options={[['color', 'Color'], ['minimal', 'Minimal']]} />
        </div>
        <div className="row">
          <span>Spacing</span>
          <Segmented label="Spacing" value={settings.density} onChange={set('density')} options={[['comfortable', 'Roomy'], ['compact', 'Compact']]} />
        </div>
        <div className="row">
          <span>Text size</span>
          <Segmented label="Text size" value={settings.text} onChange={set('text')} options={[['standard', 'Standard'], ['large', 'Large']]} />
        </div>
      </div>

      <h3 className="group-label">Data</h3>
      <div className="group">
        <button className="row" onClick={() => onReset(true)}>Reset to sample data</button>
        <button className="row danger" onClick={() => window.confirm('Delete all pieces, plans and sessions?') && onReset(false)}>Clear all data</button>
      </div>
      <p className="group-note">The app opens with sample data. Everything you enter is saved in this browser only.</p>
    </div>
  )
}
