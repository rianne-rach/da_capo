import { INSTRUMENTS, LEVELS, GOALS } from '../engine/templates.js'
import { getRecommender } from '../engine/recommend.js'

// One-off session: the original "build my plan" form.
export default function QuickSession({ profile, setProfile, repertoire, sessions, onStart }) {
  const set = (k) => (e) => setProfile({ ...profile, [k]: k === 'minutes' ? Number(e.target.value) : e.target.value })

  function build(e) {
    e.preventDefault()
    onStart(getRecommender()(profile, { repertoire, sessions }))
  }

  return (
    <form onSubmit={build}>
      <p className="lede">Pick what you want to work on today. The plan uses your repertoire and recent practice to decide what to focus on.</p>
      <div className="group">
        <label className="row">
          <span>Instrument</span>
          <select value={profile.instrument} onChange={set('instrument')}>
            {Object.entries(INSTRUMENTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label className="row">
          <span>Level</span>
          <select value={profile.level} onChange={set('level')}>
            {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label className="row">
          <span>Main goal</span>
          <select value={profile.goal} onChange={set('goal')}>
            {Object.entries(GOALS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </label>
        <label className="row stacked">
          <span>Time available <b>{profile.minutes} min</b></span>
          <input type="range" min="5" max="90" step="5" value={profile.minutes} onChange={set('minutes')} />
        </label>
      </div>
      <button className="primary wide form-submit" type="submit">Build my plan</button>
    </form>
  )
}
