# Practice Room — Music Practice Assistant

A React web app that helps music students plan practice sessions and track their progress.

## Run it

```bash
npm install
npm run dev      # opens at http://localhost:5173
npm run build    # one self-contained file in dist/index.html
```

## Features

- **Home**: one Practice button, plus a goose who wanders the screen (drag him, tap him to honk; he pecks, honks, and pops out of puddles). In December it snows, the drift builds up until a snowplow clears it (tap the drift to call it), and lights hang along the top. With one plan it starts today's session; with several it asks which plan; with none it opens Quick session
- **My plans**: tailored long-term plans. Pick instrument, level, minutes per day, pieces from your repertoire and an optional event date. Each day the app generates a timed session (warm-up, piece blocks, support, review), rotating pieces and moving from learning to polishing (4 weeks out) to performance (final week)
- **Quick session**: the one-off plan builder (instrument, level, goal, time)
- **Session timer**: counts down each segment and logs the session when you finish; it keeps running while you visit other pages
- **Metronome**: bottom sheet from the header icon; woodblock tick, ±4 bpm, tap tempo, beats per bar with accented downbeat. Keeps playing while the sheet is closed
- **Repertoire tracker** and **Progress dashboard** (weekly goal, 7-day chart, streak, time by goal, history)
- **Settings**: dark mode (or match system), colour themes, header style, spacing, text size, goose and seasonal decorations on/off
- Data is saved in the browser with localStorage

## Project structure

```
src/
  engine/
    templates.js    practice activities as plain data (instruments, levels, goals, plan stages)
    recommend.js    rule-based recommenders: generatePlan (quick session) and generateDailyPlan (long-term plans)
  components/
    ui.jsx          icons, iOS switch, segmented control, side menu, bottom sheet
    Home.jsx        Practice button
    Goose.jsx       the home-screen goose
    Winter.jsx      December snow, snowplow and lights
    Session.jsx     timer ring and segment list
    QuickSession.jsx  one-off plan builder
    Plans.jsx       long-term plans: list, form, plan chooser
    Metronome.jsx   metronome controls
    Repertoire.jsx  repertoire tracker
    Progress.jsx    dashboard
    Settings.jsx    appearance settings
  session.js        running-session state (timer)
  metronome.js      Web Audio metronome engine
  storage.js        localStorage hook and date helpers
  sampleData.js     sample data the app opens with
  App.jsx           page shell, menu and shared state
```

## Recommendation architecture: rules vs. AI

The UI only ever calls `generatePlan(profile, { repertoire, sessions })` or
`generateDailyPlan(plan, { repertoire })`, which both return `{ title, segments, reasons }`. The current version uses rules:

- splits time into warm-up / focus / support / review (drops support for sessions of 10 minutes or less)
- adjusts tempo advice by level
- names the piece that has gone longest without practice
- adds a technique block if technique hasn't been practiced in 3+ days

Each plan includes a "Why this plan?" list explaining which rules fired.

A real AI version (e.g. a local model through Ollama) would just need to return the same shape.
