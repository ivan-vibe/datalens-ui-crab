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
[`chart-kernel`](ui/wasm/chart-kernel/) на 3.08 МБ NDJSON: WASM-скан конверта —
4.9 мс, полный `JSON.parse` строк — 13.5 мс, но **end-to-end с разбором тел** —
18.3 мс, то есть медленнее текущего пути: копирование в wasm-память и декодирование
каждого тела съедают выигрыш сканера. JS-скан метаданных — 0.36 мс, им уже можно
пренебречь. Подробности и цифры — в §5.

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

### P2. Стрим: `buffer +=` и `slice` выглядят страшно, но не тормозят

[`charts/index.ts:1188`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts#L1188)
делает `buffer += decoder.decode(value)`, затем
[`buffer.slice(0, newline)`](ui/src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts#L1191)
и `buffer = buffer.slice(...)`. На вид это O(n²) по хвосту буфера, но в V8
`String.prototype.slice` для больших строк возвращает `SlicedString` — копирования
нет, только объект-обёртка. Замер на 64 строках / 2.93 МБ: старый цикл 0.05 мс,
вариант с курсором без пересборки строки — 0.05 мс. Разницы нет.

**Что сделать:** ничего. Декодирование и `JSON.parse` каждой строки — единственная
реальная работа, и она нужна по контракту. Оптимизировать имеет смысл только если
число событий вырастет на порядок; тогда — воркер и байтовый сканер, не раньше.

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

* `scan_ndjson(bytes) -> [line_start, line_len, index, status, body_start, body_len]`
  — находит границы строк и тела без `JSON.parse`;
* `series_stats(f64[]) -> [min, max, sum]`.

Бенчмарк `node bench2.mjs 21 5869` (3.08 МБ NDJSON, 21 событие, 5869 точек в теле):

| Операция | Время |
| --- | ---: |
| Текущий путь: decode + split + `JSON.parse(line)` | 13.5 мс |
| JS-скан `index`/`status` без разбора тел | 0.36 мс |
| WASM-скан конверта, буфер уже в памяти | 4.9 мс |
| WASM-скан + `JSON.parse` только тела (копия чанка) | **18.3 мс** |
| Копирование 3 МБ в wasm-память | 0.05 мс |

Почему WASM-скан не выигрывает end-to-end:

1. Тело всё равно нужно превратить в JS-объекты, а это те же ~13 мс
   `JSON.parse`; сканер экономит только разбор конверта (`index`/`status`).
2. Декодировать каждое тело отдельным `TextDecoder.decode()` дороже, чем один
   `decode()` всего чанка (в текущем коде) — на 21 событии это ~4 мс.
3. Копирование чанка в `WebAssembly.Memory` и обратно не бесплатное; `JSON.parse`
   из строки JS-движка работает с уже существующей строкой.

Поэтому модуль **не подключён к бандлу**. Он оставлен как воспроизводимый
эксперимент и заготовка для двух сценариев, где WASM действительно может быть
полезен: (а) zstd-декодер для браузеров без нативного
`DecompressionStream('zstd')`; (б) байтовый line-splitter, если поток вырастет до
сотен событий на дашборд.

### Общая память (SharedArrayBuffer)

`SharedArrayBuffer`/`WebAssembly.Memory({shared: true})` убирают копирование между
**воркерами**, но не решают главную задачу: JS-объекты чарта не могут жить в
разделяемой памяти. Main thread не может блокироваться на `Atomics.wait`, поэтому
ему всё равно придётся получить тело и сделать `JSON.parse`/`postMessage`.
Сценарий, где SAB оправдан: два воркера — сетевой (пишет байты в ring buffer) и
разборщик (читает через `Atomics.waitAsync`), а main thread получает только готовые
объекты. Это архитектура «worker offload», а не «WASM ускоряет парсинг»: выигрыш
здесь — не CPU, а отсутствие длинных задач на main thread. Для текущих 0.5–3 МБ на
дашборд это можно сделать и на чистом JS, без wasm.

### Если всё-таки хочется WASM: три сценария по убыванию смысла

1. **Worker offload (без WASM).** Перенести `fetch` + `decode` + `JSON.parse` в
   воркер, на main оставить только применение результатов и рендер. Это убирает
   длинные задачи с main thread; SAB нужен только чтобы не копировать чанки между
   двумя воркерами. WASM здесь не обязателен — узкое место не CPU, а блокировка
   UI-потока.
2. **Колоночный путь для таблиц (>50–100k строк).** Сервер отдаёт не массив
   объектов, а колонки (Arrow IPC или свой бинарный формат: `f64[]`, offset-массивы
   строк), воркер/wasm сортирует и фильтрует индексы, UI рендерит только видимые
   строки. Вот здесь `sort_unstable_by` по `Float64Array` и фильтры на wasm реально
   быстрее JS-компараторов. Цена — новый протокол, виртуализированная таблица и
   отказ от текущего формата `rows: [{cells: [...]}]`. Это фича, а не «небольшой
   модуль».
3. **zstd-декодер.** Нужен только браузерам, которые не умеют
   `Content-Encoding: zstd` в сетевом стеке. Сервер уже отдаёт zstd при
   `Accept-Encoding: zstd`; для современных браузеров декодирование делает `fetch`,
   и wasm-модуль на 200–300 КБ только ухудшит загрузку.

SIMD-сканер NDJSON и «ускорить JS-скан» в этот список не входят: замеры выше
показывают, что скан — не бутылочное горлышко, а `JSON.parse` тела и рендер
остаются на месте.

---

## 5.1. Что уже реализовано (2026-11-23)

В `ui/` внесены безопасные правки без изменения контрактов:

* `node.ts` — конфиг парсится один раз; `JSONfn.parse` включается только при
  наличии `"__wrappedFn__"`; проверки sandbox пропускаются для wizard/QL, кроме
  явно unsafe-типов;
* `charts/index.ts` — флаг `dl-run-trace` читается один раз, `tracePaint` не
  создаёт `requestAnimationFrame`, если трассировка выключена; `JSON.parse` логов
  без reviver, если в строке нет `__ee_special_value__`;
* `entryPrefetch.ts` — карта предзагрузок ограничена 32 записями.

Сборка: `pnpm run build` в `research/datalens-ui-src`, dist скопирован в живой
контейнер. Проверка в headless Chrome на `:8091`: scatter, area и table
отрисовываются, `/api/run` 200, ошибок в консоли нет. Время до первого `svg path`:
scatter 96 мс, area 85 мс, table 384 мс. Цифры — на демо-чартах 17–41 КБ, поэтому
это проверка отсутствия регрессий, а не замер выигрыша.

## 5.2. Второй заход: i18n и тема (2026-11-23)

CPU-профиль загрузки scatter-чарта до правок показывал **18.3% активного времени в
`getKeyset`**: `@gravity-ui/i18n@1.8.0` на каждый перевод делает
`Object.keys(languageData).length` и `Object.keys(keyset).length`, то есть обходит
ключи всех кейсетов. Добавлен кэш переводов в `src/i18n/utils.ts`
(`installTranslationCache`, ключ `lang|keyset|key|params`) и тот же кэш для
отдельного инстанса ChartKit i18n. После пересборки `getKeyset` исчез из топа
профиля; активных сэмплов 492–510 против 515, но сама i18n-работа больше не
доминирует.

Осторожно: кэш патчит приватный `_i18n` у `@gravity-ui/i18n`. Версия зафиксирована
в `pnpm-lock.yaml`; при обновлении пакета проверить, что метод не переименован.

Тема: `fetchThemeState` теперь дедуплицирует одновременные запросы, а
`ThemeForkApplier` не ходит в `/api/themes` до аутентификации (`DL.USER_ID`).
Было `401 + 200 + 200`, стало два `200` (две полные загрузки страницы), 401 ушёл.

Что осталось в профиле после этого: React/Highcharts (`vendors.js`), DOM
(`appendChild`, `getBoundingClientRect`) и рендер. Следующие кандидаты:

1. **Highcharts для больших серий** — анимации/маркеры/boost, только с A/B по
   скриншотам.
2. **Layout**: `BackgroundTable` и `collectDimensions` вызывают
   `getBoundingClientRect` на каждый рендер/ресайз; замерить и дебаунсить.
3. **Nginx**: `Cache-Control: immutable` для `/build/*` (имена с хэшем), keepalive
   к монолиту, `proxy_buffering` только для stream.
4. **Editor-чарты**: `unwrapPossibleFunctions` создаёт `Promise.all` на каждый узел
   и `processHtmlFields` делает ещё проход; объединить в один синхронный скан.
5. **Сервер**: P0/P0b/P1 из `OPTIMIZATION-NEXT.md` — US-кэш и distinct-кэш дают
   больше, чем остаток клиентской работы.

## 5.3. Layout и nginx (2026-11-23)

**BackgroundTable.** Полностью убирать замер тела нельзя: `getTableSizes` читает
ширины `<thead>`, но сама таблица имеет auto-layout, поэтому ширины ячеек шапки
зависят от содержимого body/footer. «Мерить только шапку» изменило бы ширины колонок.
Безопасная часть сделана: `requestAnimationFrame` отменяется при следующем изменении
`props.data`, поэтому несколько обновлений в одном кадре не вызывают повторный
layout. Замеров `getBoundingClientRect` на демо-таблице стало 19 вместо 35; ширины
колонок и 30 строк не изменились.

**Nginx.** Добавлены `expires 1y` для content-hashed каталогов `/build/js/`,
`/build/css/`, `/build/assets/` и worker-файлов. Манифесты
(`/build/assets-manifest.json`, `/build/manifest.json`) и `/build/i18n/data.json`
намеренно не кэшируются: их имена не меняются между сборками. Использован `expires`,
а не `add_header`, чтобы не потерять унаследованные CORS-заголовки; `immutable` не
добавлен по той же причине. Проверено: хэшированный JS/worker получают
`Cache-Control: max-age=31536000`, манифест — без cache-заголовков, отсутствующий
файл — 404, HTML остаётся `no-store`.

Важно: A/B показал, что **прироста от этого нет** — Chrome и на старом образе
(без `Cache-Control`, только `Last-Modified`/`ETag`) отдавал `dl-main` со второй
страницы из disk cache, 0 байт по сети. Заголовок оставлен как явная политика, а не
как оптимизация.

**Editor-чарты — не сделано.** Полный переход на «один синхронный скан + async по
найденным `__wrappedFn__`» меняет семантику: `unwrapPossibleFunctions` обходит дерево
через вложенные `Promise.all`, а `getUnwrappedFunction` асинхронно поднимает
QuickJS-песочницу и библиотеки; порядок/ошибки и `options.totalTimeLimit` могут
отличаться. Без editor-чарта в демо-данных это нельзя проверить, поэтому правка
отложена. Безопасный микровариант (не создавать промисы для примитивов) даёт мало:
основная аллокация — массивы точек, а не примитивы.

## 5.4. A/B-проверка: старый образ против текущей сборки

Метод: два dist по очереди кладутся в один и тот же контейнер, `docker restart`,
4 раунда с чередованием порядка, медианы. Метрики — время до первого селектора и
суммарное активное CPU по `Profiler` (сэмплы без `(idle)`/`(program)`).

| Страница | Метрика | Старый dist | Новый dist | Δ |
| --- | --- | ---: | ---: | ---: |
| scatter | paint | 120 мс | 126 мс | +5% (шум) |
| scatter | active CPU | 288.7 мс | 269.4 мс | **−6.7%** |
| table | paint | 477 мс | 403 мс | **−15.5%** |
| table | active CPU | 298.3 мс | 231.2 мс | **−22.5%** |

Вывод: реальный выигрыш есть на таблице (i18n-кэш + меньше повторных замеров
`BackgroundTable`). На scatter выигрыш по CPU небольшой, по времени до отрисовки —
в пределах шума. Nginx-кэш на втором открытии страницы разницы не дал: Chrome и так
использовал эвристический кэш.

## 5.5. Демо-дашборд `qvnkqzm0wstyf`: почему ~400–500 мс

Страница `/qvnkqzm0wstyf-datalens-demo`: `load` — 169–176 мс, но первый чарт
появляется на **477–550 мс**. То есть 400+ — это не загрузка страницы, а
инициализация дашборда + рендер 18 чартов.

Каскад (один из замеров):

```
0–35    HTML (TTFB 34 мс)
41–90   runtime/vendors/dl-main + CSS
72–77   dash-page chunk
91–99   /api/dash/v1/dashboards/...
102–179 /gateway/root/mix/batchRenderMarkdown (77 мс; curl: 33–71 мс на 43 КБ)
176–235 long task 59 мс (обработка markdown + init)
236–241 /gateway/root/us/getWorkbook
249–405 18 × /api/run (single)
341–400 long task 59 мс (рендер/лейаут чартов)
~477    первый чарт в DOM
```

Профиль первых 650 мс: `getBoundingClientRect` — **22.7 мс** top-self, GC — 18 мс,
два long task по 59 мс. Сеть не доминирует: `/api/run` на сервере 3–5 мс,
`batchRenderMarkdown` — 33–71 мс.

### Что проверили A/B

1. **Markdown вне критического пути.** `MarkdownProvider.init` перестал ждать
   `await`, текстовые виджеты ждут общий промис. Результат: первый `/api/run`
   стартует на ~70 мс раньше (262 против 333 мс), но **первый чарт не ускоряется**
   (503 против 486 мс), а текст появляется позже (344 против 305 мс). Запросы
   начинают конкурировать с markdown-запросом и long task, суммарное время не
   падает. Изменение откатано.
2. **Batch/stream.** На том же стенде: single 486 мс, batch 483–520 мс, stream
   477–482 мс. Выигрыш в пределах шума (5–10 мс), включать по умолчанию не стали.
3. **Nginx-кэш.** На повторном открытии браузер и так брал `dl-main` из disk cache;
   разницы нет.

Вывод: на этой странице узкое место — **main-thread рендер и лейаут** (два long task
по 59 мс, `getBoundingClientRect` 22.7 мс), а не порядок сетевых запросов. Дальше
имеет смысл разбирать дашбордный grid/лейаут и React-рендер 33 виджетов, а не
переставлять markdown и батчи.

## 5.6. Что именно съедает 400 мс на демо-дашборде

Профиль окна рендера (200–600 мс) со source-map развёрткой и Chrome trace:

| Метрика | Время |
| --- | ---: |
| main-thread RunTask | ~231 мс |
| FunctionCall | 65 мс |
| UpdateLayoutTree (style) | 33 мс |
| Layout | 26 мс |
| GC (scavenger + marking) | ~70 мс |
| RasterTask | 44 мс |

Топ вызовов `getBoundingClientRect` (по стеку, 150–700 мс), с разворотом в исходники:

| Источник | Вызовов |
| --- | ---: |
| Gravity Charts: `useAxis/y-axis`, `x-axis`, `prepare-legend`, `Tooltip`, `chart/text`, `common` | ~119 |
| Наша таблица: `Table/utils.ts` `getTableSizes` / `usePreparedTableData.measureElement` | ~45 |
| `AdaptiveTabs.collectDimensions` (табы шапки) | ~46 |
| `YCSelect._updateControlWidth` | ~20 |
| `FixedHeader` / `Title` | ~34 |

Второй long task (341–400 мс) — это в основном измерение текста осями/легендой Gravity Charts,
`getPropertyValue` (чтение CSS-переменных), React DOM и `measureElement` таблицы.

Проверки:

* **Кэш `computeColorFromToken`** (убирает append+`getComputedStyle` на каждый виджет):
  A/B дал 0% на scatter и ~2% на table — в пределах шума, откатил.
* **Viewport 600 / 1000 / 2200 px**: CPU 316 / 341 / 390 мс, SVG 94 / 134 / 136.
  То есть виджеты ниже экрана всё равно монтируются и меряются; их ленивое
  монтирование — единственный оставшийся крупный рычаг (~50–70 мс), но меняет
  поведение экспорта/печати и требует IntersectionObserver-обёртки.
* **`content-visibility: auto`** на grid-item: CPU не изменился, paint в пределах шума.
* **Prefetch чартов и ранний `/api/run/batch`**: данные готовы к 129 мс, но первый
  чарт не ускоряется — после grid доминирует рендер, а не сеть (§5.5).

Вывод: 400 мс — это стоимость 16–18 интерактивных Gravity Charts на main thread,
а не запросов. Малыми правками JS её не снять; нужна либо ленивая отрисовка
off-screen виджетов, либо облегчение самого chart-рендера.

## 5.7. Путь рендера чарта и цена замены движка

Код:

```
dash widget
  → ChartWrapper / ChartKitAdapter
  → getChartkitType():  d3 → gravity-charts, timeseries → yagr, graph → highcharts
  → getOpensourceChartKitData()
       gravity: cloneDeep(loadedData) → getGravityChartsChartKitData()
                merge({}, defaults, widgetData) → ChartData
       yagr:    canvas-рендерер (@gravity-ui/yagr)
  → GravityChartsPlugin (React.lazy) → @gravity-ui/charts → SVG
```

Важные факты:

* **Yagr уже в бандле и рисует в Canvas**, но подключён только к `timeseries` (QL). Для
  `d3` используется Gravity Charts на SVG.
* На каждый gravity-чарт делается `cloneDeep(loadedData)` и затем
  `merge({}, chartWidgetData, widgetData)` — два глубоких копирования данных.
  Синтетический замер на 5 МБ: `cloneDeep` 37 мс, `merge` 51 мс.
* В ChartKit нет воркеров/`OffscreenCanvas`: весь рендер идёт на main thread.

Замер стоимости рисования (16 чартов в 400×300, только геометрия и оси):

| Точек на чарт | Canvas 2D | SVG + DOM | Разница |
| ---: | ---: | ---: | ---: |
| 1 000 | 3 мс | 23 мс | ~7.7× |
| 5 869 | 14 мс | 138 мс | ~9.9× |

То есть замена SVG-рендера на Canvas — единственный рычаг, который может дать
сотни миллисекунд. WASM для этого не обязателен: Canvas 2D на JS уже в 8–10 раз
быстрее SVG. WASM/GPU имеет смысл только для больших данных и сложной геометрии.

Рекомендуемый прототип: новый `ChartKitPlugin` типа `canvas-charts` для
line/area/scatter, который принимает тот же `ChartData`, рисует в Canvas и
оставляет Gravity Charts для сложных типов. После него — `OffscreenCanvas` в
worker-пуле. Полный WASM-движок — только если canvas-прототип упрётся в CPU.

*[Замеры — синтетический стенд, не интеграция в UI. Живой стенд не менялся.]*

## 6. Порядок работ

1. **P0:** убрать двойной `JSON.parse` конфига, объединить проверки sandbox/html
   в один проход. Это дешёвые правки в `node.ts`, эффект — на каждом чарте.
2. **P1:** nginx — buffering только для stream, upstream keepalive.
3. **P2:** флаг trace один раз, LRU для prefetch, логи без reviver.
4. **Сервер:** P0/P0b/P1 из `OPTIMIZATION-NEXT.md` (US-кэш, distinct-кэш,
   typed-контролы) — они дают больше, чем весь клиентский парсинг.

## 7. Как воспроизвести

* Трассировка клиента: `localStorage.setItem('dl-run-trace', '1')`, затем
  `window.__DL_RUN_TRACE` в консоли — там `enqueue/flush/stream_*_paint`.
* WASM-бенчмарк: `cd ui/wasm/chart-kernel && ./build.sh && node bench2.mjs`.
* Серверные стадии: `/debug/stages` и `dl_timing` из лога монолита (см.
  `OPTIMIZATION-NEXT.md`).
