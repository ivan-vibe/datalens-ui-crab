# Исходники форка (папка `ui/`)

Здесь лежит **полное дерево исходников UI**, из которого собран `dist/` этого
репозитория: upstream DataLens UI + изменения форка. Это замена «патч-сета»:
не нужно накатывать diff на чужой checkout — дерево собирается как есть.

## Происхождение

| Параметр | Значение |
| --- | --- |
| Upstream | [`datalens-tech/datalens-ui`](https://github.com/datalens-tech/datalens-ui) |
| Базовая версия | `0.3831.0` (образ `ghcr.io/datalens-tech/datalens-ui:0.3831.0`) |
| Upstream-ревизия | `7c06cd198a47ca3b2b18159ca790d6c0e3e0c14e` (из OCI-лейбла базового образа) |
| Снимок | рабочая копия `/Users/ivan/datalens2026/research/datalens-ui-src`, 2026-11-23 |
| Лицензия | Apache-2.0, см. [`LICENSE`](LICENSE) и [`NOTICE`](../NOTICE) |

Это снимок рабочей копии, а не git-форк upstream: истории коммитов upstream здесь
нет. Поэтому в [`NOTICE`](../NOTICE) сохранена атрибуция, а базовые версия/ревизия
зафиксированы в таблице выше и в `Dockerfile`.

## Что не входит в папку

`node_modules/`, `dist/`, `.swc/`, `secrets/`, локальный `.npmrc` — восстанавливаются
или генерируются при сборке и не должны попадать в git. Правила — в
[`.gitignore`](.gitignore).

## Изменения форка

Файлы, добавленные или изменённые относительно upstream (40 файлов):

```
src/server/controllers/themes.ts
src/server/modes/opensource/routes.ts
src/ui/entries/dl-main.tsx
src/ui/libs/chartRunBatch.ts
src/ui/libs/dashboardPrefetch.ts
src/ui/libs/entryPrefetch.ts
src/ui/libs/DatalensChartkit/modules/data-provider/charts/index.ts
src/ui/store/actions/entryContent.ts
src/ui/components/AsideHeaderAdapter/AsideHeaderAdapter.tsx
src/ui/components/AsideHeaderAdapter/Settings/Settings.tsx
src/ui/components/AsideHeaderAdapter/Settings/OptimizationSettings.tsx
src/ui/components/DashKit/DashKit.ts
src/ui/components/Navigation/Base/NavigationBase.js
src/ui/units/service-settings/components/AppearanceSettings/AppearanceSettings.tsx
src/ui/units/service-settings/components/ThemeSettings/*        (18 файлов)
src/ui/units/service-settings/components/UsersList/UsersList.tsx
src/ui/units/dash/containers/Dialogs/Settings/{Settings.tsx,useDashSettings.ts}
src/ui/units/workbooks/components/Table/WorkbookEntriesTable/Row/Row.tsx
src/ui/styles/{theme.scss,variables.scss}
src/i18n-keysets/component.aside-header-settings.view/*
src/i18n/keysets/data.json                                     (генерируется)
```

Коротко по областям:

* **Theme Studio** — `ThemeSettings/*`, `themes.ts`, маршруты `/api/themes*`,
  `AppearanceSettings`, `UsersList`, i18n, стили;
* **пакетная/потоковая загрузка** — `chartRunBatch.ts`,
  `data-provider/charts/index.ts`, `OptimizationSettings`;
* **prefetch** — `entryPrefetch.ts`, `dashboardPrefetch.ts`, карточки дашборда/воркбука;
* **точки монтирования** — `dl-main.tsx`, `AsideHeaderAdapter`, `DashKit`, навигация.

## Сборка

Нужны Node.js 22 и pnpm 10.17.1 (как в `packageManager`). Node 25 больше не
поставляет corepack, поэтому pnpm ставьте отдельно (`npm i -g pnpm@10.17.1`) —
`scripts/build-ui.sh` умеет подхватить `npx pnpm@10.17.1`.

```bash
cd ui
pnpm install --frozen-lockfile
pnpm run build           # i18n:prepare + app-builder build => ui/dist
```

Готовый `ui/dist/` — это тот самый `dist/`, который ожидает корневой
`docker-compose.yml`. Скопировать его без source maps:

```bash
rsync -a --exclude '*.map' ui/dist/ dist/
```

Или одной командой из корня репозитория:

```bash
./scripts/build-ui.sh            # соберёт ui/ и обновит dist/
./scripts/build-ui.sh --keep-maps
```

Проверить, что сборка соответствует релизу, можно по `SHA256SUMS` релизного
`dist.tar.gz` (см. [`PUBLISH.md`](../PUBLISH.md)).
