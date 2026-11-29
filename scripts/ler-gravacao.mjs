// Leitor de gravações de teste do PRGB (ferramenta de desenvolvimento; não entra no site).
//
//   node scripts/ler-gravacao.mjs <prgb-teste-....zip | pasta com teste.json e gravacao.wav> [--notas] [--extrair <pasta>]
//
// Confere o arquivo (zip, CRC, WAV, teste.json) e imprime, nota por nota, o que o jogo decidiu e quanto tempo o
// detector levou para ler a nota certa depois do instante em que ela deveria soar. Sem dependências.
// Para repetir a detecção offline (o harness em scratchpad/deteccao), use `loadRecording()`:
//   import { loadRecording } from './scripts/ler-gravacao.mjs'
//   const { file, samples, sampleRate, channels } = loadRecording(caminho)   // samples: Float32Array (canais intercalados)

import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (data) => {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

export const readZip = (bytes) => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error('Não parece um arquivo zip (sem fim de diretório).');
  const count = view.getUint16(end + 10, true);
  let offset = view.getUint32(end + 16, true);
  const files = new Map();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(offset, true) !== 0x02014b50) throw new Error('Diretório do zip corrompido.');
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const size = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const local = view.getUint32(offset + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(offset + 46, offset + 46 + nameLength));
    if (method !== 0) throw new Error(`${name} está comprimido; este leitor só abre zips gerados pelo PRGB (sem compressão).`);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const data = bytes.slice(start, start + size);
    if (crc32(data) !== crc) throw new Error(`CRC inválido em ${name}: o arquivo foi alterado ou ficou corrompido.`);
    files.set(name, data);
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return files;
};

export const parseWav = (bytes) => {
  if (bytes.length < 44) throw new Error('WAV curto demais.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (o) => String.fromCharCode(...bytes.subarray(o, o + 4));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE' || tag(12) !== 'fmt ' || tag(36) !== 'data') throw new Error('Cabeçalho WAV inesperado.');
  if (view.getUint16(20, true) !== 1 || view.getUint16(34, true) !== 16) throw new Error('Só WAV PCM de 16 bits.');
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const dataBytes = view.getUint32(40, true);
  if (44 + dataBytes > bytes.length) throw new Error('O WAV termina antes do que o cabeçalho diz.');
  const samples = new Float32Array(dataBytes / 2);
  for (let i = 0; i < samples.length; i++) {
    const value = view.getInt16(44 + i * 2, true);
    samples[i] = value / (value < 0 ? 0x8000 : 0x7fff);
  }
  return { sampleRate, channels, frames: samples.length / channels, samples };
};

export const loadRecording = (path) => {
  const full = resolve(path);
  let jsonBytes;
  let wavBytes;
  if (statSync(full).isDirectory()) {
    jsonBytes = readFileSync(join(full, 'teste.json'));
    wavBytes = readFileSync(join(full, 'gravacao.wav'));
  } else {
    const files = readZip(new Uint8Array(readFileSync(full)));
    jsonBytes = files.get('teste.json');
    wavBytes = files.get('gravacao.wav');
    if (!jsonBytes || !wavBytes) throw new Error('O zip precisa ter teste.json e gravacao.wav.');
  }
  const file = JSON.parse(new TextDecoder().decode(jsonBytes));
  if (file.format !== 'prgb-teste') throw new Error('teste.json não é um teste do PRGB.');
  if (file.version !== 1) throw new Error(`Versão ${file.version} do formato; este leitor entende a 1.`);
  const wav = parseWav(new Uint8Array(wavBytes));
  if (wav.sampleRate !== file.audio.sampleRate || wav.channels !== file.audio.channels || wav.frames !== file.audio.frames) {
    throw new Error('O WAV não bate com o que teste.json diz (taxa, canais ou tamanho).');
  }
  return { file, json: jsonBytes, wavBytes, ...wav };
};

// Instante, no relógio do WAV, em que a música estava na posição dada (interpolando as âncoras)
export const audioTimeAt = (anchors, positionMs) => {
  for (let i = 1; i < anchors.length; i++) {
    const a = anchors[i - 1];
    const b = anchors[i];
    if (positionMs >= a.positionMs && positionMs <= b.positionMs && b.positionMs > a.positionMs) {
      return a.t + ((positionMs - a.positionMs) / (b.positionMs - a.positionMs)) * (b.t - a.t);
    }
  }
  return null;
};

const pitchClassMatches = (a, b) => a === b || Math.abs(a - b) === 12;

