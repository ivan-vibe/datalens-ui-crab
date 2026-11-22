// End-to-end NDJSON strategies on realistic batches.
//   node bench2.mjs [events] [pointsPerEvent]
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';

const wasmBytes = fs.readFileSync(new URL('./chart-kernel.wasm', import.meta.url));
const {instance} = await WebAssembly.instantiate(wasmBytes);
const {memory, scan_ndjson} = instance.exports;
const STRIDE = 6;

function ensureMemory(bytes) {
  const need = Math.ceil((bytes + 2 * 1024 * 1024) / 65536);
  const have = memory.buffer.byteLength / 65536;
  if (need > have) memory.grow(need - have);
  return new Uint8Array(memory.buffer);
}

const EVENTS = Number(process.argv[2] || 21);
const POINTS = Number(process.argv[3] || 5869);

function buildNdjson(events, points) {
  const rows = [];
  for (let e = 0; e < events; e++) {
    const data = Array.from({length: points}, (_, i) => [i * 0.5 + e, Math.sin(i / 17) * 100]);
    rows.push(JSON.stringify({
      index: e,
      status: 200,
      body: {sources: {result: {status: 200, size: 30000, data: {rows: data}}}, timings: {total: 1.5}},
    }));
  }
  return rows.join('\n') + '\n';
}

const text = buildNdjson(EVENTS, POINTS);
const bytes = new TextEncoder().encode(text);
console.log(`NDJSON: ${EVENTS} events, ${(bytes.length / 1048576).toFixed(2)} MB, ${POINTS} points/event\n`);

function med(fn, reps = 15) {
  for (let i = 0; i < 3; i++) fn();
  const times = [];
  for (let i = 0; i < reps; i++) {
    const t0 = performance.now();
    fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return times[Math.floor(times.length / 2)];
}

const dec = new TextDecoder();

const A = med(() => {
  const s = dec.decode(bytes);
  let n = 0;
  for (const line of s.split('\n')) {
    if (!line) continue;
    const e = JSON.parse(line);
    if (e.body) n++;
  }
  return n;
});

// WASM: one copy per chunk, scan, decode+parse only the body values.
const C = med(() => {
  const mem = ensureMemory(bytes.length + 4096);
  mem.set(bytes, 16);
  const outPtr = (bytes.length + 23) & ~7;
  const n = scan_ndjson(16, bytes.length, outPtr, EVENTS);
  const view = new Uint32Array(memory.buffer, outPtr, EVENTS * STRIDE);
  let count = 0;
  for (let i = 0; i < n; i++) {
    const bs = view[i * STRIDE + 4];
    const bl = view[i * STRIDE + 5];
    if (bl) {
      JSON.parse(dec.decode(mem.subarray(16 + bs, 16 + bs + bl)));
      count++;
    }
  }
  return count;
});

// WASM scan on an already-populated buffer: isolates kernel from the copy.
ensureMemory(bytes.length + 4096);
new Uint8Array(memory.buffer).set(bytes, 16);
const outPtr = (bytes.length + 23) & ~7;
const D = med(() => scan_ndjson(16, bytes.length, outPtr, EVENTS));

for (const [name, ms] of [
  ['A current: decode + split + JSON.parse(line)', A],
  ['C WASM scan + JSON.parse(body) [copy per chunk]', C],
  ['D WASM scan only [buffer preloaded]', D],
]) console.log(`  ${name.padEnd(50)} ${ms.toFixed(2)} ms`);

console.log(`\n  C vs A: ${(A / C).toFixed(2)}x   D vs A: ${(A / D).toFixed(2)}x`);
console.log(`  body decode+parse overhead (C-D): ${(C - D).toFixed(2)} ms`);
