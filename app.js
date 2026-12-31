(() => {
  'use strict';

  const studio = document.getElementById('studio');
  const ambientCanvas = document.getElementById('ambientCanvas');
  const ambientCtx = ambientCanvas.getContext('2d');
  const dialCanvas = document.getElementById('dialCanvas');
  const dialCtx = dialCanvas.getContext('2d');

  const radioDeck = document.getElementById('radioDeck');
  const scaleViewport = document.getElementById('scaleViewport');
  const freqReadout = document.getElementById('freqReadout');
  const stereoLamp = document.getElementById('stereoLamp');
  const stationBox = document.getElementById('stationBox');
  const stationName = document.getElementById('stationName');
  const stationQuote = document.getElementById('stationQuote');
  const tuningKnob = document.getElementById('tuningKnob');
  const knobWrap = document.getElementById('knobWrap');
  const stepDownBtn = document.getElementById('stepDownBtn');
  const stepUpBtn = document.getElementById('stepUpBtn');
  const autoTuneBtn = document.getElementById('autoTuneBtn');
  const soundToggle = document.getElementById('soundToggle');
  const broadcastReveal = document.getElementById('broadcastReveal');
  const saveCardBtn = document.getElementById('saveCardBtn');
  const shareBtn = document.getElementById('shareBtn');
  const retuneBtn = document.getElementById('retuneBtn');
  const toastEl = document.getElementById('toast');
  const signalBars = Array.from(document.querySelectorAll('#signalBars span'));
  const eqSpans = Array.from(document.querySelectorAll('#eqBars span'));
  const vuNeedle = document.getElementById('vuNeedle');
  const tubeGlow = document.getElementById('tubeGlow');
  const onAirLabel = document.getElementById('onAirLabel');
  const onAirClock = document.getElementById('onAirClock');
  const rdsBulletin = document.getElementById('rdsBulletin');
  const rdsTag = document.getElementById('rdsTag');
  const rdsCounter = document.getElementById('rdsCounter');
  const rdsNextLabel = document.getElementById('rdsNextLabel');
  const rdsText = document.getElementById('rdsText');
  const rdsProgressFill = document.getElementById('rdsProgressFill');

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // =========================================================================
  // 0. BOLETÍN DE ÚLTIMA HORA EN 20.27 FM (SINCRONIZADO AL SEGUNDO CON LA MÚSICA)
  // =========================================================================
  const BULLETIN_ITEMS = [
    {
      tag: 'EL TIEMPO',
      text: 'Cielos despejados de preocupaciones, brisa de buenas noticias y salud e ilusión todo el 2027.',
      weight: 1.15,
    },
    {
      tag: 'TRANSPORTES',
      text: 'El AVE Cataluña–Valencia–Vélez-Blanco ya tiene fecha. Agosto, para llegar a tiempo a la procesión del Cristo de la Yedra. La vuelta, cuando acabe la verbena.',
      weight: 1.65,
    },
    {
      tag: 'ÚLTIMA HORA',
      text: 'Cuba Libre: el cóctel más solicitado de Nochevieja.',
      weight: 0.80,
    },
    {
      tag: 'SOCIEDAD',
      text: 'Un año más, los que ya no están son recordados con cariño, mientras los que siguen aquí mantienen viva su mejor herencia: una familia unida alrededor de la misma mesa.',
      weight: 1.80,
    },
  ];
  const TOTAL_BULLETIN_WEIGHT = BULLETIN_ITEMS.reduce((acc, it) => acc + it.weight, 0);
  const DEFAULT_TRACK_SECONDS = 40.8; // Duración exacta de musica.mp3

  // Calcula ventanas exactas [start, end] proporcionales a la duración real del audio (0..duration sin desfase)
  function getBulletinSlotForTime(trackTime, trackDur) {
    const dur = Math.max(10, trackDur || DEFAULT_TRACK_SECONDS);
    const t = ((trackTime % dur) + dur) % dur;
    let cursor = 0;
    for (let i = 0; i < BULLETIN_ITEMS.length; i++) {
      const span = (BULLETIN_ITEMS[i].weight / TOTAL_BULLETIN_WEIGHT) * dur;
      const end = i === BULLETIN_ITEMS.length - 1 ? dur : cursor + span;
      if (t < end || i === BULLETIN_ITEMS.length - 1) {
        return {
          index: i,
          progress: Math.max(0, Math.min(1, (t - cursor) / Math.max(0.1, end - cursor))),
        };
      }
      cursor = end;
    }
    return { index: 0, progress: 0 };
  }

  function getBulletinStartOffset(index, trackDur) {
    const dur = Math.max(10, trackDur || DEFAULT_TRACK_SECONDS);
    let cursor = 0;
    const target = ((index % BULLETIN_ITEMS.length) + BULLETIN_ITEMS.length) % BULLETIN_ITEMS.length;
    for (let i = 0; i < target; i++) {
      cursor += (BULLETIN_ITEMS[i].weight / TOTAL_BULLETIN_WEIGHT) * dur;
    }
    return cursor;
  }

  // =========================================================================
  // 1. EMISORAS DEL DIAL (GUIÑOS DE 2026 + SEÑAL 20.27 FM + HUEVO DE PASCUA)
  // =========================================================================
  const MIN_FREQ = 19.80;
  const MAX_FREQ = 20.40;
  const TARGET_FREQ = 20.27;
  const LOCK_TOLERANCE = 0.018;

  const STATIONS = [
    {
      freq: 19.92,
      tol: 0.025,
      name: '19.92 FM · OFICINA SUR',
      quote: '«Reuniones de 2026 que pudieron ser un correo.»',
    },
    {
      freq: 20.02,
      tol: 0.025,
      name: '20.02 FM · PROPÓSITOS FM',
      quote: '«El gimnasio en febrero: silencio absoluto.»',
    },
    {
      freq: 20.11,
      tol: 0.025,
      name: '20.11 FM · ALARMA 07:00',
      quote: '«Cinco minutitos más (edición extendida).»',
    },
    {
      freq: 20.19,
      tol: 0.025,
      name: '20.19 FM · ÚLTIMO TRAMO',
      quote: '«Casi estás… deja el ruido de 2026 atrás.»',
    },
    {
      freq: 20.27,
      tol: LOCK_TOLERANCE,
      name: '20.27 FM · EN DIRECTO',
      quote: '¡Señal perfecta! Estrenando 2027…',
      isTarget: true,
    },
    {
      freq: 20.34,
      tol: 0.024,
      name: '20.34 FM · SPOILER DE 2028',
      quote: '«Tranquilo… primero disfruta de 2027.»',
      isSecret: true,
    },
  ];

  // =========================================================================
  // 2. AUDIO HI-FI: ESTÁTICA MUY SUAVE AL SINTONIZAR + "MARCHA RADETZKY" EN 20.27
  // =========================================================================
  class RadioAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.reverb = null;
      this.staticGain = null;
      this.enabled = true;
      this.songRunning = false;
      this.timer = null;
      this.stepCursor = 0;
      this.loopStartTime = 0;

      // Notas afinadas en Re Mayor (tonalidad original de la Marcha Radetzky, Op. 228)
      const N = {
        D2: 73.42, E2: 82.41, F2s: 92.50, G2: 98.00, A2: 110.00, B2: 123.47,
        C3s: 138.59, D3: 146.83, E3: 164.81, F3s: 185.00, G3: 196.00, G3s: 207.65, A3: 220.00, B3: 246.94,
        C4s: 277.18, D4: 293.66, E4: 329.63, F4: 349.23, F4s: 369.99, G4: 392.00, G4s: 415.30, A4: 440.00, A4s: 466.16, B4: 493.88,
        C5s: 554.37, D5: 587.33, E5: 659.25, F5s: 739.99,
      };

      // Partitura exacta de la Marcha Radetzky (Intro fanfarria + Tema A completo en Re Mayor)
      // Tiempo en "unidades" (1 unidad = 1 corchea rápida de 0.265s → marcha viva ~113 BPM)
      // Melodía: [inicio, duración, frecuencia, volumen]
      this.melody = [
        // --- INTRO FANFARRIA (compases 1-8) ---
        [0.0, 0.42, N.D5, 0.095],
        [0.5, 0.42, N.D5, 0.09],
        [1.0, 0.55, N.D5, 0.105],
        [2.0, 0.42, N.D5, 0.095],
        [2.5, 0.42, N.D5, 0.09],
        [3.0, 0.55, N.D5, 0.105],
        [4.0, 0.65, N.F5s, 0.105],
        [5.0, 0.65, N.E5, 0.10],
        [6.0, 1.15, N.D5, 0.105],
        [7.5, 0.42, N.C5s, 0.09],
        [8.0, 0.45, N.B4, 0.095],
        [8.5, 0.45, N.A4s, 0.09],
        [9.0, 0.42, N.B4, 0.095],
        [9.5, 0.42, N.C5s, 0.095],
        [10.0, 0.65, N.D5, 0.10],
        [11.0, 0.65, N.E5, 0.105],
        [12.0, 1.25, N.A4, 0.105],

        // --- TEMA A: PRIMERA FRASE (el icónico ritmo de palmas) ---
        [14.85, 0.14, N.G4, 0.06],
        [15.0, 0.32, N.F4s, 0.095],
        [15.5, 0.32, N.F4, 0.088],
        [16.0, 0.42, N.F4s, 0.102],

        [16.85, 0.14, N.G4, 0.06],
        [17.0, 0.32, N.F4s, 0.095],
        [17.5, 0.32, N.F4, 0.088],
        [18.0, 0.42, N.F4s, 0.102],

        [18.85, 0.14, N.G4, 0.06],
        [19.0, 0.32, N.F4s, 0.095],
        [19.5, 0.32, N.F4, 0.088],
        [20.0, 0.45, N.F4s, 0.102],
        [21.0, 0.45, N.E4, 0.095],
        [22.0, 0.45, N.D4, 0.098],

        [22.85, 0.14, N.G4, 0.06],
        [23.0, 0.32, N.F4s, 0.095],
        [23.5, 0.32, N.F4, 0.088],
        [24.0, 0.42, N.F4s, 0.102],

        [24.85, 0.14, N.G4, 0.06],
        [25.0, 0.32, N.F4s, 0.095],
        [25.5, 0.32, N.F4, 0.088],
        [26.0, 0.42, N.F4s, 0.102],

        [26.85, 0.14, N.G4, 0.06],
        [27.0, 0.32, N.F4s, 0.095],
        [27.5, 0.32, N.F4, 0.088],
        [28.0, 0.45, N.F4s, 0.102],
        [29.0, 0.48, N.B4, 0.102],
        [30.0, 0.55, N.A4, 0.102],

        // --- RESPUESTA A7 → D → E7 → A ---
        [31.0, 0.38, N.A4, 0.095],
        [31.5, 0.38, N.F4s, 0.09],
        [32.0, 0.48, N.G4, 0.098],
        [33.0, 0.48, N.B4, 0.10],
        [34.0, 0.55, N.A4, 0.102],
        [35.0, 0.38, N.A4, 0.095],
        [35.5, 0.38, N.E4, 0.09],
        [36.0, 0.48, N.F4s, 0.098],
        [37.0, 0.48, N.B4, 0.10],
        [38.0, 0.55, N.A4, 0.102],
        [39.0, 0.38, N.A4, 0.095],
        [39.5, 0.38, N.F4s, 0.09],
        [40.0, 0.55, N.E4, 0.096],
        [41.0, 0.95, N.C5s, 0.106],
        [42.0, 0.55, N.D4, 0.095],
        [43.0, 0.95, N.B4, 0.104],
        [44.0, 0.52, N.E4, 0.095],
        [45.0, 0.45, N.A4, 0.10],
        [45.5, 0.42, N.G4s, 0.092],
        [46.0, 0.42, N.A4, 0.098],
        [46.5, 0.42, N.B4, 0.098],
        [47.0, 0.42, N.A4, 0.096],
        [47.5, 0.42, N.G4, 0.092],

        // --- TEMA A: SEGUNDA FRASE + GRAN CIERRE TRIUNFAL ---
        [48.0, 0.42, N.F4s, 0.102],
        [48.85, 0.14, N.G4, 0.06],
        [49.0, 0.32, N.F4s, 0.095],
        [49.5, 0.32, N.F4, 0.088],
        [50.0, 0.42, N.F4s, 0.102],

        [50.85, 0.14, N.G4, 0.06],
        [51.0, 0.32, N.F4s, 0.095],
        [51.5, 0.32, N.F4, 0.088],
        [52.0, 0.45, N.F4s, 0.102],
        [53.0, 0.45, N.E4, 0.095],
        [54.0, 0.45, N.D4, 0.098],

        [54.85, 0.14, N.G4, 0.06],
        [55.0, 0.32, N.F4s, 0.095],
        [55.5, 0.32, N.F4, 0.088],
        [56.0, 0.42, N.F4s, 0.102],

        [56.85, 0.14, N.G4, 0.06],
        [57.0, 0.32, N.F4s, 0.095],
        [57.5, 0.32, N.F4, 0.088],
        [58.0, 0.42, N.F4s, 0.102],

        [58.85, 0.14, N.G4, 0.06],
        [59.0, 0.32, N.F4s, 0.095],
        [59.5, 0.32, N.F4, 0.088],
        [60.0, 0.45, N.F4s, 0.102],
        [61.0, 0.48, N.B4, 0.102],
        [62.0, 0.55, N.A4, 0.104],

        [63.0, 0.42, N.A4, 0.098],
        [63.5, 0.42, N.F4s, 0.095],
        [64.0, 0.48, N.G4s, 0.10],
        [65.0, 0.58, N.F5s, 0.112],
        [66.0, 1.85, N.E5, 0.112],
        [69.0, 0.48, N.E5, 0.106],
        [70.0, 1.85, N.D5, 0.112],
        [72.0, 1.35, N.C5s, 0.108],
        [73.5, 0.45, N.B4, 0.10],
        [74.0, 0.42, N.A4, 0.098],
        [74.5, 0.42, N.G4, 0.096],
        [75.0, 0.42, N.F4s, 0.096],
        [75.5, 0.42, N.E4, 0.094],
        [76.0, 0.72, N.D4, 0.11],
        [77.0, 0.72, N.D4, 0.11],
        [78.0, 1.35, N.D4, 0.115],
      ];

      // Acompañamiento vienés ("oom-pah" alegre) alineado compás a compás con la melodía
      const D = { bass: N.D2, chord: [N.D3, N.F3s, N.A3] };
      const A7 = { bass: N.A2, chord: [N.C3s, N.G3, N.A3] };
      const Bm = { bass: N.B2, chord: [N.D3, N.F3s, N.B3] };
      const E7 = { bass: N.E2, chord: [N.D3, N.G3s, N.B3] };
      const A = { bass: N.A2, chord: [N.C3s, N.E3, N.A3] };
      const G = { bass: N.G2, chord: [N.D3, N.G3, N.B3] };

      // Mapa de armonía por cada 2 unidades (cada compás de 2/4)
      const barChords = [
        D, D, D, D, Bm, Bm, A, A,               // Intro (0..15)
        D, D, D, D, D, D, D, D,                 // Frase 1 (16..31)
        A7, A7, D, D, E7, E7, A, A7,            // Respuesta (32..47)
        D, D, D, D, D, D, D, D,                 // Frase 2 (48..63)
        E7, A, A, D, A7, A7, D, D,              // Gran cierre (64..79)
      ];

      this.accompaniment = [];
      barChords.forEach((harm, barIdx) => {
        const t = barIdx * 2;
        // Tiempo fuerte: bajo + pulso suave de marcha
        this.accompaniment.push({ t, type: 'bass', freq: harm.bass, beatPulse: barIdx >= 8 });
        // Contratiempo: acorde corto orquestal ("pah")
        this.accompaniment.push({ t: t + 1, type: 'chord', freqs: harm.chord });
      });

      this.unitSec = 0.27; // Tempo alegre y elegante de concierto de Año Nuevo
      this.loopUnits = 82; // Pequeño respiro antes de volver a sonar
      this.scheduledMelIdx = 0;
      this.scheduledAccIdx = 0;

      // Analizador en tiempo real para el ecualizador y el vúmetro
      this.analyser = null;
      this.freqData = null;

      // Soporte automático para archivo externo opcional "musica.mp3"
      this.customAudio = null;
      this.customMp3Ready = false;
      this.customMp3Unlocked = false;
      this.customSourceConnected = false;
      this.mp3FadeTimer = null;
      this.onSongEnded = null;
      this.probeCustomMp3();
    }

    probeCustomMp3() {
      try {
        const el = new Audio();
        el.preload = 'auto';
        el.loop = false;
        el.playsInline = true;
        if (window.location.protocol !== 'file:') {
          el.crossOrigin = 'anonymous';
        }
        el.addEventListener('canplay', () => {
          this.customMp3Ready = true;
        }, { once: true });
        el.addEventListener('loadedmetadata', () => {
          this.customMp3Ready = true;
        }, { once: true });
        el.addEventListener('ended', () => {
          this.songRunning = false;
          if (typeof this.onSongEnded === 'function') {
            this.onSongEnded();
          }
        });
        el.addEventListener('error', () => {
          this.customMp3Ready = false;
        }, { once: true });
        el.src = 'musica.mp3?v=4';
        this.customAudio = el;
      } catch (_) {
        this.customMp3Ready = false;
      }
    }

    unlockCustomAudio() {
      if (this.customMp3Unlocked || !this.customAudio || !this.customMp3Ready || this.songRunning) return;
      this.customMp3Unlocked = true;
      try {
        this.customAudio.muted = true;
        const p = this.customAudio.play();
        if (p && p.then) {
          p.then(() => {
            if (!this.songRunning) {
              this.customAudio.pause();
              this.customAudio.currentTime = 0;
            }
            this.customAudio.muted = false;
          }).catch(() => {
            this.customAudio.muted = false;
            this.customMp3Unlocked = false;
          });
        } else {
          this.customAudio.pause();
          this.customAudio.currentTime = 0;
          this.customAudio.muted = false;
        }
      } catch (_) {
        this.customAudio.muted = false;
      }
    }

    createReverb(ctx) {
      const sr = ctx.sampleRate;
      const len = Math.floor(sr * 2.1);
      const buf = ctx.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < len; i++) {
          const decay = Math.pow(1 - i / len, 3.0);
          const n = (Math.random() * 2 - 1) * decay;
          lp = lp * 0.72 + n * 0.28;
          d[i] = lp * 0.45;
        }
      }
      const conv = ctx.createConvolver();
      conv.buffer = buf;
      return conv;
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();

        this.master = this.ctx.createGain();
        this.master.gain.setValueAtTime(0.84, this.ctx.currentTime);

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 64;
        this.analyser.smoothingTimeConstant = 0.78;
        this.freqData = new Uint8Array(this.analyser.frequencyBinCount);

        this.master.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);

        // Bus independiente para la música (así se detiene limpiamente al volver al dial sin cortar la estática)
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.setValueAtTime(1, this.ctx.currentTime);
        this.musicBus.connect(this.master);

        this.reverb = this.createReverb(this.ctx);
        const wet = this.ctx.createGain();
        wet.gain.setValueAtTime(0.28, this.ctx.currentTime);
        this.reverb.connect(wet);
        wet.connect(this.musicBus);

        // Estática FM analógica realista (ruido de banda + brillo agudo + barrido de portadora al sintonizar)
        const noiseLen = this.ctx.sampleRate * 2;
        const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
        const out = noiseBuf.getChannelData(0);
        let b0 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < noiseLen; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.996 * b0 + white * 0.04;
          b1 = 0.982 * b1 + white * 0.045;
          b2 = 0.945 * b2 + white * 0.065;
          // Pequeños chasquidos suaves propios de radio analógica
          const crackle = Math.random() > 0.9985 ? (Math.random() * 2 - 1) * 0.75 : 0;
          out[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14 + crackle) * 0.58));
        }
        this.noiseBuf = noiseBuf;

        const noiseSrc = this.ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf;
        noiseSrc.loop = true;

        this.staticFilter = this.ctx.createBiquadFilter();
        this.staticFilter.type = 'bandpass';
        this.staticFilter.frequency.setValueAtTime(1450, this.ctx.currentTime);
        this.staticFilter.Q.setValueAtTime(0.65, this.ctx.currentTime);

        this.staticHigh = this.ctx.createBiquadFilter();
        this.staticHigh.type = 'highshelf';
        this.staticHigh.frequency.setValueAtTime(2800, this.ctx.currentTime);
        this.staticHigh.gain.setValueAtTime(4.5, this.ctx.currentTime);

        this.staticGain = this.ctx.createGain();
        this.staticGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);

        noiseSrc.connect(this.staticFilter);
        this.staticFilter.connect(this.staticHigh);
        this.staticHigh.connect(this.staticGain);
        this.staticGain.connect(this.master);
        noiseSrc.start();

        // Oscilador sutil de portadora (silbido heterodino clásico al rozar una emisora)
        this.carrierOsc = this.ctx.createOscillator();
        this.carrierOsc.type = 'sine';
        this.carrierOsc.frequency.setValueAtTime(900, this.ctx.currentTime);
        this.carrierGain = this.ctx.createGain();
        this.carrierGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        this.carrierOsc.connect(this.carrierGain);
        this.carrierGain.connect(this.master);
        this.carrierOsc.start();
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.unlockCustomAudio();
      return this.ctx;
    }

    // Actualiza la estática real de FM y el silbido sutil de portadora según frecuencia y movimiento
    updateTuningNoise(freq, isMoving, nearestDist) {
      if (!this.ctx || !this.staticGain || !this.enabled) return;
      const now = this.ctx.currentTime;

      // Nivel de estática: claramente audible al girar el dial, más suave al posarse en una emisora, cero en 20.27 FM
      const distTarget = Math.abs(freq - TARGET_FREQ);
      let targetStatic = 0.0001;
      if (distTarget > 0.014) {
        if (isMoving) {
          targetStatic = nearestDist < 0.022 ? 0.055 : 0.135;
        } else {
          targetStatic = nearestDist < 0.024 ? 0.012 : 0.032;
        }
      }
      this.staticGain.gain.setTargetAtTime(targetStatic, now, isMoving ? 0.045 : 0.12);

      // El timbre de la estática varía ligeramente a lo largo del dial (como un sintonizador real)
      if (this.staticFilter) {
        const norm = (freq - MIN_FREQ) / (MAX_FREQ - MIN_FREQ);
        const filterHz = 980 + norm * 1450 + (isMoving ? Math.sin(freq * 110) * 260 : 0);
        this.staticFilter.frequency.setTargetAtTime(Math.max(600, filterHz), now, 0.05);
      }

      // Silbido sutil de portadora al rozar el borde de una emisora mientras giras
      if (this.carrierOsc && this.carrierGain) {
        if (isMoving && nearestDist > 0.006 && nearestDist < 0.048) {
          const whistleHz = 360 + (nearestDist / 0.048) * 1650;
          const whistleVol = (1 - Math.abs(nearestDist - 0.024) / 0.024) * 0.016;
          this.carrierOsc.frequency.setTargetAtTime(whistleHz, now, 0.03);
          this.carrierGain.gain.setTargetAtTime(Math.max(0.0001, whistleVol), now, 0.035);
        } else {
          this.carrierGain.gain.setTargetAtTime(0.0001, now, 0.05);
        }
      }
    }

    setStaticLevel(level) {
      if (!this.ctx || !this.staticGain || !this.enabled) return;
      const now = this.ctx.currentTime;
      const target = Math.max(0.0001, Math.min(0.16, level));
      this.staticGain.gain.setTargetAtTime(target, now, 0.07);
      if (target <= 0.001 && this.carrierGain) {
        this.carrierGain.gain.setTargetAtTime(0.0001, now, 0.05);
      }
    }

    // Breve clic mecánico limpio de enganche ("squelch") al clavar 20.27 FM
    playLockClick() {
      if (!this.ctx || !this.master || !this.enabled || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1800, now);
      bp.Q.setValueAtTime(2.0, now);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.07, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.master);
      src.start(now, 0.1, 0.07);
    }

    // Voz principal cálida y brillante (piano de concierto + toque de cuerdas/metales suaves)
    playLead(freq, when, dur, vol) {
      if (!this.ctx || !this.master) return;
      const d = Math.max(0.11, dur);

      const o1 = this.ctx.createOscillator();
      const o2 = this.ctx.createOscillator();
      const o3 = this.ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(freq, when);
      o2.type = 'sawtooth';
      o2.frequency.setValueAtTime(freq * 1.0016, when);
      o3.type = 'sine';
      o3.frequency.setValueAtTime(freq * 2, when);

      const g1 = this.ctx.createGain(); g1.gain.setValueAtTime(0.62, when);
      const g2 = this.ctx.createGain(); g2.gain.setValueAtTime(0.2, when);
      const g3 = this.ctx.createGain(); g3.gain.setValueAtTime(0.14, when);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, when);
      lp.frequency.exponentialRampToValueAtTime(950, when + d + 0.12);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(vol, when + 0.014);
      env.gain.exponentialRampToValueAtTime(vol * 0.55, when + d * 0.65);
      env.gain.exponentialRampToValueAtTime(0.0001, when + d + 0.14);

      o1.connect(g1); g1.connect(lp);
      o2.connect(g2); g2.connect(lp);
      o3.connect(g3); g3.connect(lp);
      lp.connect(env);
      env.connect(this.musicBus);
      if (this.reverb) env.connect(this.reverb);

      o1.start(when); o2.start(when); o3.start(when);
      const stopAt = when + d + 0.18;
      o1.stop(stopAt); o2.stop(stopAt); o3.stop(stopAt);
    }

    // Bajo de marcha tipo contrabajo/timbal suave
    playBass(freq, when, withPulse) {
      if (!this.ctx || !this.master) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, when);

      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, when);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, when);
      env.gain.linearRampToValueAtTime(0.09, when + 0.016);
      env.gain.exponentialRampToValueAtTime(0.0001, when + 0.24);

      osc.connect(lp);
      lp.connect(env);
      env.connect(this.musicBus);
      if (this.reverb) env.connect(this.reverb);

      osc.start(when);
      osc.stop(when + 0.27);

      // Sutil pulso rítmico tipo caja/palma muy discreta de sala de conciertos
      if (withPulse && this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400, when);
        bp.Q.setValueAtTime(1.2, when);

        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, when);
        g.gain.linearRampToValueAtTime(0.018, when + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, when + 0.085);

        src.connect(bp);
        bp.connect(g);
        g.connect(this.musicBus);
        if (this.reverb) g.connect(this.reverb);

        src.start(when, Math.random() * 0.8, 0.1);
      }
    }

    // Acorde corto en contratiempo ("pah")
    playChord(freqs, when) {
      if (!this.ctx || !this.master) return;
      freqs.forEach((f) => {
        const osc = this.ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, when);

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1150, when);

        const env = this.ctx.createGain();
        env.gain.setValueAtTime(0.0001, when);
        env.gain.linearRampToValueAtTime(0.028, when + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, when + 0.17);

        osc.connect(lp);
        lp.connect(env);
        env.connect(this.musicBus);
        if (this.reverb) env.connect(this.reverb);

        osc.start(when);
        osc.stop(when + 0.2);
      });
    }

    startSong() {
      const ctx = this.ensure();
      if (!ctx || this.songRunning) return;
      this.setStaticLevel(0.0001);
      this.songRunning = true;

      // Si existe "musica.mp3" en la carpeta, lo reproducimos con entrada suave (fade-in)
      if (this.customMp3Ready && this.customAudio) {
        if (window.location.protocol !== 'file:' && !this.customSourceConnected) {
          try {
            const mediaSrc = this.ctx.createMediaElementSource(this.customAudio);
            mediaSrc.connect(this.musicBus);
            this.customSourceConnected = true;
          } catch (_) {}
        }
        if (this.musicBus) {
          const now = ctx.currentTime;
          this.musicBus.gain.cancelScheduledValues(now);
          this.musicBus.gain.setValueAtTime(1, now);
        }
        this.customAudio.muted = false;
        this.customAudio.currentTime = 0;
        this.customAudio.volume = 0;
        const playPromise = this.customAudio.play();
        if (playPromise && playPromise.catch) {
          playPromise.catch(() => {
            this.customMp3Ready = false;
            this.songRunning = false;
            this.startSong();
          });
        }
        clearInterval(this.mp3FadeTimer);
        this.mp3FadeTimer = setInterval(() => {
          if (!this.songRunning || !this.enabled || !this.customAudio) {
            clearInterval(this.mp3FadeTimer);
            return;
          }
          this.customAudio.volume = Math.min(0.88, this.customAudio.volume + 0.08);
          if (this.customAudio.volume >= 0.88) clearInterval(this.mp3FadeTimer);
        }, 50);
        return;
      }

      if (this.musicBus) {
        const now = ctx.currentTime;
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setValueAtTime(0.0001, now);
        this.musicBus.gain.linearRampToValueAtTime(1, now + 0.22);
      }
      this.loopStartTime = ctx.currentTime + 0.12;
      this.scheduledMelIdx = 0;
      this.scheduledAccIdx = 0;

      const tick = () => {
        if (!this.songRunning || !this.enabled || !this.ctx) return;
        const horizon = this.ctx.currentTime + 0.42;

        // Programar melodía
        while (this.scheduledMelIdx < this.melody.length) {
          const [startU, durU, freq, vol] = this.melody[this.scheduledMelIdx];
          const when = this.loopStartTime + startU * this.unitSec;
          if (when > horizon) break;
          this.playLead(freq, when, durU * this.unitSec, vol);
          this.scheduledMelIdx++;
        }

        // Programar acompañamiento oom-pah
        while (this.scheduledAccIdx < this.accompaniment.length) {
          const ev = this.accompaniment[this.scheduledAccIdx];
          const when = this.loopStartTime + ev.t * this.unitSec;
          if (when > horizon) break;
          if (ev.type === 'bass') {
            this.playBass(ev.freq, when, ev.beatPulse);
          } else {
            this.playChord(ev.freqs, when);
          }
          this.scheduledAccIdx++;
        }

        // Cuando termina el bucle completo, reinicia suavemente
        const loopEnd = this.loopStartTime + this.loopUnits * this.unitSec;
        if (this.ctx.currentTime + 0.35 >= loopEnd) {
          this.loopStartTime = loopEnd;
          this.scheduledMelIdx = 0;
          this.scheduledAccIdx = 0;
        }
      };

      tick();
      this.timer = setInterval(tick, 90);
    }

    stopSong() {
      this.songRunning = false;
      if (this.timer) {
        clearInterval(this.timer);
        this.timer = null;
      }
      clearInterval(this.mp3FadeTimer);
      if (this.customAudio) {
        try {
          this.customAudio.pause();
          this.customAudio.currentTime = 0;
        } catch (_) {}
      }
      if (this.ctx && this.musicBus) {
        const now = this.ctx.currentTime;
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setTargetAtTime(0.0001, now, 0.05);
      }
    }

    getTrackDuration() {
      if (this.customMp3Ready && this.customAudio && Number.isFinite(this.customAudio.duration) && this.customAudio.duration > 5) {
        return this.customAudio.duration;
      }
      return DEFAULT_TRACK_SECONDS;
    }

    getTrackCurrentTime() {
      if (this.customMp3Ready && this.customAudio && !this.customAudio.paused) {
        return this.customAudio.currentTime || 0;
      }
      return null;
    }

    getAudioLevels(barCount) {
      if (!this.enabled || !this.songRunning) {
        return { energy: 0, bars: new Array(barCount).fill(0) };
      }
      if (this.analyser && this.freqData && !(this.customMp3Ready && !this.customSourceConnected)) {
        this.analyser.getByteFrequencyData(this.freqData);
        let sum = 0;
        const bars = [];
        const usable = Math.min(24, this.freqData.length);
        for (let i = 0; i < barCount; i++) {
          const idx = Math.floor((i / barCount) * usable);
          const v = this.freqData[idx] / 255;
          bars.push(v);
          sum += v;
        }
        return { energy: sum / barCount, bars };
      }
      // Fallback rítmico suave si se reproduce MP3 local en modo file://
      const t = performance.now() / 1000;
      const bars = [];
      let sum = 0;
      for (let i = 0; i < barCount; i++) {
        const v = 0.25 + 0.55 * Math.abs(Math.sin(t * 4.4 + i * 0.58));
        bars.push(v);
        sum += v;
      }
      return { energy: sum / barCount, bars };
    }

    stopAll() {
      this.stopSong();
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.0001, now, 0.08);
      }
    }

    resumeIfLocked(isLocked) {
      const ctx = this.ensure();
      if (!ctx) return;
      if (this.master) {
        const now = ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setTargetAtTime(0.84, now, 0.08);
      }
      if (isLocked) {
        this.startSong();
      }
    }
  }

  const audio = new RadioAudio();

  // =========================================================================
  // 3. ESTADO DEL SINTONIZADOR Y FÍSICA SUAVE
  // =========================================================================
  const state = {
    w: window.innerWidth,
    h: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    dialW: 300,
    dialH: 76,
    time: 0,

    freq: 19.88,
    targetFreq: 19.88,
    knobAngle: -90,
    locked: false,
    lockingIn: false,
    autoTuning: false,
    lockTimer: 0,
    lastHapticStep: 0,
    vuAngle: -42,

    // Interacción táctil
    scaleDrag: { active: false, id: null, lastX: 0 },
    knobDrag: { active: false, id: null, lastAngle: 0, lastX: 0 },

    // Ondas/partículas cálidas, notas musicales y fuegos artificiales al desbloquear 20.27
    motes: [],
    sparks: [],
    shockwaves: [],
    notes: [],
    rockets: [],
    nextNoteAt: 0,
    nextFireworkAt: 0,

    // Emisión en directo + boletín RDS sincronizado con currentTime real de musica.mp3
    onAirSeconds: 0,
    broadcastEnded: false,
    bulletinIdx: 0,
    bulletinOffsetSec: 0,
    bulletinSwitching: false,
  };

  function initAmbient() {
    const count = state.w < 540 ? 28 : 48;
    state.motes = Array.from({ length: count }, () => ({
      x: Math.random() * state.w,
      y: Math.random() * state.h,
      r: 0.8 + Math.random() * 2.2,
      vy: -8 - Math.random() * 18,
      vx: (Math.random() - 0.5) * 10,
      alpha: 0.12 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  function resize() {
    const vv = window.visualViewport;
    state.w = vv ? Math.round(vv.width) : window.innerWidth;
    state.h = vv ? Math.round(vv.height) : window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    ambientCanvas.width = Math.round(state.w * state.dpr);
    ambientCanvas.height = Math.round(state.h * state.dpr);
    ambientCanvas.style.width = `${state.w}px`;
    ambientCanvas.style.height = `${state.h}px`;

    const rect = scaleViewport.getBoundingClientRect();
    state.dialW = Math.max(200, Math.round(rect.width));
    state.dialH = Math.max(48, Math.round(rect.height));
    dialCanvas.width = Math.round(state.dialW * state.dpr);
    dialCanvas.height = Math.round(state.dialH * state.dpr);

    initAmbient();
  }

  function clampFreq(f) {
    return Math.max(MIN_FREQ, Math.min(MAX_FREQ, f));
  }

  function getNearestStationDist(freq) {
    let minD = 99;
    for (let i = 0; i < STATIONS.length; i++) {
      const d = Math.abs(freq - STATIONS[i].freq);
      if (d < minD) minD = d;
    }
    return minD;
  }

  function nudgeFreq(delta) {
    if (state.locked || state.lockingIn) return;
    audio.ensure();
    state.autoTuning = false;
    state.targetFreq = clampFreq(state.targetFreq + delta);
    state.lastMoveAt = state.time;

    // Ruido FM analógico realista y barrido de portadora al girar el dial
    audio.updateTuningNoise(state.targetFreq, true, getNearestStationDist(state.targetFreq));

    // Vibración háptica muy suave cada 0.05 FM en móvil
    const step = Math.round(state.targetFreq * 20);
    if (step !== state.lastHapticStep) {
      state.lastHapticStep = step;
      if (navigator.vibrate) {
        try { navigator.vibrate(5); } catch (_) {}
      }
    }
  }

  // =========================================================================
  // 4. ACTUALIZACIÓN DE UI DE EMISORAS Y BLOQUEO EN 20.27 FM
  // =========================================================================
  function getActiveStation(freq) {
    for (let i = 0; i < STATIONS.length; i++) {
      if (Math.abs(freq - STATIONS[i].freq) <= STATIONS[i].tol) {
        return STATIONS[i];
      }
    }
    return null;
  }

  function updateTunerUI() {
    const f = state.freq;
    freqReadout.innerHTML = `${f.toFixed(2)} <small>FM</small>`;
    scaleViewport.setAttribute('aria-valuenow', f.toFixed(2));

    // Rotación de la rueda analógica sincronizada con la frecuencia
    const norm = (f - MIN_FREQ) / (MAX_FREQ - MIN_FREQ);
    state.knobAngle = -140 + norm * 280;
    tuningKnob.style.transform = `rotate(${state.knobAngle.toFixed(1)}deg)`;

    // Intensidad de señal respecto a 20.27 FM
    const distToTarget = Math.abs(f - TARGET_FREQ);
    const closeness = Math.max(0, 1 - distToTarget / 0.36);
    const litCount = state.locked ? 5 : Math.max(1, Math.min(5, Math.round(closeness * 5)));
    signalBars.forEach((bar, i) => {
      bar.classList.toggle('lit', i < litCount);
    });

    const st = getActiveStation(f);
    stereoLamp.classList.remove('is-lit', 'is-station');

    if (tubeGlow) {
      tubeGlow.style.opacity = (0.18 + closeness * 0.65).toFixed(2);
    }

    if (st && st.isTarget) {
      stationBox.classList.remove('is-fuzzy');
      stereoLamp.textContent = '● 20.27 ESTÉREO';
      stereoLamp.classList.add('is-lit');
      stationName.textContent = st.name;
      stationQuote.textContent = st.quote;
    } else if (st && st.isSecret) {
      stationBox.classList.remove('is-fuzzy');
      stereoLamp.textContent = '✦ SEÑAL FUTURA';
      stereoLamp.classList.add('is-station');
      stationName.textContent = st.name;
      stationQuote.textContent = st.quote;
    } else if (st) {
      stationBox.classList.remove('is-fuzzy');
      stereoLamp.textContent = '● EMISORA 2026';
      stereoLamp.classList.add('is-station');
      stationName.textContent = st.name;
      stationQuote.textContent = st.quote;
    } else {
      stationBox.classList.add('is-fuzzy');
      stereoLamp.textContent = '○ BUSCANDO';
      if (f < TARGET_FREQ) {
        stationName.textContent = 'DESLIZA A LA DERECHA →';
        stationQuote.textContent = 'Busca la marca dorada en 20.27 FM…';
      } else {
        stationName.textContent = '← VUELVE A 20.27 FM';
        stationQuote.textContent = 'Un toque a la izquierda (o sigue hasta 20.34 FM)';
      }
    }
  }

  function spawnLockCelebration() {
    const cx = state.w / 2;
    const cy = state.h / 2;
    state.shockwaves.push({ x: cx, y: cy, r: 24, maxR: Math.max(state.w, state.h) * 0.65, life: 0, maxLife: 1.1 });
    spawnFireworkBurst(cx, cy, 38);
    spawnMusicalNote(cx - 50, cy);
    spawnMusicalNote(cx + 50, cy - 10);
    spawnMusicalNote(cx, cy - 28);
  }

  // Fuegos artificiales finos en paleta oro/ámbar/champán/esmeralda (elegantes, nunca chillones)
  function spawnFireworkBurst(x, y, count = 28) {
    const actual = prefersReducedMotion ? Math.ceil(count * 0.35) : count;
    const palettes = [
      ['255, 226, 150', '255, 248, 224'], // oro + champán
      ['248, 178, 92', '255, 232, 180'],  // ámbar + crema
      ['135, 235, 195', '255, 242, 200'], // esmeralda + oro
      ['255, 154, 118', '255, 234, 186'], // coral cálido + champán
    ];
    const pal = palettes[Math.floor(Math.random() * palettes.length)];

    state.shockwaves.push({ x, y, r: 6, maxR: 82 + Math.random() * 48, life: 0, maxLife: 0.72 });

    for (let i = 0; i < actual; i++) {
      const a = (Math.PI * 2 * i) / actual + (Math.random() - 0.5) * 0.25;
      const spd = 65 + Math.random() * 195;
      state.sparks.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 22,
        r: 1.1 + Math.random() * 2.1,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.75,
        color: Math.random() > 0.35 ? pal[0] : pal[1],
      });
    }
  }

  function launchFireworkRocket(targetX = null, targetY = null) {
    const tx = targetX !== null ? targetX : state.w * (0.14 + Math.random() * 0.72);
    const ty = targetY !== null ? targetY : state.h * (0.12 + Math.random() * 0.34);
    const startX = tx + (Math.random() - 0.5) * 70;
    const startY = state.h + 10;
    const travelTime = 0.58 + Math.random() * 0.22;

    state.rockets.push({
      x: startX,
      y: startY,
      startX,
      startY,
      targetX: tx,
      targetY: ty,
      life: 0,
      maxLife: travelTime,
    });
  }

  function spawnMusicalNote(x = null, y = null) {
    const glyphs = ['♪', '♫', '♬', '♩'];
    const nx = x !== null ? x : state.w * (0.16 + Math.random() * 0.68);
    const ny = y !== null ? y : state.h * (0.48 + Math.random() * 0.34);
    state.notes.push({
      glyph: glyphs[Math.floor(Math.random() * glyphs.length)],
      x: nx,
      y: ny,
      vy: -32 - Math.random() * 36,
      vx: (Math.random() - 0.5) * 20,
      swayPhase: Math.random() * Math.PI * 2,
      swayAmp: 12 + Math.random() * 18,
      size: 16 + Math.random() * 13,
      rot: (Math.random() - 0.5) * 0.32,
      life: 0,
      maxLife: 2.6 + Math.random() * 1.4,
      gold: Math.random() > 0.22,
    });
  }

  // Escribe el titular letra a letra. El texto completo ocupa su sitio desde el principio,
  // así las líneas no saltan mientras se escribe.
  const TYPE_CHARS_PER_SEC = 30;
  let typeTimer = null;
  function typeBulletinText(text) {
    clearInterval(typeTimer);
    if (prefersReducedMotion) {
      rdsText.textContent = text;
      return;
    }
    const full = document.createElement('span');
    full.className = 'sr-only';
    full.textContent = text;
    const line = document.createElement('span');
    line.setAttribute('aria-hidden', 'true');
    const done = document.createElement('span');
    const rest = document.createElement('span');
    rest.className = 'type-rest';
    rest.textContent = text;
    line.append(done, rest);
    rdsText.replaceChildren(full, line);

    const startedAt = performance.now();
    typeTimer = setInterval(() => {
      const n = Math.min(text.length, Math.floor(((performance.now() - startedAt) / 1000) * TYPE_CHARS_PER_SEC));
      done.textContent = text.slice(0, n);
      rest.textContent = text.slice(n);
      if (n >= text.length) clearInterval(typeTimer);
    }, 33);
  }

  function showBulletinItem(index, animate = true) {
    const item = BULLETIN_ITEMS[index % BULLETIN_ITEMS.length];
    state.bulletinIdx = index % BULLETIN_ITEMS.length;

    if (!animate) {
      rdsTag.textContent = item.tag;
      rdsCounter.textContent = `${state.bulletinIdx + 1} / ${BULLETIN_ITEMS.length}`;
      typeBulletinText(item.text);
      return;
    }

    state.bulletinSwitching = true;
    rdsText.classList.add('is-switching');
    setTimeout(() => {
      rdsTag.textContent = item.tag;
      rdsCounter.textContent = `${state.bulletinIdx + 1} / ${BULLETIN_ITEMS.length}`;
      typeBulletinText(item.text);
      rdsText.classList.remove('is-switching');
      state.bulletinSwitching = false;
    }, 180);
  }

  function formatClock(totalSec) {
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(Math.floor(totalSec % 60)).padStart(2, '0');
    return `${m}:${s}`;
  }

  function enterBroadcastEnded() {
    if (!state.locked || state.broadcastEnded) return;
    state.broadcastEnded = true;
    const dur = audio.getTrackDuration();
    state.onAirSeconds = dur;

    studio.classList.add('is-ended', 'show-quote');
    if (onAirLabel) onAirLabel.textContent = '20.27 FM · FIN DE EMISIÓN';
    if (onAirClock) onAirClock.textContent = formatClock(dur);

    if (rdsBulletin) rdsBulletin.classList.add('is-ended');
    if (rdsTag) rdsTag.textContent = 'FIN DE EMISIÓN';
    if (rdsCounter) rdsCounter.textContent = '';
    if (rdsNextLabel) rdsNextLabel.textContent = '↻ Repetir';
    if (rdsText) {
      rdsText.classList.remove('is-switching');
      clearInterval(typeTimer);
      rdsText.textContent = 'Pulsa aquí para volver a escuchar la emisión completa de 20.27 FM.';
    }
    if (rdsProgressFill) rdsProgressFill.style.width = '100%';
  }

  function replayBroadcast() {
    if (!state.locked) return;
    state.broadcastEnded = false;
    state.onAirSeconds = 0;
    state.bulletinOffsetSec = 0;
    state.bulletinSwitching = false;

    studio.classList.remove('is-ended', 'show-quote');
    if (onAirLabel) onAirLabel.textContent = '20.27 FM · EN DIRECTO';
    if (onAirClock) onAirClock.textContent = `00:00 / ${formatClock(audio.getTrackDuration())}`;
    if (rdsBulletin) rdsBulletin.classList.remove('is-ended');
    if (rdsNextLabel) rdsNextLabel.textContent = 'siguiente ›';
    showBulletinItem(0, false);

    audio.stopSong();
    if (audio.enabled) {
      audio.startSong();
    }
    spawnLockCelebration();
  }

  audio.onSongEnded = enterBroadcastEnded;

  function lockInto2027() {
    if (state.locked || state.lockingIn) return;
    state.lockingIn = true;
    state.autoTuning = false;
    state.broadcastEnded = false;
    state.freq = TARGET_FREQ;
    state.targetFreq = TARGET_FREQ;

    // Breve destello cinematográfico de enganche en el cristal antes de desplegar la transmisión
    radioDeck.classList.add('is-locking');
    studio.classList.add('is-locked');
    studio.classList.remove('is-ended', 'show-quote');
    spawnLockCelebration();
    updateTunerUI();

    if (audio.enabled) {
      audio.setStaticLevel(0.0001);
      audio.playLockClick();
      audio.startSong();
    } else {
      studio.classList.add('is-muted');
    }

    if (navigator.vibrate) {
      try { navigator.vibrate([14, 35, 22]); } catch (_) {}
    }

    setTimeout(() => {
      if (!state.lockingIn) return;
      state.lockingIn = false;
      state.locked = true;
      state.onAirSeconds = 0;
      state.bulletinOffsetSec = 0;
      state.nextNoteAt = state.time + 0.35;
      state.nextFireworkAt = state.time + 1.1;
      if (onAirLabel) onAirLabel.textContent = '20.27 FM · EN DIRECTO';
      if (onAirClock) onAirClock.textContent = `00:00 / ${formatClock(audio.getTrackDuration())}`;
      if (rdsBulletin) rdsBulletin.classList.remove('is-ended');
      if (rdsNextLabel) rdsNextLabel.textContent = 'siguiente ›';
      showBulletinItem(0, false);

      radioDeck.classList.remove('is-locking');
      radioDeck.classList.add('is-hidden');

      broadcastReveal.hidden = false;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          broadcastReveal.classList.add('is-visible');
        });
      });
    }, 520);
  }

  function returnToDial() {
    state.locked = false;
    state.lockingIn = false;
    state.broadcastEnded = false;
    state.lockTimer = 0;
    state.onAirSeconds = 0;
    state.rockets = [];
    state.notes = [];
    state.targetFreq = 19.90;
    state.freq = 19.90;

    studio.classList.remove('is-locked', 'is-ended', 'show-quote');
    radioDeck.classList.remove('is-locking');
    if (rdsBulletin) rdsBulletin.classList.remove('is-ended');
    broadcastReveal.classList.remove('is-visible');
    setTimeout(() => {
      if (!state.locked) broadcastReveal.hidden = true;
    }, 350);

    radioDeck.classList.remove('is-hidden');
    audio.stopSong();
    audio.setStaticLevel(0.0001);
    updateTunerUI();
  }

  // =========================================================================
  // 5. INTERACCIÓN TÁCTIL EN EL DIAL Y EN LA RUEDA GIRATORIA
  // =========================================================================
  // A) Arrastrar horizontalmente directamente sobre la pantalla de frecuencias
  scaleViewport.addEventListener('pointerdown', (evt) => {
    if (state.locked) return;
    audio.ensure();
    state.scaleDrag.active = true;
    state.scaleDrag.id = evt.pointerId;
    state.scaleDrag.lastX = evt.clientX;
    if (scaleViewport.setPointerCapture) {
      try { scaleViewport.setPointerCapture(evt.pointerId); } catch (_) {}
    }
  });

  scaleViewport.addEventListener('pointermove', (evt) => {
    if (!state.scaleDrag.active || evt.pointerId !== state.scaleDrag.id) return;
    const dx = evt.clientX - state.scaleDrag.lastX;
    state.scaleDrag.lastX = evt.clientX;
    // Arrastrar hacia la izquierda avanza hacia frecuencias mayores (como mover una regla física)
    // pero en móvil muchos deslizan hacia la derecha esperando subir: hacemos que deslizar hacia la derecha SUBA la frecuencia (más intuitivo!)
    nudgeFreq(dx * 0.00145);
  });

  function stopScaleDrag(evt) {
    if (!state.scaleDrag.active || (evt.pointerId !== undefined && evt.pointerId !== state.scaleDrag.id)) return;
    state.scaleDrag.active = false;
    state.scaleDrag.id = null;
    audio.setStaticLevel(0.0001);
  }
  scaleViewport.addEventListener('pointerup', stopScaleDrag);
  scaleViewport.addEventListener('pointercancel', stopScaleDrag);

  // B) Girar la rueda analógica (soporta tanto giro circular como arrastre horizontal)
  function getKnobPointerAngle(evt) {
    const rect = tuningKnob.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(evt.clientY - cy, evt.clientX - cx);
  }

  knobWrap.addEventListener('pointerdown', (evt) => {
    if (state.locked) return;
    audio.ensure();
    state.knobDrag.active = true;
    state.knobDrag.id = evt.pointerId;
    state.knobDrag.lastAngle = getKnobPointerAngle(evt);
    state.knobDrag.lastX = evt.clientX;
    if (knobWrap.setPointerCapture) {
      try { knobWrap.setPointerCapture(evt.pointerId); } catch (_) {}
    }
  });

  knobWrap.addEventListener('pointermove', (evt) => {
    if (!state.knobDrag.active || evt.pointerId !== state.knobDrag.id) return;
    const angle = getKnobPointerAngle(evt);
    let diff = angle - state.knobDrag.lastAngle;
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    state.knobDrag.lastAngle = angle;

    const dx = evt.clientX - state.knobDrag.lastX;
    state.knobDrag.lastX = evt.clientX;

    // Combinamos giro angular natural con arrastre horizontal para que nunca falle con el pulgar
    const delta = Math.abs(diff) > 0.015 ? diff * 0.065 : dx * 0.0014;
    nudgeFreq(delta);
  });

  function stopKnobDrag(evt) {
    if (!state.knobDrag.active || (evt.pointerId !== undefined && evt.pointerId !== state.knobDrag.id)) return;
    state.knobDrag.active = false;
    state.knobDrag.id = null;
    audio.setStaticLevel(0.0001);
  }
  knobWrap.addEventListener('pointerup', stopKnobDrag);
  knobWrap.addEventListener('pointercancel', stopKnobDrag);

  // C) Botones de ajuste fino y teclado
  stepDownBtn.addEventListener('click', () => {
    nudgeFreq(-0.04);
    setTimeout(() => audio.setStaticLevel(0.0001), 180);
  });

  stepUpBtn.addEventListener('click', () => {
    nudgeFreq(0.04);
    setTimeout(() => audio.setStaticLevel(0.0001), 180);
  });

  scaleViewport.addEventListener('keydown', (evt) => {
    if (evt.key === 'ArrowRight' || evt.key === 'ArrowUp') {
      evt.preventDefault();
      nudgeFreq(0.02);
    } else if (evt.key === 'ArrowLeft' || evt.key === 'ArrowDown') {
      evt.preventDefault();
      nudgeFreq(-0.02);
    }
  });

  autoTuneBtn.addEventListener('click', () => {
    if (state.locked) return;
    audio.ensure();
    state.autoTuning = true;
  });

  // =========================================================================
  // 6. BOTONES: SONIDO, COMPARTIR, VOLVER AL DIAL Y GUARDAR POSTAL
  // =========================================================================
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2500);
  }

  soundToggle.addEventListener('click', () => {
    audio.enabled = !audio.enabled;
    soundToggle.setAttribute('aria-pressed', String(audio.enabled));
    studio.classList.toggle('is-muted', !audio.enabled);
    if (audio.enabled) {
      audio.resumeIfLocked(state.locked && !state.broadcastEnded);
      showToast('Sonido activado');
    } else {
      audio.stopAll();
      showToast('Sonido silenciado');
    }
  });

  retuneBtn.addEventListener('click', () => {
    returnToDial();
  });

  if (rdsBulletin) {
    rdsBulletin.addEventListener('click', (evt) => {
      evt.stopPropagation();
      if (!state.locked) return;
      if (state.broadcastEnded) {
        replayBroadcast();
        return;
      }
      if (state.bulletinSwitching) return;
      const trackDur = audio.getTrackDuration();
      const liveTime = audio.getTrackCurrentTime();
      const baseTime = liveTime !== null ? liveTime : state.onAirSeconds;
      const nextIdx = (state.bulletinIdx + 1) % BULLETIN_ITEMS.length;
      // Si pasa los titulares a mano, la frase final sale al terminar el último
      if (nextIdx === 0) studio.classList.add('show-quote');
      const nextStart = getBulletinStartOffset(nextIdx, trackDur);
      state.bulletinOffsetSec = nextStart - baseTime;
      showBulletinItem(nextIdx, true);
      const rect = rdsBulletin.getBoundingClientRect();
      spawnMusicalNote(rect.left + rect.width * 0.5, rect.top);
    });
  }

  // Tocar en cualquier punto libre del fondo durante 20.27 FM lanza fuegos artificiales y notas musicales
  broadcastReveal.addEventListener('pointerdown', (evt) => {
    if (!state.locked) return;
    if (evt.target.closest('button')) return;
    const x = evt.clientX;
    const y = evt.clientY;
    spawnFireworkBurst(x, y, 26);
    spawnMusicalNote(x - 16, y - 6);
    spawnMusicalNote(x + 18, y - 14);
    if (navigator.vibrate) {
      try { navigator.vibrate(8); } catch (_) {}
    }
  });

  shareBtn.addEventListener('click', async () => {
    const shareData = {
      title: 'Sintoniza 20.27 FM 📻',
      text: 'Gira el dial hasta 20.27 FM para estrenar el nuevo año:',
      url: window.location.href,
    };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast('Enlace copiado · listo para pegar en WhatsApp');
        return;
      } catch (_) {}
    }
    showToast('Copia la dirección de la barra para compartir');
  });

  saveCardBtn.addEventListener('click', () => {
    const ec = document.createElement('canvas');
    const ew = 1080;
    const eh = 1350;
    ec.width = ew;
    ec.height = eh;
    const ectx = ec.getContext('2d');

    // Fondo estudio cálido Hi-Fi
    const bg = ectx.createRadialGradient(ew * 0.5, eh * 0.34, 40, ew * 0.5, eh * 0.5, eh * 0.85);
    bg.addColorStop(0, '#332418');
    bg.addColorStop(0.55, '#191411');
    bg.addColorStop(1, '#0e0b09');
    ectx.fillStyle = bg;
    ectx.fillRect(0, 0, ew, eh);

    // Marco fino ámbar
    ectx.strokeStyle = 'rgba(242, 190, 107, 0.28)';
    ectx.lineWidth = 2;
    ectx.strokeRect(56, 56, ew - 112, eh - 112);

    // Mini escala analógica iluminada arriba
    const sx = 140, sy = 155, sw = ew - 280, sh = 145;
    ectx.fillStyle = 'rgba(24, 16, 10, 0.9)';
    ectx.fillRect(sx, sy, sw, sh);
    ectx.strokeStyle = 'rgba(242, 190, 107, 0.42)';
    ectx.lineWidth = 2;
    ectx.strokeRect(sx, sy, sw, sh);

    // Marcas de escala
    for (let i = 0; i <= 40; i++) {
      const tx = sx + 28 + (i / 40) * (sw - 56);
      const major = i % 5 === 0;
      ectx.strokeStyle = major ? 'rgba(255, 230, 179, 0.72)' : 'rgba(242, 190, 107, 0.28)';
      ectx.lineWidth = major ? 2 : 1;
      ectx.beginPath();
      ectx.moveTo(tx, sy + sh - 18);
      ectx.lineTo(tx, sy + sh - (major ? 46 : 30));
      ectx.stroke();
    }

    // Aguja en el centro + texto 20.27 FM
    ectx.strokeStyle = '#ff6238';
    ectx.lineWidth = 4;
    ectx.beginPath();
    ectx.moveTo(ew / 2, sy + 12);
    ectx.lineTo(ew / 2, sy + sh - 12);
    ectx.stroke();

    ectx.textAlign = 'center';
    ectx.fillStyle = '#ffe6b3';
    ectx.font = '600 44px "JetBrains Mono", monospace';
    ectx.fillText('20.27 FM · ESTÉREO', ew / 2, sy + 64);

    // Mensaje protagonista enorme
    ectx.fillStyle = '#f8d386';
    ectx.font = '600 132px "Cormorant Garamond", Georgia, serif';
    ectx.fillText('¡Feliz 2027!', ew / 2, 575);

    // Barras ecualizador estáticas estilizadas
    const heights = [18, 34, 52, 28, 64, 42, 68, 36, 54, 30, 18];
    heights.forEach((bh, idx) => {
      const bx = ew / 2 - ((heights.length - 1) * 18) / 2 + idx * 18;
      ectx.fillStyle = '#f2be6b';
      ectx.fillRect(bx - 3, 660 - bh / 2, 6, bh);
    });

    ectx.fillStyle = '#fcf6ea';
    ectx.font = '600 62px "Caveat", "Cormorant Garamond", cursive';
    ectx.fillText('Menos interferencias y mejor sintonía.', ew / 2, 815);
    ectx.fillText('Que 2027 suene exactamente', ew / 2, 900);
    ectx.fillText('como a ti te gusta.', ew / 2, 985);

    ectx.fillStyle = 'rgba(242, 190, 107, 0.65)';
    ectx.font = '400 20px "JetBrains Mono", monospace';
    ectx.fillText('SINTONIZA 20.27 FM · FELIZ AÑO NUEVO', ew / 2, 1215);

    const download = () => {
      try {
        const a = document.createElement('a');
        a.download = 'sintoniza-2027-fm.png';
        a.href = ec.toDataURL('image/png');
        a.click();
        showToast('Postal guardada como imagen');
      } catch (_) {
        showToast('No se pudo guardar la imagen en este navegador');
      }
    };

    if (ec.toBlob && navigator.canShare && navigator.share) {
      ec.toBlob(async (blob) => {
        if (!blob) { download(); return; }
        try {
          const file = new File([blob], 'sintoniza-2027-fm.png', { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: 'Sintoniza 20.27 FM' });
            return;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
        download();
      }, 'image/png');
    } else {
      download();
    }
  });

  // =========================================================================
  // 7. RENDERIZADO DE LA REGLA ANALÓGICA Y EL AMBIENTE CÁLIDO
  // =========================================================================
  function renderDial() {
    const w = state.dialW;
    const h = state.dialH;
    dialCtx.save();
    dialCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    dialCtx.clearRect(0, 0, w, h);

    // Escala: cuántos píxeles por 0.01 FM
    const pxPerStep = w < 320 ? 10 : 12.5;
    const centerX = w / 2;

    // Dibujamos marcas desde 19.70 hasta 20.48
    for (let step = 1970; step <= 2048; step++) {
      const f = step / 100;
      const x = centerX + (f - state.freq) * 100 * pxPerStep;
      if (x < -30 || x > w + 30) continue;

      const isTarget = step === 2027;
      const isMajor = step % 10 === 0;
      const isMid = step % 5 === 0;
      const isStation = STATIONS.some((s) => Math.round(s.freq * 100) === step);

      if (isTarget) {
        // Destello dorado inconfundible en 20.27 FM
        const pulse = 0.65 + 0.35 * Math.sin(state.time * 4.2);
        const glow = dialCtx.createRadialGradient(x, h * 0.55, 2, x, h * 0.55, 34);
        glow.addColorStop(0, `rgba(255, 224, 148, ${(0.45 * pulse).toFixed(3)})`);
        glow.addColorStop(1, 'rgba(255, 200, 100, 0)');
        dialCtx.fillStyle = glow;
        dialCtx.fillRect(x - 36, 0, 72, h);

        dialCtx.strokeStyle = '#ffe8b5';
        dialCtx.lineWidth = 2.4;
        dialCtx.beginPath();
        dialCtx.moveTo(x, h - 4);
        dialCtx.lineTo(x, h - 34);
        dialCtx.stroke();

        dialCtx.fillStyle = '#ffe8b5';
        dialCtx.font = '600 15px "JetBrains Mono", monospace';
        dialCtx.textAlign = 'center';
        dialCtx.fillText('★ 20.27', x, 19);
      } else {
        const tickH = isMajor ? 22 : (isMid ? 15 : 9);
        dialCtx.strokeStyle = isStation
          ? 'rgba(242, 190, 107, 0.85)'
          : (isMajor ? 'rgba(242, 190, 107, 0.58)' : 'rgba(242, 190, 107, 0.24)');
        dialCtx.lineWidth = isMajor || isStation ? 1.5 : 1;
        dialCtx.beginPath();
        dialCtx.moveTo(x, h - 6);
        dialCtx.lineTo(x, h - 6 - tickH);
        dialCtx.stroke();

        if (isStation) {
          dialCtx.fillStyle = 'rgba(242, 190, 107, 0.85)';
          dialCtx.beginPath();
          dialCtx.arc(x, h - 33, 2.4, 0, Math.PI * 2);
          dialCtx.fill();
        }

        if (isMajor && step !== 2030) {
          dialCtx.fillStyle = 'rgba(245, 220, 180, 0.9)';
          dialCtx.font = '500 13px "JetBrains Mono", monospace';
          dialCtx.textAlign = 'center';
          dialCtx.fillText(f.toFixed(1), x, 20);
        }
      }
    }

    // Viñeta lateral en el cristal para dar profundidad
    const edgeL = dialCtx.createLinearGradient(0, 0, 38, 0);
    edgeL.addColorStop(0, 'rgba(12, 8, 5, 0.92)');
    edgeL.addColorStop(1, 'rgba(12, 8, 5, 0)');
    dialCtx.fillStyle = edgeL;
    dialCtx.fillRect(0, 0, 38, h);

    const edgeR = dialCtx.createLinearGradient(w - 38, 0, w, 0);
    edgeR.addColorStop(0, 'rgba(12, 8, 5, 0)');
    edgeR.addColorStop(1, 'rgba(12, 8, 5, 0.92)');
    dialCtx.fillStyle = edgeR;
    dialCtx.fillRect(w - 38, 0, 38, h);

    dialCtx.restore();
  }

  function renderAmbient(dt) {
    const w = state.w;
    const h = state.h;
    ambientCtx.save();
    ambientCtx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    ambientCtx.clearRect(0, 0, w, h);

    // Sutiles ondas sonoras concéntricas cuando está sintonizada 20.27 FM
    if (state.locked && !prefersReducedMotion) {
      const cx = w / 2;
      const cy = h / 2;
      for (let i = 0; i < 3; i++) {
        const phase = (state.time * 0.28 + i / 3) % 1;
        const r = 90 + phase * Math.max(w, h) * 0.55;
        const alpha = (1 - phase) * 0.11;
        ambientCtx.strokeStyle = `rgba(242, 190, 107, ${alpha.toFixed(3)})`;
        ambientCtx.lineWidth = 1.4;
        ambientCtx.beginPath();
        ambientCtx.arc(cx, cy, r, 0, Math.PI * 2);
        ambientCtx.stroke();
      }
    }

    // Ondas de choque doradas al enganchar 20.27 FM
    for (let i = state.shockwaves.length - 1; i >= 0; i--) {
      const sw = state.shockwaves[i];
      sw.life += dt;
      if (sw.life >= sw.maxLife) {
        state.shockwaves.splice(i, 1);
        continue;
      }
      const ease = 1 - Math.pow(1 - sw.life / sw.maxLife, 3);
      const r = sw.r + (sw.maxR - sw.r) * ease;
      const alpha = (1 - sw.life / sw.maxLife) * 0.42;
      ambientCtx.strokeStyle = `rgba(255, 224, 154, ${alpha.toFixed(3)})`;
      ambientCtx.lineWidth = 2.2;
      ambientCtx.beginPath();
      ambientCtx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
      ambientCtx.stroke();
    }

    // Cohetes subiendo antes de estallar en fuegos artificiales dorados
    for (let i = state.rockets.length - 1; i >= 0; i--) {
      const rk = state.rockets[i];
      rk.life += dt;
      const t = Math.min(1, rk.life / rk.maxLife);
      const ease = 1 - Math.pow(1 - t, 2);
      const prevX = rk.x;
      const prevY = rk.y;
      rk.x = rk.startX + (rk.targetX - rk.startX) * ease;
      rk.y = rk.startY + (rk.targetY - rk.startY) * ease;

      ambientCtx.strokeStyle = 'rgba(255, 232, 174, 0.72)';
      ambientCtx.lineWidth = 2;
      ambientCtx.lineCap = 'round';
      ambientCtx.beginPath();
      ambientCtx.moveTo(prevX, prevY);
      ambientCtx.lineTo(rk.x, rk.y);
      ambientCtx.stroke();

      if (t >= 1) {
        spawnFireworkBurst(rk.targetX, rk.targetY, 26);
        state.rockets.splice(i, 1);
      }
    }

    // Chispas doradas festivas (fuegos artificiales + enganche)
    for (let i = state.sparks.length - 1; i >= 0; i--) {
      const sp = state.sparks[i];
      sp.life += dt;
      if (sp.life >= sp.maxLife) {
        state.sparks.splice(i, 1);
        continue;
      }
      sp.vx *= 0.96;
      sp.vy = sp.vy * 0.96 + 68 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      const a = Math.max(0, 1 - sp.life / sp.maxLife);
      const rgb = sp.color || '255, 224, 148';
      ambientCtx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
      ambientCtx.beginPath();
      ambientCtx.arc(sp.x, sp.y, sp.r * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ambientCtx.fill();
    }

    // Notas musicales flotantes al ritmo de 20.27 FM
    for (let i = state.notes.length - 1; i >= 0; i--) {
      const nt = state.notes[i];
      nt.life += dt;
      if (nt.life >= nt.maxLife) {
        state.notes.splice(i, 1);
        continue;
      }
      const p = nt.life / nt.maxLife;
      const fade = p < 0.16 ? p / 0.16 : Math.max(0, 1 - (p - 0.16) / 0.84);
      nt.y += nt.vy * dt;
      nt.x += (nt.vx + Math.sin(state.time * 2.4 + nt.swayPhase) * nt.swayAmp) * dt;

      ambientCtx.save();
      ambientCtx.translate(nt.x, nt.y);
      ambientCtx.rotate(nt.rot + Math.sin(state.time * 2 + nt.swayPhase) * 0.12);
      ambientCtx.font = `500 ${Math.round(nt.size)}px Georgia, serif`;
      ambientCtx.textAlign = 'center';
      ambientCtx.textBaseline = 'middle';
      ambientCtx.shadowColor = 'rgba(242, 190, 107, 0.55)';
      ambientCtx.shadowBlur = 10;
      ambientCtx.fillStyle = nt.gold
        ? `rgba(255, 224, 152, ${(fade * 0.82).toFixed(3)})`
        : `rgba(255, 246, 226, ${(fade * 0.72).toFixed(3)})`;
      ambientCtx.fillText(nt.glyph, 0, 0);
      ambientCtx.restore();
    }

    // Motas doradas cálidas flotando suavemente
    for (let i = 0; i < state.motes.length; i++) {
      const m = state.motes[i];
      if (!prefersReducedMotion) {
        m.y += m.vy * dt * (state.locked ? 1.4 : 0.7);
        m.x += (m.vx + Math.sin(state.time + m.phase) * 8) * dt;
        if (m.y < -10) { m.y = h + 10; m.x = Math.random() * w; }
        if (m.x < -10) m.x = w + 10;
        if (m.x > w + 10) m.x = -10;
      }

      const a = m.alpha * (state.locked ? 1.25 : 0.65);
      ambientCtx.fillStyle = `rgba(245, 206, 134, ${Math.min(0.6, a).toFixed(3)})`;
      ambientCtx.beginPath();
      ambientCtx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ambientCtx.fill();
    }

    ambientCtx.restore();
  }

  function update(dt) {
    state.time += dt;

    // 1. Actualizamos el ecualizador real, reloj en directo, boletín RDS, notas y fuegos
    const levels = audio.getAudioLevels(eqSpans.length);
    if (state.locked) {
      eqSpans.forEach((bar, i) => {
        const h = state.broadcastEnded ? 5 : 5 + Math.round(levels.bars[i] * 26);
        bar.style.height = `${h}px`;
      });

      if (!state.broadcastEnded) {
        // Reloj en directo y boletín RDS anclados exactamente a currentTime real de musica.mp3 (cero desfase)
        const trackDur = audio.getTrackDuration();
        const liveAudioTime = audio.getTrackCurrentTime();
        if (liveAudioTime !== null) {
          state.onAirSeconds = liveAudioTime;
        } else {
          state.onAirSeconds += dt;
          if (state.onAirSeconds >= trackDur) {
            audio.stopSong();
            enterBroadcastEnded();
          }
        }

        if (!state.broadcastEnded) {
          if (onAirClock) {
            onAirClock.textContent = `${formatClock(state.onAirSeconds)} / ${formatClock(trackDur)}`;
          }

          const slot = getBulletinSlotForTime(state.onAirSeconds + state.bulletinOffsetSec, trackDur);
          if (rdsProgressFill) {
            rdsProgressFill.style.width = `${(slot.progress * 100).toFixed(1)}%`;
          }
          if (slot.index !== state.bulletinIdx && !state.bulletinSwitching) {
            showBulletinItem(slot.index, true);
          }

          // Generación automática de notas musicales flotantes y fuegos artificiales elegantes
          if (!prefersReducedMotion) {
            if (state.time >= state.nextNoteAt && state.notes.length < 18) {
              spawnMusicalNote();
              const pace = levels.energy > 0.28 ? 0.55 : 0.95;
              state.nextNoteAt = state.time + pace + Math.random() * 0.55;
            }
            if (state.time >= state.nextFireworkAt && state.rockets.length < 3) {
              launchFireworkRocket();
              state.nextFireworkAt = state.time + 2.2 + Math.random() * 1.9;
            }
          }
        }
      }
    }

    if (vuNeedle) {
      let targetVu = -40;
      if (state.lockingIn || state.locked) {
        targetVu = -12 + levels.energy * 56;
      } else {
        const dist = Math.abs(state.freq - TARGET_FREQ);
        const prox = Math.max(0, 1 - dist / 0.36);
        const isMoving = state.scaleDrag.active || state.knobDrag.active || state.autoTuning;
        const flutter = isMoving ? Math.sin(state.time * 28) * 7 : Math.sin(state.time * 4.5) * 2;
        targetVu = -42 + prox * 58 + flutter;
      }
      state.vuAngle += (targetVu - state.vuAngle) * Math.min(1, dt * 12);
      vuNeedle.style.transform = `translateX(-50%) rotate(${Math.max(-44, Math.min(44, state.vuAngle)).toFixed(1)}deg)`;
    }

    if (!state.locked && !state.lockingIn) {
      if (state.autoTuning) {
        const diff = TARGET_FREQ - state.targetFreq;
        const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * 0.16);
        state.targetFreq += step;
        state.lastMoveAt = state.time;
        audio.updateTuningNoise(state.targetFreq, true, getNearestStationDist(state.targetFreq));
      } else if (state.lastMoveAt && state.time - state.lastMoveAt > 0.16 && !state.scaleDrag.active && !state.knobDrag.active) {
        // Al soltar el dial, la estática se suaviza a un susurro muy discreto (o silencio si ya pasó 1.2s)
        if (state.time - state.lastMoveAt > 1.2) {
          audio.setStaticLevel(0.0001);
        } else {
          audio.updateTuningNoise(state.freq, false, getNearestStationDist(state.freq));
        }
      }

      // Imán suave hacia 20.27 FM cuando el usuario suelta muy cerca
      const isDragging = state.scaleDrag.active || state.knobDrag.active;
      if (!isDragging && Math.abs(state.targetFreq - TARGET_FREQ) <= LOCK_TOLERANCE * 1.4) {
        state.targetFreq += (TARGET_FREQ - state.targetFreq) * Math.min(1, dt * 8);
      }

      state.freq += (state.targetFreq - state.freq) * Math.min(1, dt * 11);

      // Si mantiene la aguja clavada en 20.27 FM durante un instante breve (0.42s), bloquea y revela
      // (así quien quiera girar rápido más allá de 20.27 puede descubrir la emisora secreta 20.34 FM!)
      if (Math.abs(state.freq - TARGET_FREQ) <= LOCK_TOLERANCE) {
        state.lockTimer += dt;
        if (state.lockTimer >= 0.42) {
          lockInto2027();
        }
      } else {
        state.lockTimer = 0;
      }

      updateTunerUI();
    }
  }

  let lastFrame = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    update(dt);
    renderAmbient(dt);
    if (!state.locked) {
      renderDial();
    }
    requestAnimationFrame(loop);
  }

  window.addEventListener('resize', resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', resize);
  }
  resize();
  updateTunerUI();
  requestAnimationFrame(loop);
})();
