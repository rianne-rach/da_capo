import { Icon } from './ui.jsx'
import { eventLabel } from './Plans.jsx'
import Goose from './Goose.jsx'
import Winter, { isWinter } from './Winter.jsx'

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Home({ plans, settings, onPractice }) {
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const only = plans.length === 1 ? plans[0] : null
  const sub = !plans.length ? 'Build a quick session' : only ? [only.name, eventLabel(only)].filter(Boolean).join(' · ') : `Choose from ${plans.length} plans`

  return (
    <>
      {settings.seasonal !== false && isWinter() && !still() && <Winter />}
      {settings.goose !== false && <Goose />}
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