// Para cada nota: a primeira leitura da nota certa (ou da oitava) entre 150 ms antes e 600 ms depois do instante dela
export const analyse = (file) => {
  const rows = [];
  const players = new Map();
  for (const frame of file.frames) {
    if (!players.has(frame.player)) players.set(frame.player, []);
    players.get(frame.player).push(frame);
  }
  for (const note of file.notes) {
    const expected = audioTimeAt(file.anchors, note.timeMs);
    const frames = players.get(note.lane) ?? [];
    let found = null;
    if (expected !== null) {
      found = frames.find((frame) => frame.t >= expected - 0.15 && frame.t <= expected + 0.6 && pitchClassMatches(frame.midi, note.midi)) ?? null;
    }
    rows.push({ note, expected, found, delayMs: found && expected !== null ? Math.round((found.t - expected) * 1000) : null });
  }
  return rows;
};

const median = (values) => {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

const main = () => {
  const args = process.argv.slice(2);
  const path = args.find((arg) => !arg.startsWith('--') && args[args.indexOf(arg) - 1] !== '--extrair');
  if (!path) {
    console.error('Uso: node scripts/ler-gravacao.mjs <zip ou pasta> [--notas] [--extrair <pasta>]');
    process.exit(2);
  }
  const recording = loadRecording(path);
  const { file } = recording;
  console.log(`Arquivo válido: formato ${file.format} v${file.version}, app ${file.app.version}, criado em ${file.createdAt}`);
  console.log(`Áudio: ${file.audio.durationSec} s, ${file.audio.sampleRate} Hz, ${file.audio.channels} canal(is), ${file.audio.mix}, captura por ${file.audio.source}${file.audio.complete ? '' : ' (INCOMPLETA: faltou som)'}`);
  console.log(`Entrada: ${file.device.kind}; navegador ${file.environment.browser} / ${file.environment.platform}; tela ${file.environment.displayHz ?? '?'} Hz; latência base ${file.device.baseLatencyMs ?? '?'} ms, saída ${file.device.outputLatencyMs ?? '?'} ms`);
  console.log(`Jogo: ${file.game.content.kind}${file.game.content.title ? ` "${file.game.content.title}"` : ''}, velocidade ${file.game.speed}x, compensação ${file.game.latencyCompensationMs} ms, voltas ${file.game.laps}${file.game.jumped ? ', com saltos' : ''}`);
  console.log(`Opções: ${JSON.stringify(file.game.options)}`);
  console.log(`Respostas: ${JSON.stringify(file.answers)}`);

  const peak = recording.samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  console.log(`Pico do sinal: ${(20 * Math.log10(peak || 1e-9)).toFixed(1)} dBFS${peak >= 0.99 ? ' (SATURADO)' : ''}`);

  if (file.notes.length === 0) {
    console.log('Sem lista de notas (a gravação foi parada à mão): só dá para estudar o som e as leituras do detector.');
  } else {
    if (file.game.laps > 1) console.log('Aviso: mais de uma volta; as notas descrevem só a última e as âncoras voltam no tempo.');
    const rows = analyse(file);
    const judged = rows.filter((row) => row.note.verdict !== 'skipped' && row.note.verdict !== 'pending');
    const count = (verdict) => rows.filter((row) => row.note.verdict === verdict).length;
    const read = judged.filter((row) => row.found);
    console.log(`\nNotas: ${rows.length}  Perfeito ${count('perfect')}  Bom ${count('good')}  Errou ${count('miss')}  sem julgar ${rows.length - judged.length}`);
    console.log(`O detector leu a nota certa (±1 oitava) perto do instante dela em ${read.length} de ${judged.length} (${judged.length ? Math.round((100 * read.length) / judged.length) : 0}%).`);
    const delays = read.map((row) => row.delayMs);
    console.log(`Atraso da primeira leitura certa: mediana ${median(delays) ?? '?'} ms (mín ${delays.length ? Math.min(...delays) : '?'}, máx ${delays.length ? Math.max(...delays) : '?'}); a compensação do jogo era ${file.game.latencyCompensationMs} ms.`);
    const lostByGame = rows.filter((row) => row.note.verdict === 'miss' && row.found);
    console.log(`Notas que o detector leu mas o jogo deu como Errou: ${lostByGame.length}`);
    if (args.includes('--notas')) {
      console.log('\n  #  corda/casa  midi  veredito  lido   atraso');
      rows.forEach((row, index) => {
        console.log(`${String(index + 1).padStart(3)}  ${String(row.note.string).padStart(3)}/${String(row.note.fret).padEnd(3)}  ${String(row.note.midi).padStart(4)}  ${row.note.verdict.padEnd(8)}  ${String(row.found?.midi ?? '-').padStart(4)}  ${row.delayMs === null ? '   -' : `${String(row.delayMs).padStart(5)} ms`}`);
      });
    }
  }

  const out = args[args.indexOf('--extrair') + 1];
  if (args.includes('--extrair') && out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'teste.json'), recording.json);
    writeFileSync(join(out, 'gravacao.wav'), recording.wavBytes);
    console.log(`\nExtraído em ${out} (teste.json e gravacao.wav), pronto para o harness.`);
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(`Erro: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
