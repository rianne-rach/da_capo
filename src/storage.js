import { useEffect, useState } from 'react'

// useState that is saved to localStorage, so data survives a page refresh.
// Wrapped in try/catch because some browsers block storage.
export function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem('practice-room:' + key)
      return raw ? JSON.parse(raw) : initial
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem('practice-room:' + key, JSON.stringify(value))
    } catch {
      /* storage unavailable: keep working in memory */
    }
  }, [key, value])
  return [value, setValue]
}

export const uid = () => Math.random().toString(36).slice(2, 9)

// Local calendar day as YYYY-MM-DD (not UTC).
export function dayKey(ts) {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
