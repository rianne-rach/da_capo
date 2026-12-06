import { Icon } from './ui.jsx'
import { eventLabel } from './Plans.jsx'
import Goose from './Goose.jsx'
import Winter, { isWinter } from './Winter.jsx'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Decorations default on at Christmas; the goose defaults on the rest of the
// year. Either can be switched on or off in Settings.
export const winterOn = (settings) => settings.seasonal !== false && isWinter()
export const gooseOn = (settings) => (settings.gooseMode ? settings.gooseMode === 'on' : !isWinter())

export default function Home({ plans, settings, onPractice }) {
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const only = plans.length === 1 ? plans[0] : null
  const sub = !plans.length ? 'Build a quick session' : only ? [only.name, eventLabel(only)].filter(Boolean).join(' · ') : `Choose from ${plans.length} plans`

  return (
    <>
      {winterOn(settings) && !still() && <Winter />}
      {gooseOn(settings) && <Goose hat={winterOn(settings)} sound={settings.gooseSounds !== false} />}
      <div className="home">
        <p className="greet">{greeting}</p>
        <button className="practice-btn" onClick={onPractice}>
          <Icon name="play" />
          <span>Practice</span>
        </button>
        <p className="home-sub">{sub}</p>
      </div>
    </>
  )
}
