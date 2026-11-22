# chart-kernel — экспериментальные WASM-ядра

Маленький Rust→wasm модуль (17 КБ, без зависимостей и wasm-bindgen) для проверки
гипотезы «WASM ускорит разбор и подготовку данных». Подробный разбор и вывод —
в [`../../../PERF.md`](../../../PERF.md).

## Что внутри

| Экспорт | Назначение |
| --- | --- |
| `scan_ndjson(ptr, len, out, cap) -> n` | находит строки и поля `index`/`status`/`body` без `JSON.parse`; пишет 6 `u32` на событие |
| `series_stats(ptr, len, out) -> 1` | `min`, `max`, `sum` по `f64[]` |

## Сборка и бенчмарк

```bash
./build.sh          # cargo build --target wasm32-unknown-unknown --release
node bench2.mjs 21 5869
```

Результат на Apple M4 / Node 22 (3.08 МБ NDJSON, 21 событие):

```
current: decode + split + JSON.parse(line)      13.5 ms
JS metadata scan                                 0.36 ms
WASM scan, buffer preloaded                       4.9 ms
WASM scan + JSON.parse(body only)                18.3 ms
```

## Вывод

Сканер быстрее полного `JSON.parse` в 2.8 раза, но **end-to-end медленнее**:
тело всё равно нужно разобрать нативным `JSON.parse`, а копирование в wasm-память
и отдельный `TextDecoder.decode()` на каждое тело съедают выигрыш. Модуль не
подключён к бандлу. Он полезен только как заготовка под zstd-декодер (если в
браузере нет нативного `DecompressionStream('zstd')`) или под байтовый
line-splitter для очень больших потоков; подробный разбор — в
[`../../../PERF.md`](../../../PERF.md).
