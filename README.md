# Practice Room — Music Practice Assistant

A React web app that helps music students plan practice sessions and track their progress.

## Run it

```bash
npm install
npm run dev      # opens at http://localhost:5173
npm run build    # one self-contained file in dist/index.html
```

## Features

- **Home**: one Practice button, plus a 3-D blue goose (three.js; long S-neck, ink legs) who walks, swims, pecks, honks, dives into puddles and plays peek-a-boo behind the Practice button. Tap him and he turns to look at you; pick him up and he flaps and squawks. In December the home screen gets snow instead (the goose can join in a Santa hat): snow settles on the Practice button and spills into a drift, you can roll snowballs, throw them (at the lights, or the goose), stack three into a snowman, and drag the snowplow around.
- **My plans**: tailored long-term plans. Pick instrument, level, minutes per day, pieces from your repertoire and an optional event date. Each day the app generates a timed session (warm-up, piece blocks, support, review), rotating pieces and moving from learning to polishing (4 weeks out) to performance (final week)
- **Quick session**: the one-off plan builder (instrument, level, goal, time)
- **Session timer**: counts down each segment and logs the session when you finish; it keeps running while you visit other pages. When a segment ends it chimes, vibrates (on phones that support it) and shows what's next
- **Metronome**: bottom sheet from the header icon; woodblock tick, ±4 bpm, tap tempo, beats per bar with accented downbeat. Keeps playing while the sheet is closed
- **Repertoire tracker** and **Progress dashboard** (weekly goal, 7-day chart, streak, time by goal, history)
- **Settings**: dark mode (or match system), colour themes, header style, spacing, text size, goose and seasonal decorations on/off, sound effects on/off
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
    Goose.jsx       the home-screen goose: a three.js model with spring-driven poses and faces
    Winter.jsx      December snow scene: drift, snowballs, snowmen, plow, lights
    Session.jsx     timer ring and segment list
    QuickSession.jsx  one-off plan builder
    Plans.jsx       long-term plans: list, form, plan chooser
    Metronome.jsx   metronome controls
    Repertoire.jsx  repertoire tracker
    Progress.jsx    dashboard
    Settings.jsx    appearance settings
  session.js        running-session state (timer)
  sfx.js            synthesized goose calls and snow/glass sounds
  scene.js          lets snowballs find the goose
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
