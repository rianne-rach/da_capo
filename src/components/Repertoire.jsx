import { useState } from 'react'
import { uid } from '../storage.js'

const STATUS = { learning: 'Learning', polishing: 'Polishing', ready: 'Performance-ready' }
const ago = (ts) => {
  if (!ts) return 'Never'
  const d = Math.floor((Date.now() - ts) / 86400000)
  return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`
}

export default function Repertoire({ repertoire, setRepertoire }) {
  const [title, setTitle] = useState('')
  const [composer, setComposer] = useState('')
  const [filter, setFilter] = useState('all')

  function add(e) {
    e.preventDefault()
    if (!title.trim()) return
    setRepertoire([...repertoire, { id: uid(), title: title.trim(), composer: composer.trim(), status: 'learning', lastPracticed: null }])
    setTitle('')
    setComposer('')
  }
  const update = (id, patch) => setRepertoire(repertoire.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  const remove = (id) => setRepertoire(repertoire.filter((p) => p.id !== id))

  const shown = filter === 'all' ? repertoire : repertoire.filter((p) => p.status === filter)

  return (
    <div className="card">
      <form className="addrow" onSubmit={add}>
        <input placeholder="Piece title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Piece title" />
        <input placeholder="Composer" value={composer} onChange={(e) => setComposer(e.target.value)} aria-label="Composer" />
        <button className="primary" type="submit">Add piece</button>
      </form>

      <div className="chips" role="group" aria-label="Filter by status">
        {['all', ...Object.keys(STATUS)].map((k) => (
          <button key={k} className={filter === k ? 'chip on' : 'chip'} onClick={() => setFilter(k)}>
            {k !== 'all' && <span className={'dot ' + k} />}
            {k === 'all' ? `All (${repertoire.length})` : `${STATUS[k]} (${repertoire.filter((p) => p.status === k).length})`}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="empty">No pieces here yet. Add one above.</p>
      ) : (
        <ul className="pieces">
          {shown.map((p) => (
            <li key={p.id}>
              <div className="piece-info">
                <strong>{p.title}</strong>
                <span>{p.composer || 'Unknown composer'} · last practiced {ago(p.lastPracticed).toLowerCase()}</span>
              </div>
              <select value={p.status} onChange={(e) => update(p.id, { status: e.target.value })} aria-label={`Status of ${p.title}`} className={'status ' + p.status}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button className="ghost" onClick={() => remove(p.id)} aria-label={`Remove ${p.title}`}>Remove</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
