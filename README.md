# Practice Room — Music Practice Assistant

A React web app that helps music students plan practice sessions and track their progress.

## Run it

```bash
npm install
npm run dev      # opens at http://localhost:5173
npm run build    # one self-contained file in dist/index.html
```

## Features

- **Practice plan builder**: choose instrument, level, goal and time to get a step-by-step plan
- **Session timer**: counts down each segment and logs the session when you finish
- **Metronome**: tempo slider with ±4 bpm steps, tap tempo, beats per bar with an accented downbeat
- **Long-term plans**: build a multi-week plan with a weekly schedule (days, minutes, focus) and milestones. Logged sessions count toward it automatically; each plan shows a calendar of kept and missed days, completion rate, streak, and accountability notes (missed sessions, falling behind, overdue milestones). The Practice tab shows what today's plan calls for.
- **Repertoire tracker**: pieces with status (learning / polishing / performance-ready) and when you last practiced them
- **Progress dashboard**: weekly goal meter, 7-day chart, streak, time by goal, session history
- Data is saved in the browser with localStorage

## Project structure

```
src/
  engine/
    templates.js    practice activities as plain data (instruments, levels, goals)
    recommend.js    rule-based recommender; getRecommender() is where an AI model could be swapped in
    planTracker.js  long-term plan progress, worked out from logged sessions
  components/
    Practice.jsx    plan builder + timer
    Metronome.jsx   Web Audio metronome
    Plans.jsx       long-term plans: schedule form, calendar, milestones
    Repertoire.jsx  repertoire tracker
    Progress.jsx    dashboard
  storage.js        localStorage hook and date helpers
  sampleData.js     sample data the app opens with
  App.jsx           tabs and shared state
```

## Recommendation architecture: rules vs. AI

The UI only ever calls `generatePlan(profile, { repertoire, sessions })`, which returns
`{ title, segments, reasons }`. The current version uses rules:

- splits time into warm-up / focus / support / review (drops support for sessions of 10 minutes or less)
- adjusts tempo advice by level
- names the piece that has gone longest without practice
- adds a technique block if technique hasn't been practiced in 3+ days

Each plan includes a "Why this plan?" list explaining which rules fired.

A real AI version (e.g. a local model through Ollama) would just need to return the same shape.
