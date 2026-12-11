/* ==========================================================================
   audio.js — Murad's Island: music and sound effects
   Everything is generated with the Web Audio API; there are no audio files.

   Signal path:
     music layers → fade-in → music level ─┐
     effects → limiter → effects level ────┴→ master → gate → speakers
   The gate fades to silence before the context is suspended (mute, hidden
   tab, journal), so pausing never clicks.
   ========================================================================== */
(function () {
  "use strict";

  const Island = (window.Island = window.Island || {});
  const AudioCtx = window.AudioContext || window.webkitAudioContext;

  // ---------- Levels ----------
  const MASTER = 0.15;
  const MUSIC = 0.6;        // both are multiplied by MASTER
  const MUSIC_QUIET = 0.35; // after the ending
  const EFFECTS = 0.75;     // after the limiter, so a little above the music
  const FADE_IN = 2;        // s, when the music first starts
  const STORAGE_KEY = "island-muted";

  // ---------- The tune ----------
  // C major pentatonic (C D E G A), 95 BPM, 8 bars of 8 eighth notes.
  // Melody: a note name starts a note, "-" holds it, "." is a rest.
  // The two passes alternate, so the loop only repeats every 16 bars.
  const EIGHTH = 60 / 95 / 2;
  const STEPS = 64;
  const LOOK_AHEAD = 0.2; // s of notes scheduled in advance
  const POLL = 25;        // ms between look-ahead checks

  const MELODY = [
    [
      "E5 -  G5 -  A5 G5 -  E5",
      "D5 -  E5 -  C5 -  -  . ",
      "E5 -  G5 -  A5 -  C6 - ",
      "A5 G5 -  E5 D5 -  -  . ",
      "E5 -  G5 -  A5 G5 -  E5",
      "C6 -  A5 -  G5 -  E5 - ",
      "D5 E5 -  G5 -  E5 D5 - ",
      "C5 -  -  -  .  .  G4 A4",
    ],
    [
      "E5 -  G5 -  A5 G5 E5 G5",
      "D5 -  E5 G5 C5 -  -  . ",
      "E5 -  G5 -  A5 -  C6 - ",
      "D6 -  C6 A5 G5 -  -  . ",
      "A5 -  C6 -  A5 G5 -  E5",
      "G5 -  E5 -  D5 E5 C5 - ",
      "D5 -  G5 -  A5 -  G5 E5",
      "C5 -  -  -  .  .  .  . ",
    ],
  ];

  // One chord per half bar: [bass, bass alternate, arpeggio notes low to high]
  const CHORDS = {
    C: ["C3", "G2", ["C4", "E4", "G4", "C5"]],
    Am: ["A2", "E3", ["A3", "C4", "E4", "A4"]],
    Em: ["E3", "G2", ["E4", "G4", "A4", "D5"]],
    G: ["G2", "D3", ["G3", "D4", "G4", "A4"]],
    D: ["D3", "A2", ["D4", "G4", "A4", "D5"]],
  };
  const HARMONY = "C C Am Am Em Em G G C C Am Am D G C G".split(" ");

  // Which arpeggio note plays on each eighth of a bar, per pass
  const ARPEGGIO = [
    [0, 1, 2, 1, 3, 2, 1, 2],
    [0, 2, 1, 3, 2, 1, 3, 1],
  ];

  function freq(name) {
    const semitone = { C: 0, D: 2, E: 4, G: 7, A: 9 }[name[0]];
    const midi = 12 * (Number(name[1]) + 1) + semitone;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  // SCORE[pass][step] = the notes that start on that eighth
  const SCORE = MELODY.map((bars, pass) => {
    const slots = bars.join(" ").trim().split(/\s+/);
    return Array.from({ length: STEPS }, (_, step) => {
      const inBar = step % 8;
      const half = Math.floor(step / 4);
      const [bass, alternate, tones] = CHORDS[HARMONY[half]];
      const newChord = HARMONY[half] !== HARMONY[half - 1];
      const notes = [];

      if (slots[step] !== "-" && slots[step] !== ".") {
        let length = 1;
        while (slots[step + length] === "-") length++;
        notes.push({ layer: "melody", freq: freq(slots[step]), length });
      }
      if (inBar === 0) notes.push({ layer: "bass", freq: freq(bass), length: 3 });
      if (inBar === 3) notes.push({ layer: "bass", freq: freq(bass), length: 1 });
      if (inBar === 4) notes.push({ layer: "bass", freq: freq(newChord ? bass : alternate), length: 3 });
      notes.push({ layer: "arp", freq: freq(tones[ARPEGGIO[pass][inBar]]), length: 1 });
      if (inBar % 2 === 1) notes.push({ layer: "hat", accent: inBar === 3 || inBar === 7 });
      return notes;
    });
  });

  // ---------- Saved mute choice ----------
  function loadMuted(fallback) {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === null ? fallback : saved === "1";
    } catch (err) {
      return fallback; // storage blocked
    }
  }

  function saveMuted(muted) {
    try {
      localStorage.setItem(STORAGE_KEY, muted ? "1" : "0");
    } catch (err) {
      // storage blocked: the choice just lasts until the page closes
    }
  }

  // ---------- Audio ----------
  // startMuted: used when no choice is saved (reduced motion).
  // onMuteChange(muted): called on every change and once on creation.
  function create({ startMuted, onMuteChange }) {
    let muted = loadMuted(startMuted);
    let started = false;  // "Click to play" pressed
    let paused = false;   // tab hidden or journal open
    let audible = false;  // the context is (being) played
    let musicLevel = MUSIC;
    let ctx = null;
    let out = null;       // the nodes built in build()
    let suspendTimer = 0;

    // ---------- Nodes ----------
    function gainNode(value, target) {
      const node = ctx.createGain();
      node.gain.value = value;
      node.connect(target);
      return node;
    }

    function filterNode(type, frequency, target) {
      const node = ctx.createBiquadFilter();
      node.type = type;
      node.frequency.value = frequency;
      node.Q.value = 0.5;
      node.connect(target);
      return node;
    }

    function build() {
      ctx = new AudioCtx();
      const gate = gainNode(0, ctx.destination);
      const master = gainNode(MASTER, gate);

      const music = gainNode(musicLevel, master);
      const fade = gainNode(0, music);

      const effects = gainNode(EFFECTS, master);
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.12;
      limiter.connect(effects);

      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

      out = {
        gate,
        music,
        noise,
        layers: {
          bass: gainNode(0.5, fade),
          melody: filterNode("lowpass", 1700, gainNode(0.2, fade)),
          arp: filterNode("lowpass", 1100, gainNode(0.1, fade)),
          hat: filterNode("highpass", 7000, gainNode(0.09, fade)),
        },
        effects: limiter,
        bright: filterNode("lowpass", 3200, limiter), // square-wave effects
        thud: filterNode("lowpass", 420, limiter),    // footsteps
      };

      const t = ctx.currentTime;
      fade.gain.setValueAtTime(0, t);
      fade.gain.linearRampToValueAtTime(1, t + FADE_IN);
      nextTime = t + 0.1;
    }

    // ---------- Voices ----------
    // Every note starts and ends at zero volume, so none of them click.
    function envelope(target, at, length, { peak, attack = 0.01, sustain = 1, decay = 0.1, release = 0.03 }) {
      const node = gainNode(0, target);
      node.gain.setValueAtTime(0, at);
      node.gain.linearRampToValueAtTime(peak, at + attack);
      node.gain.setTargetAtTime(peak * sustain, at + attack, decay);
      node.gain.setTargetAtTime(0, at + length, release);
      return { node, end: at + length + release * 8 };
    }

    function play(source, env) {
      source.connect(env.node);
      source.stop(env.end);
      source.onended = () => env.node.disconnect();
    }

    function tone(target, type, frequency, at, length, shape) {
      const env = envelope(target, at, length, shape);
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = frequency;
      if (shape.slideTo) {
        osc.frequency.setValueAtTime(frequency, at);
        osc.frequency.exponentialRampToValueAtTime(shape.slideTo, at + length);
      }
      osc.start(at);
      play(osc, env);
    }

    function hiss(target, at, length, shape) {
      const env = envelope(target, at, length, shape);
      const source = ctx.createBufferSource();
      source.buffer = out.noise;
      source.start(at, Math.random() * 0.5);
      play(source, env);
    }

    // ---------- Music: look-ahead scheduler ----------
    // The timer only decides when to look; the notes themselves are placed
    // on the audio clock, so a late timer can't shift the beat.
    let step = 0;
    let pass = 0;
    let nextTime = 0;
    let pollTimer = 0;

    function playStep(at) {
      SCORE[pass][step].forEach((note) => {
        const layer = out.layers[note.layer];
        const length = (note.length || 0) * EIGHTH;
        if (note.layer === "melody") {
          tone(layer, "square", note.freq, at, length * 0.88, { peak: 1, attack: 0.015, sustain: 0.55, decay: 0.14, release: 0.04 });
        } else if (note.layer === "bass") {
          tone(layer, "triangle", note.freq, at, length * 0.9, { peak: 1, attack: 0.015, sustain: 0.65, decay: 0.2, release: 0.04 });
        } else if (note.layer === "arp") {
          tone(layer, "square", note.freq, at, length * 0.6, { peak: 1, attack: 0.01, sustain: 0.2, decay: 0.07, release: 0.05 });
        } else {
          hiss(layer, at, 0.03, { peak: note.accent ? 1 : 0.6, attack: 0.003, sustain: 0.3, decay: 0.02, release: 0.015 });
        }
      });
    }

    function schedule() {
      const now = ctx.currentTime;
      while (nextTime < now + LOOK_AHEAD) {
        if (nextTime > now) playStep(nextTime); // a missed beat is skipped, not bunched up
        nextTime += EIGHTH;
        step++;
        if (step === STEPS) {
          step = 0;
          pass = (pass + 1) % SCORE.length;
        }
      }
    }

    // ---------- Play / pause ----------
    function refresh() {
      const want = Boolean(AudioCtx) && started && !muted && !paused;
      if (want === audible) return;
      if (want && !ctx) build();
      audible = want;
      clearTimeout(suspendTimer);
      clearInterval(pollTimer);
      out.gate.gain.setTargetAtTime(want ? 1 : 0, ctx.currentTime, 0.02);
      if (want) {
        ctx.resume().catch(() => {});
        schedule();
        pollTimer = setInterval(schedule, POLL);
      } else {
        suspendTimer = setTimeout(() => ctx.suspend().catch(() => {}), 150);
      }
    }

    // Some phones keep audio asleep after switching apps until the next tap
    document.addEventListener("pointerdown", () => {
      if (audible && ctx.state !== "running") ctx.resume().catch(() => {});
    });

    function setMusicLevel(level, at, seconds) {
      musicLevel = level;
      if (ctx) out.music.gain.setTargetAtTime(level, at, seconds);
    }

    // ---------- Effects ----------
    let lastTick = 0;
    let leftFoot = false;

    const EFFECT = {
      gem(t) {
        ["E5", "G5", "C6", "E6"].forEach((n, i) => {
          tone(out.bright, "square", freq(n), t + i * 0.06, i === 3 ? 0.16 : 0.06, { peak: 0.22, attack: 0.006, sustain: 0.4, decay: 0.08, release: 0.04 });
        });
      },

      blip(t) {
        tone(out.effects, "triangle", 520, t, 0.08, { peak: 0.4, attack: 0.008, sustain: 0.3, decay: 0.04, release: 0.02, slideTo: 780 });
      },

      tick(t) {
        if (t - lastTick < 0.04) return;
        lastTick = t;
        tone(out.effects, "triangle", 880 + Math.random() * 90, t, 0.012, { peak: 0.07, attack: 0.003, release: 0.006 });
      },

      place(t) {
        ["G5", "C6", "E6"].forEach((n, i) => {
          tone(out.effects, "triangle", freq(n), t + i * 0.11, 0.2, { peak: 0.38, attack: 0.008, sustain: 0.25, decay: 0.12, release: 0.09 });
        });
      },

      step(t) {
        leftFoot = !leftFoot;
        hiss(out.thud, t, 0.04, { peak: leftFoot ? 0.65 : 0.52, attack: 0.006, sustain: 0.2, decay: 0.02, release: 0.02 });
      },

      // Waits for the last "place visited" chime to finish
      fanfare(t) {
        const at = t + 0.5;
        const lead = [["C5", 0, 0.13], ["E5", 0.15, 0.13], ["D5", 0.3, 0.13], ["G5", 0.45, 0.24], ["A5", 0.75, 0.13], ["C6", 0.9, 0.8]];
        lead.forEach(([n, offset, length]) => {
          tone(out.bright, "square", freq(n), at + offset, length, { peak: 0.2, attack: 0.01, sustain: 0.7, decay: 0.2, release: 0.07 });
        });
        [["C3", 0, 0.4], ["G3", 0.45, 0.4], ["C3", 0.9, 0.8], ["E5", 0.9, 0.8], ["G5", 0.9, 0.8]].forEach(([n, offset, length]) => {
          tone(out.effects, "triangle", freq(n), at + offset, length, { peak: 0.2, attack: 0.012, sustain: 0.7, decay: 0.2, release: 0.08 });
        });
      },
    };

    const audio = {
      get muted() {
        return muted;
      },

      // Call from a click or key press: browsers block audio otherwise
      start() {
        started = true;
        refresh();
      },

      setPaused(value) {
        paused = value;
        refresh();
      },

      toggleMute() {
        muted = !muted;
        saveMuted(muted);
        refresh();
        onMuteChange(muted);
      },

      play(name) {
        if (audible) EFFECT[name](ctx.currentTime + 0.01);
      },

      // All six places visited: fanfare over ducked music, then quiet music
      ending() {
        audio.play("fanfare");
        const t = ctx ? ctx.currentTime : 0;
        setMusicLevel(MUSIC * 0.2, t + 0.1, 0.12);
        setMusicLevel(MUSIC_QUIET, t + 2.5, 0.6);
      },

      // "Play again": music back to its normal level
      restart() {
        if (ctx) out.music.gain.cancelScheduledValues(ctx.currentTime);
        setMusicLevel(MUSIC, ctx ? ctx.currentTime : 0, 0.3);
      },
    };

    onMuteChange(muted);
    return audio;
  }

  Island.Audio = { create, supported: Boolean(AudioCtx) };
})();
