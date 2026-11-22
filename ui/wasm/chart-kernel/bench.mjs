// Micro-benchmark for chart-kernel.wasm against straight JS.
//   node bench.mjs [events] [pointsPerEvent]
import fs from 'node:fs';
import {performance} from 'node:perf_hooks';

const wasmBytes = fs.readFileSync(new URL('./chart-kernel.wasm', import.meta.url));
const {instance} = await WebAssembly.instantiate(wasmBytes);
const {memory, scan_ndjson, series_stats} = instance.exports;

function ensureMemory(bytes) {
  const need = Math.ceil((bytes + 1024 * 1024) / 65536);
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
    const body = {
      sources: {result: {status: 200, size: 30000, data: {rows: data}}},
      timings: {total: 1.5},
    };
    rows.push(JSON.stringify({index: e, status: 200, body}));
  }
  return rows.join('\n') + '\n';
}

const text = buildNdjson(EVENTS, POINTS);
const bytes = new TextEncoder().encode(text);
const mb = (bytes.length / 1048576).toFixed(2);
console.log(`NDJSON: ${EVENTS} events, ${mb} MB, ${POINTS} points/event`);

function med(fn, reps = 12) {
  for (let i = 0; i < 3; i++) fn();
  const times = [];
  for (let i = 0; i < reps; i++) {
    const t0 = performance.now();
    const result = fn();
    times.push(performance.now() - t0);
    if (result === undefined) throw new Error('benchmark returned undefined');
  }
  times.sort((a, b) => a - b);
  return {ms: times[Math.floor(times.length / 2)], min: times[0]};
}

// 1. Baseline: decode + split + JSON.parse every line.
const baseline = med(() => {
  const s = new TextDecoder().decode(bytes);
  const lines = s.split('\n');
  let n = 0;
  for (const line of lines) {
    if (!line) continue;
    const e = JSON.parse(line);
    if (e.index !== undefined && e.status === 200) n++;
  }
  return n;
});

// 2. JS metadata scan: decode + split + indexOf, no JSON.parse.
const jsScan = med(() => {
  const s = new TextDecoder().decode(bytes);
  const lines = s.split('\n');
  let n = 0;
  for (const line of lines) {
    if (!line) continue;
    const index = Number(line.slice(line.indexOf('"index":') + 8, line.indexOf(',', line.indexOf('"index":'))));
    const status = Number(line.slice(line.indexOf('"status":') + 9, line.indexOf(',', line.indexOf('"status":'))));
    if (index >= 0 && status === 200) n++;
  }
  return n;
});

// 3. WASM: copy bytes once, scan envelope fields.
const wasmScan = med(() => {
  const mem = ensureMemory(bytes.length + 4096);
  mem.set(bytes, 0);
  const outPtr = (bytes.length + 7) & ~7;
  const n = scan_ndjson(0, bytes.length, outPtr, EVENTS);
  const view = new Uint32Array(memory.buffer, outPtr, EVENTS * 4);
  let ok = 0;
  for (let i = 0; i < n; i++) if (view[i * 4 + 2] !== 0xffffffff && view[i * 4 + 3] === 200) ok++;
  return ok;
});

console.log(`  JSON.parse all lines : ${baseline.ms.toFixed(2)} ms  (min ${baseline.min.toFixed(2)})`);
console.log(`  JS metadata scan     : ${jsScan.ms.toFixed(2)} ms  (min ${jsScan.min.toFixed(2)})`);
console.log(`  WASM envelope scan   : ${wasmScan.ms.toFixed(2)} ms  (min ${wasmScan.min.toFixed(2)})`);
console.log(`  WASM vs JSON.parse   : ${(baseline.ms / wasmScan.ms).toFixed(2)}x`);
console.log(`  WASM vs JS scan      : ${(jsScan.ms / wasmScan.ms).toFixed(2)}x`);

// Numeric kernel: compare a JS loop with WASM over the same f64 array.
const N = POINTS * 4;
const values = new Float64Array(N);
for (let i = 0; i < N; i++) values[i] = Math.sin(i / 13) * 1e6 + i;

const jsStats = med(() => {
  let min = Infinity, max = -Infinity, sum = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v < min) min = v;
    if (v > max) max = v;
    sum += v;
  }
  return min + max + sum;
});

const wasmStats = med(() => {
  const bytesNeeded = values.byteLength;
  const mem = ensureMemory(bytesNeeded + 64);
  const ptr = 0;
  new Float64Array(memory.buffer, ptr, N).set(values);
  const outPtr = (bytesNeeded + 7) & ~7;
  series_stats(ptr, N, outPtr);
  const out = new Float64Array(memory.buffer, outPtr, 3);
  return out[0] + out[1] + out[2];
});

console.log(`\nSeries min/max/sum over ${N} f64:`);
console.log(`  JS loop              : ${jsStats.ms.toFixed(2)} ms`);
console.log(`  WASM (+copy in)      : ${wasmStats.ms.toFixed(2)} ms  (${(jsStats.ms / wasmStats.ms).toFixed(2)}x)`);
