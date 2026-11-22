# Где UI теряет время: разбор горячих путей

**Дата:** 2026-11-23 · **База:** `ui/` (upstream 0.3831.0 + форк) · **Стенд:** flash-стек
на `:8091`/`:8099` (Apple M4, Chrome 157).

Документ отвечает на три вопроса: что происходит с ответом `/api/run` на клиенте,
где стоят реальные задержки и где может помочь WASM. Серверные замеры взяты из
[`new-test-monilte-v9/OPTIMIZATION-NEXT.md`](../new-test-monilte-v9/OPTIMIZATION-NEXT.md);
клиентские — из кода и микробенчмарка [`ui/wasm/chart-kernel`](ui/wasm/chart-kernel/).

---

## 1. Короткий вывод

| Уровень | Что доминирует | Масштаб |
| --- | --- | --- |
| Сервер | US-метаданные на каждый чарт, `graph.finish` на тяжёлых d3, конверт | 3.5 мс типовой, 37.8 мс на 1.2 МБ |
| Сеть | размер JSON, gzip-fallback, nginx без keepalive/buffering | 1.2 МБ → 100 КБ zstd |
| Клиент, парсинг | **двойной `JSON.parse` конфига**, 3 полных обхода дерева, `JSONfn` для editor-чартов | O(payload), на 1.2 МБ — единицы мс и мусор в heap |
| Клиент, рендер | Highcharts SVG: 5869 точек = тысячи узлов/path | десятки–сотни мс, WASM не помогает |

**WASM:** для JSON→JS-объекты он не нужен — нативный `JSON.parse` быстрее, как только
результат должен стать JS-объектами. Прототип
[`chart-kernel`](ui/wasm/chart-kernel/) подтверждает: сканирование NDJSON на WASM
быстрое (0.04 мс на 3 МБ), но JS-скан того же батча — 0.36 мс, то есть **выигрыш
0.3 мс на дашборд**; числовые ядра на 23k значений дают 0.04 → 0.00 мс. Это шум.
WASM имеет смысл только для zstd-декодирования там, где нет нативного
`DecompressionStream('zstd')`, либо для >1 млн чисел в одном чарте — сейчас таких
профилей нет.

---

## 2. Путь ответа на клиенте

```
POST /api/run|/batch|/batch/stream
  │
  ├─ axios JSON.parse ответа ...................... браузер, нативно
  ├─ processNode() ................................ node.ts
  │    ├─ JSON.parse(config)                       ← 1-й раз
  │    ├─ JSON.parse / JSONfn.parse(config)        ← 2-й раз
  │    ├─ JSON.parse(highchartsConfig) / JSONfn
  │    ├─ shouldUseUISandbox(config|library|data)  ← 3 полных обхода
  │    ├─ unwrapPossibleFunctions × 3              ← 3 полных обхода (если есть fn)
  │    ├─ processHtmlFields(data|library)          ← 2 полных обхода
  │    ├─ unwrapMarkdown / unwrapMarkup            ← ещё обходы config/data
  │    └─ applyChartkitHandlers                    ← точечно
  ├─ ChartKit → Highcharts → SVG/DOM ............. рендер
  └─ ThemeForkApplier (один раз при старте) ....... CSS-переменные
```

Ключевые файлы:

* [`node.ts`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/node.ts)
* [`ui-sandbox.ts`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/ui-sandbox.ts)
* [`charts/index.ts`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts)
* [`chartRunBatch.ts`](ui/src/ui/libs/chartRunBatch.ts)
* [`themeModel.ts`](ui/src/ui/units/service-settings/components/ThemeSettings/themeModel.ts)

---

## 3. Находки по приоритетам

### P0. Конфиг парсится дважды

