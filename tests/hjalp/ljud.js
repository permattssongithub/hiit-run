/* S9f: falsk webbläsarmiljö för ljud.js och app.js (som miljo i ljud.test.js) med AudioContext.state och
   close(). Loggar ordningen på anropen. */
export function ljudMiljo({ session = true } = {}) {
  const logg = [], kontexter = [];
  const env = {
    logg, kontexter,
    navigator: session ? { audioSession: { type: 'auto' } } : {},
    Blob: class { constructor(delar, opt) { this.delar = delar; this.type = opt.type; logg.push(['blob', opt.type]); } },
    URL: { createObjectURL: () => { logg.push(['url']); return 'blob:pip'; }, revokeObjectURL: u => logg.push(['revoke', u]) },
    Audio: class {
      constructor(src) { this.src = src; logg.push(['audio', src]); }
      addEventListener(h, f) { this['on' + h] = f; }
      play() { logg.push(['play', this.src]); return Promise.resolve(); }
    },
    AudioContext: class {
      constructor() { logg.push(['ac']); this.currentTime = 0; this.destination = {}; this.state = 'running'; this.oscs = []; kontexter.push(this); }
      resume() { logg.push(['resume']); this.state = 'running'; return Promise.resolve(); }
      close() { logg.push(['close']); this.state = 'closed'; return Promise.resolve(); }
      createOscillator() { logg.push(['osc']); const o = { frequency: {}, connect: g => g, start() {}, stop() {} }; this.oscs.push(o); return o; }
      createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: x => x }; }
    },
  };
  return env;
}
