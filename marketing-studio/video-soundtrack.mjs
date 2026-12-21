export function videoSoundtrack(seconds) {
  const rate = 24000;
  const samples = Math.round(rate * seconds);
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples * 2, 40);
  const chords = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]];
  const frequencies = chords.map(chord => chord.map(note => 440 * 2 ** ((note - 69) / 12)));
  for (let index = 0; index < samples; index++) {
    const time = index / rate;
    const beat = time % 0.5;
    const chord = frequencies[Math.floor(time / 2) % frequencies.length];
    const frequency = chord[Math.floor(time / 0.5) % chord.length];
    const fade = Math.min(1, time * 8, (seconds - time) * 3);
    const pluck = Math.min(1, beat * 70) * Math.exp(-beat * 7);
    const tone = Math.sin(2 * Math.PI * frequency * beat) + 0.25 * Math.sin(4 * Math.PI * frequency * beat);
    bytes.writeInt16LE(Math.round(5200 * fade * pluck * tone), 44 + index * 2);
  }
  return { bytes, format: 'wav' };
}

// Original, deterministic foley. The timeline is separate from generated imagery
// so the cue offsets and levels remain under the storyboard editor's control.
export function comedySoundtrack(seconds, cues) {
  const rate = 24000;
  const samples = Math.round(rate * seconds);
  const mix = new Float32Array(samples);
  const lengths = {clipper:0.9,buzz:0.38,ping:0.26,boing:0.48,whoosh:0.34,rustle:0.55,thud:0.30,chime:0.6};
  for (const { time, sound } of cues) {
    const length = lengths[sound];
    if (!length) continue;
    const start = Math.round(time * rate);
    const count = Math.min(Math.round(length * rate), samples - start);
    let noiseState = 413;
    for (let index = 0; index < count; index++) {
      const t = index / rate;
      noiseState = (Math.imul(noiseState, 1664525) + 1013904223) >>> 0;
      const noise = (noiseState / 4294967296) * 2 - 1;
      const tone = frequency => Math.sin(2 * Math.PI * frequency * t);
      const envelope = Math.min(1,t * 100,(length - t) * 24);
      let value;
      switch (sound) {
        case 'clipper': value = .25 * tone(115) + .18 * tone(230) + .1 * noise; break;
        case 'buzz': value = (.6 * tone(165) + .18 * tone(330)) * (Math.sin(2 * Math.PI * 9 * t) > 0 ? 1 : .1); break;
        case 'ping': value = (.75 * tone(880) + .2 * tone(1320)) * Math.exp(-t * 13); break;
        case 'boing': value = Math.sin(2 * Math.PI * (290 * t - 155 * t * t)) * Math.exp(-t * 5); break;
        case 'whoosh': value = noise * Math.sin(Math.PI * t / length) ** 2 * .5; break;
        case 'rustle': value = noise * (.25 + .2 * tone(18)) * Math.sin(Math.PI * t / length); break;
        case 'thud': value = (.8 * tone(70) + .2 * noise) * Math.exp(-t * 16); break;
        case 'chime': value = (.5 * tone(660) + .3 * tone(880) + .2 * tone(1320)) * Math.exp(-t * 5); break;
        default: value = 0;
      }
      mix[start + index] += .17 * Math.max(0,envelope) * value;
    }
  }
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF',0);
  bytes.writeUInt32LE(bytes.length - 8,4);
  bytes.write('WAVEfmt ',8);
  bytes.writeUInt32LE(16,16);
  bytes.writeUInt16LE(1,20);
  bytes.writeUInt16LE(1,22);
  bytes.writeUInt32LE(rate,24);
  bytes.writeUInt32LE(rate * 2,28);
  bytes.writeUInt16LE(2,32);
  bytes.writeUInt16LE(16,34);
  bytes.write('data',36);
  bytes.writeUInt32LE(samples * 2,40);
  for (let i = 0; i < samples; i++) {
    bytes.writeInt16LE(Math.round(Math.max(-1,Math.min(1,mix[i])) * 32767),44+i*2);
  }
  return bytes;
}