[`node.ts:143`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/node.ts#L143)
делает `JSON.parse(loaded.config)` только чтобы прочитать `enableJsAndHtml`, а
[`node.ts:152`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/node.ts#L152)
парсит **ту же строку ещё раз** (для editor-чартов — ещё и `JSONfn.parse`, то есть
`eval`-подобный разбор). Для d3/HC конфиг — сотни КБ.

**Что сделать:** один раз разобрать `loaded.config`, взять флаг из результата и
переиспользовать объект; `JSONfn.parse` вызывать только если в строке реально есть
функции (быстрая проверка `indexOf` по маркерам). Ожидаемо: −30…50 % времени парсинга
конфига на чарт, меньше пиков heap. Риск низкий — контракт не меняется.

### P0. Три полных обхода ради проверки, которой обычно нет

[`node.ts:163–165`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/node.ts#L163-L165)
вызывает `shouldUseUISandbox` для `config`, `libraryConfig` и **`data`**. Каждый вызов
— рекурсивный обход всех ключей и массивов
([`ui-sandbox.ts:436`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/ui-sandbox.ts#L436)).
Для scatter-чарта это проход по 5869 точкам × 3.

**Что сделать:** один смешанный обход, который ищет сразу `WRAPPED_FN_KEY`/`WRAPPED_HTML_KEY`
и возвращает флаги; для wizard/QL-типов (`isNewWizard`, `isQL`) проверять только
`libraryConfig` — функции в данных там невозможны. Ожидаемо: 2–3 прохода по payload
исчезают, на 1.2 МБ — единицы мс и заметно меньше GC.

### P1. `processHtmlFields` проходит данные второй раз

[`node.ts:198`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/node.ts#L198)
рекурсивно обходит `data` (и `libraryConfig`) и переписывает строки через `set`.
Условие входа — `isPotentiallyUnsafeChart(loadedType) || config.useHtml`; для
unsafe-типов это происходит всегда.

**Что сделать:** объединить с проверкой из P0 (один проход ищет и html, и fn), а
`escape` строк применять только к полям, которые реально попадут в HTML; либо
вынести в worker для тяжёлых payload. Риск средний — легко изменить экранирование,
нужен golden-тест на `escape`.

### P1. Стрим: string concat + slice на каждой строке

[`charts/index.ts:1188`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts#L1188)
делает `buffer += decoder.decode(value)`, затем в цикле
[`buffer.slice(0, newline)`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts#L1191)
и `buffer = buffer.slice(...)` — то есть копирует остаток буфера на каждой строке.
На 64 событиях это O(n²) по хвосту; на типовом дашборде (21 событие, 0.5–3 МБ) —
незаметно, на больших ответах — заметно.

**Что сделать:** хранить массив чанков и курсор (без пересборки строки), либо
`TextDecoderStream` + накопление только неполной строки, либо байтовый сканер
(прототип [`chart-kernel`](ui/wasm/chart-kernel/) умеет находить границы строк и
`index`/`status` без декодирования всего чанка). Это единственное место, где WASM
теоретически оправдан, но выигрыш — доли мс при текущих объёмах.

### P1. `proxy_buffering off` и нет keepalive к монолиту

[`nginx/nginx.conf`](nginx/nginx.conf) выключает буферизацию для **всех** трёх
маршрутов, хотя она нужна только `/api/run/batch/stream`. Для `/api/run` и
`/api/run/batch` это лишние мелкие записи в сокет и backpressure на большом JSON.
Плюс `proxy_pass http://host.docker.internal:8099` без `upstream`-блока — nginx
ходит в upstream по HTTP/1.0 и **не переиспользует соединения** (кроме stream, где
явно включён 1.1).

**Что сделать:** оставить `proxy_buffering off` только у stream; завести
`upstream datalens { server host.docker.internal:8099; keepalive 32; }` и
`proxy_http_version 1.1` для остальных. Ожидаемо: меньше TCP-хендшейков на
дашборде с контролами/fallback-запросами, ровнее latency. Риск низкий.

### P2. `tracePaint`/`runTrace` читают localStorage на каждый чарт

[`charts/index.ts:914`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts#L914)
проверяет `localStorage.getItem('dl-run-trace')` при каждом событии, а `tracePaint`
делает это ещё и внутри `requestAnimationFrame`. Это синхронное чтение на main thread,
пусть и дешёвое. Флаг можно прочитать один раз при инициализации провайдера.

### P2. `JSON.parse` логов с reviver

[`charts/index.ts:199`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts#L199)
парсит логи с reviver ради трёх специальных значений (`NaN`, `Infinity`). Reviver
замедляет разбор в разы; логи приходят только в editor-режиме, но там конфиг и так
большой. Сначала обычный `JSON.parse`, и только если в строке есть
`__ee_special_value__` — повторный разбор/замена.

### P2. Тема: 4 × ~200 переменных на каждое применение

[`themeToCss`](ui/src/ui/units/service-settings/components/ThemeSettings/themeModel.ts#L500)
строит 4 набора (light/dark/hc) и ~800 деклараций `!important`; `applyTheme`
пересобирает их при каждом переключении. Это происходит не на каждый чарт, а при
смене темы/старте, поэтому это не горячий путь; оптимизировать стоит только если
появятся жалобы на мигание темы.

### P2. Prefetch-карта не ограничена

[`entryPrefetch.ts`](ui/src/ui/libs/entryPrefetch.ts) хранит `Map<entryId, Promise>` и
удаляет запись только при потреблении или ошибке. При долгом ховере по многим
карточкам карта растёт. Ограничить LRU на 20–50 записей.

---

## 4. Что не ускорить на клиенте

* **Highcharts-рендер.** 5869 точек scatter — это SVG-path на каждую точку/серию.
  WASM не касается DOM. Рычаги: `boost`/canvas-рендер, даунсэмплинг на сервере или
  в chartkit, ограничение `dataLabels`.
* **React-ререндер дашборда.** Уже есть батчинг NDJSON-событий на 16 мс
  (`STREAM_RENDER_BATCH_MS`), чтобы не рендерить дашборд на каждую строку. Дальше —
  только мемоизация виджетов и меньше обновлений стора.
* **JSON → JS-объекты.** Нативный `JSON.parse` — это C++ в V8; WASM-парсер должен
  материализовать те же объекты через границу, что обычно медленнее.

---

## 5. WASM-прототип: что померили

Модуль: [`ui/wasm/chart-kernel`](ui/wasm/chart-kernel/) (Rust, 17 КБ wasm, без
зависимостей и wasm-bindgen). Два ядра:

* `scan_ndjson(bytes) -> [line_start, line_len, index, status]` — разбор конверта
  NDJSON без `JSON.parse`;
* `series_stats(f64[]) -> [min, max, sum]`.

Бенчмарк `node bench.mjs 21 5869` (3.08 МБ NDJSON, 21 событие):

| Операция | Время |
| --- | ---: |
| `JSON.parse` каждой строки (baseline приложения) | 13.74 мс |
| JS-скан `index`/`status` без парсинга | 0.36 мс |
| WASM-скан конверта | **0.04 мс** |
| min/max/sum, 23 476 f64, JS | 0.04 мс |
| min/max/sum, 23 476 f64, WASM + копирование | **0.00 мс** |

Вывод: WASM в 8× быстрее JS-скана, но **абсолютная экономия — 0.3 мс на 3 МБ**, и
она исчезает, как только приложению всё равно нужен `JSON.parse` тела. Числовые
ядра на таких объёмах не нужны. Модуль оставлен как воспроизводимый эксперимент и
заготовка для двух сценариев: (а) zstd-декодер для браузеров без нативного
`DecompressionStream('zstd')`, (б) байтовый line-splitter, если поток вырастет до
сотен событий на дашборд. В основной бандл он не подключён.

---

## 6. Порядок работ

1. **P0:** убрать двойной `JSON.parse` конфига, объединить проверки sandbox/html
   в один проход. Это дешёвые правки в `node.ts`, эффект — на каждом чарте.
2. **P1:** nginx — buffering только для stream, upstream keepalive.
3. **P1:** стрим — байтовый line-splitter без `buffer += slice` (можно на JS,
   WASM не обязателен).
4. **P2:** флаг trace один раз, LRU для prefetch, логи без reviver.
5. **Сервер:** P0/P0b/P1 из `OPTIMIZATION-NEXT.md` (US-кэш, distinct-кэш,
   typed-контролы) — они дают больше, чем весь клиентский парсинг.

## 7. Как воспроизвести

* Трассировка клиента: `localStorage.setItem('dl-run-trace', '1')`, затем
  `window.__DL_RUN_TRACE` в консоли — там `enqueue/flush/stream_*_paint`.
* WASM-бенчмарк: `cd ui/wasm/chart-kernel && ./build.sh && node bench.mjs`.
* Серверные стадии: `/debug/stages` и `dl_timing` из лога монолита (см.
  `OPTIMIZATION-NEXT.md`).
