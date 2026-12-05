// Sounds with the Web Audio API: each play is an independent source, so many foe deaths in the same turn
// overlap into a crackle instead of restarting a single <audio> element (see docs/reglas-del-juego.md, section 8).

const SOUND_FILES = {
  foeDied: 'sndFire.wav',
  toolPicked: 'sndTool.mp3',
  levelCleared: 'sndLevel.mp3',
  lost: 'sndLost.mp3',
} as const;
export type SoundName = keyof typeof SOUND_FILES;

const ENABLED_KEY = 'chase.sound';
const MAX_DEATH_CLICKS = 40; // more clicks than this in one turn add nothing but load

export class Sound {
  private context?: AudioContext;
  private readonly buffers = new Map<SoundName, AudioBuffer>();
  enabled = loadEnabled();

  // Browsers only allow audio after a user gesture: call this from the first click or key press
  unlock(): void {
    if (this.context) {
      if (this.context.state === 'suspended') void this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    for (const [name, file] of Object.entries(SOUND_FILES) as [SoundName, string][]) {
      fetch(`${import.meta.env.BASE_URL}assets/audio/${file}`)
        .then((response) => response.arrayBuffer())
        .then((data) => context.decodeAudioData(data))
        .then((buffer) => this.buffers.set(name, buffer))
        .catch(() => {
          // a missing sound is not worth breaking the game
        });
    }
  }

  toggle(): void {
    this.enabled = !this.enabled;
    saveEnabled(this.enabled);
  }

  play(name: SoundName, delayMs = 0): void {
    const buffer = this.buffers.get(name);
    if (!this.enabled || !this.context || !buffer) return;
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.connect(this.context.destination);
    source.start(this.context.currentTime + delayMs / 1000);
  }

  // One click per foe, spread over `spreadMs` so that many of them sound like a crackle
  foeDeaths(count: number, spreadMs: number): void {
    for (let i = 0; i < Math.min(count, MAX_DEATH_CLICKS); i++) {
      this.play('foeDied', i === 0 ? 0 : Math.random() * spreadMs);
    }
  }
}

function loadEnabled(): boolean {
  try {
    return localStorage.getItem(ENABLED_KEY) !== 'off';
  } catch {
    return true;
  }
}

function saveEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(ENABLED_KEY, enabled ? 'on' : 'off');
  } catch {
    // ignore
  }
}
