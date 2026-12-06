// Practice templates used by the rule-based recommendation engine.
// Everything here is plain data, so it is easy to add instruments or goals
// without touching the engine logic.

export const INSTRUMENTS = {
  piano: { label: 'Piano', warmup: 'Play a scale and its arpeggio hands together, slowly and evenly' },
  voice: { label: 'Voice', warmup: 'Lip trills and sirens through your range, then five-note scales on "ah"' },
  guitar: { label: 'Guitar', warmup: 'Chromatic finger exercise (1-2-3-4) up and down the neck with a metronome' },
  violin: { label: 'Violin', warmup: 'Long, slow open-string bows, then a one-octave scale with a steady tone' },
  winds: { label: 'Wind / brass', warmup: 'Long tones on a comfortable note, then lip slurs or a slow scale' },
  other: { label: 'Other', warmup: 'Slow scales or a simple familiar tune to wake up your hands and ears' },
}

export const LEVELS = {
  beginner: { label: 'Beginner', tempo: 'very slowly (about half your target tempo)' },
  intermediate: { label: 'Intermediate', tempo: 'at a controlled tempo (about 75% of performance speed)' },
  advanced: { label: 'Advanced', tempo: 'near performance tempo, slowing down only where it breaks' },
}

// Each goal has a main "focus" activity and a "support" activity.
// {tempo} and {piece} are filled in by the engine.
export const GOALS = {
  sightreading: {
    label: 'Sight-reading',
    focus: 'Pick a short, unfamiliar passage. Scan the key, time signature and rhythms first, then play it {tempo} without stopping.',
    support: 'Clap or tap the rhythm of a new excerpt before playing it.',
  },
  technique: {
    label: 'Technique',
    focus: 'Work scales and exercises {tempo} with a metronome. Raise the tempo by 4 bpm only after three clean repetitions.',
    support: 'Isolate one awkward shift, finger pattern or breath and repeat it in short loops.',
  },
  repertoire: {
    label: 'Learning a piece',
    focus: 'Work on {piece} in small sections: two to four measures at a time, {tempo}, then connect the sections.',
    support: 'Play through the section you learned last time to keep it fresh.',
  },
  ear: {
    label: 'Ear training',
    focus: 'Play a short melody by ear: listen, sing it back, then find it on your instrument.',
    support: 'Identify intervals or chord qualities from a recording or app.',
  },
  rhythm: {
    label: 'Rhythm & timing',
    focus: 'Play your material {tempo} with the metronome on beats 2 and 4 only, then on beat 1 only.',
    support: 'Count out loud while playing a tricky rhythmic passage.',
  },
  performance: {
    label: 'Performance prep',
    focus: 'Perform {piece} from start to finish without stopping, as if for an audience. Record it if you can.',
    support: 'Listen back to your recording and mark the two spots that need the most work.',
  },
}

export const REVIEW = 'Repeat the hardest spot from today three times, then write one sentence about what to work on next time.'

// Long-term plans: what to do with a piece at each stage of preparation.
// With an event date the stage comes from how close the event is; without
// one it comes from the piece's repertoire status.
export const PHASES = {
  learning: {
    label: 'Learning',
    focus: 'Work on {piece} in small sections: two to four measures at a time, {tempo}, then connect the sections.',
    support: 'Scales and exercises {tempo} with the metronome. Raise the tempo by 4 bpm only after three clean repetitions.',
  },
  polishing: {
    label: 'Polishing',
    focus: 'Play {piece} in long sections, close to performance tempo. When something breaks, fix that spot slowly three times, then carry on.',
    support: 'Loop the two hardest passages from today: slowly first, then at tempo.',
  },
  performance: {
    label: 'Performance',
    focus: 'Perform {piece} start to finish without stopping, as if for an audience. Record it if you can.',
    support: 'Listen back to your recording, or run the piece in your head away from the instrument, and note one thing to fix.',
  },
}

export const STATUS_PHASE = { learning: 'learning', polishing: 'polishing', ready: 'performance' }
