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
