import { useEffect, useState } from 'react'
import { Icon, Toggle, Segmented } from './ui.jsx'
import { gooseOn, winterOn } from './Home.jsx'
import { isWinter } from './Winter.jsx'

export const DEFAULT_SETTINGS = { auto: true, dark: false, accent: 'velvet', header: 'color', density: 'comfortable', text: 'standard', seasonal: true, sounds: true, chime: true }

const ACCENTS = [
  ['velvet', 'Pink', '#ff5c93'],
  ['burgundy', 'Burgundy', '#8c1c3a'],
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
          <Toggle checked={gooseOn(settings)} onChange={(v) => setSettings({ ...settings, gooseMode: v ? 'on' : 'off' })} label="Show the goose" />
        </div>
        <div className="row">
          <span className="label"><span className="tile teal"><Icon name="snow" /></span>Seasonal decorations</span>
          <Toggle checked={winterOn(settings) || (!isWinter() && settings.seasonal !== false)} onChange={set('seasonal')} label="Seasonal decorations" />
        </div>
      </div>
      <p className="group-note">{isWinter()
        ? 'Roll snowballs by dragging along the snowdrift, fling them to throw, and stack three for a snowman. Drag the plow to clear the snow. Turn the goose on and he gets a Santa hat.'
        : 'Tap the goose for a look, or pick him up and drag him around. Seasonal decorations show up in December.'}</p>

      <h3 className="group-label">Sound</h3>
      <div className="group">
        <div className="row">
          <span className="label"><span className="tile red"><Icon name="sound" /></span>Sound effects</span>
          <Toggle checked={settings.sounds !== false} onChange={set('sounds')} label="Sound effects" />
        </div>
        <div className="row">
          <span className="label"><span className="tile orange"><Icon name="bell" /></span>Segment alerts</span>
          <Toggle checked={settings.chime !== false} onChange={set('chime')} label="Segment alerts" />
        </div>
      </div>
      <p className="group-note">Sound effects: the goose, snowballs, glass and snowplow. Segment alerts chime and vibrate when a practice segment's time is up. The metronome always plays.</p>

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
