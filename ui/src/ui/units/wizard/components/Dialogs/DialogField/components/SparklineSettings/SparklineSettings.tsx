import React from 'react';

import {Select, Switch, TextInput} from '@gravity-ui/uikit';
import {useSelector} from 'react-redux';
import {selectDimensionFields} from 'ui/units/wizard/selectors/dataset';
import block from 'bem-cn-lite';
import type {SparklineKind, TableSparklineSettings} from 'shared';

import {DialogFieldRow} from '../DialogFieldRow/DialogFieldRow';

const b = block('sparkline-settings-section');

const KINDS: {id: SparklineKind; title: string}[] = [
    {id: 'bars', title: 'Столбцы'},
    {id: 'line', title: 'Линия'},
    {id: 'area', title: 'Площадь'},
    {id: 'step', title: 'Ступеньки'},
    {id: 'dots', title: 'Точки'},
    {id: 'combo', title: 'Комбо'},
    {id: 'stacked', title: 'Стек'},
    {id: 'heat', title: 'Полоса'},
    {id: 'bullet', title: 'Прогресс'},
    {id: 'deviation', title: 'Отклонение'},
    {id: 'lollipop', title: 'Лолипоп'},
    {id: 'waffle', title: 'Вафля'},
];

const ORDER_OPTIONS = [
    {value: 'main-top', content: 'Слой 1 сверху'},
    {value: 'secondary-top', content: 'Слой 2 сверху'},
];

const LAYER_KINDS = [
    {value: 'bars', content: 'Столбцы'},
    {value: 'line', content: 'Линия'},
    {value: 'area', content: 'Площадь'},
    {value: 'step', content: 'Ступеньки'},
    {value: 'dots', content: 'Точки'},
    {value: 'lollipop', content: 'Лолипоп'},
];

const LAYER_COLORS = [
    {value: '#4FC3F7', content: 'Голубой'},
    {value: '#E57BC0', content: 'Розовый'},
    {value: '#E9A13B', content: 'Оранжевый'},
    {value: '#7BD88F', content: 'Зелёный'},
    {value: '#B794F6', content: 'Фиолетовый'},
];

const PALETTES: {id: string; title: string; colors: string[]}[] = [
    {id: 'pink', title: 'Розовая', colors: ['#E57BC0']},
    {id: 'blue', title: 'Голубая', colors: ['#4FC3F7']},
    {id: 'green', title: 'Зелёная', colors: ['#7BD88F']},
    {id: 'orange', title: 'Оранжевая', colors: ['#E9A13B']},
    {id: 'violet', title: 'Фиолетовая', colors: ['#B794F6']},
    {id: 'red', title: 'Красная', colors: ['#F87060']},
    {id: 'teal', title: 'Бирюзовая', colors: ['#42C6A5']},
];

const HEIGHT_OPTIONS = [
    {value: '24', content: '24 px'},
    {value: '30', content: '30 px'},
    {value: '40', content: '40 px'},
];

/** Minimal shape of a kind, drawn for the picker tiles. */
const Preview: React.FC<{kind: SparklineKind; color?: string; color2?: string}> = ({
    kind,
    color = '#4FC3F7',
    color2 = '#E9A13B',
}) => {
    const w = 64;
    const h = 22;
    const p = 2;
    const points = [3, 7, 4, 11, 8, 14, 10, 16, 12, 9, 15];
    const step = (w - p * 2) / (points.length - 1);
    const max = Math.max(...points);
    const y = (value: number) => p + (1 - value / max) * (h - p * 2);
    const coords = points.map((value, index) => `${p + index * step},${y(value)}`);

    if (kind === 'heat') {
        return (
            <svg width={w} height={h}>
                {points.map((value, index) => (
                    <rect
                        key={index}
                        x={p + index * step - 2}
                        y={p}
                        width={Math.max(3, step - 1)}
                        height={h - p * 2}
                        rx={1}
                        fill={color}
                        fillOpacity={0.2 + 0.8 * (value / max)}
                    />
                ))}
            </svg>
        );
    }
    if (kind === 'bullet') {
        return (
            <svg width={w} height={h}>
                <rect x={p} y={h / 2 - 3} width={w - p * 2} height={6} rx={3} fill="#3A3F45" />
                <rect x={p} y={h / 2 - 3} width={(w - p * 2) * 0.7} height={6} rx={3} fill={color} />
                <rect x={p + (w - p * 2) * 0.45} y={p} width={2} height={h - p * 2} fill="#fff" fillOpacity={0.8} />
            </svg>
        );
    }
    if (kind === 'deviation') {
        return (
            <svg width={w} height={h}>
                <line x1={p} y1={h / 2} x2={w - p} y2={h / 2} stroke="#4A4F55" />
                {points.map((value, index) => {
                    const diff = value - 9;
                    return (
                        <rect
                            key={index}
                            x={p + index * step - 2}
                            y={diff >= 0 ? h / 2 - Math.abs(diff) : h / 2}
                            width={Math.max(2, step - 2)}
                            height={Math.abs(diff)}
                            fill={diff >= 0 ? '#3FB950' : '#F85149'}
                        />
                    );
                })}
            </svg>
        );
    }

    return (
        <svg width={w} height={h}>
            {(kind === 'bars' || kind === 'combo') &&
                points.map((value, index) => (
                    <rect
                        key={index}
                        x={p + index * step - 2}
                        y={y(value)}
                        width={Math.max(2, step - 2)}
                        height={h - p - y(value)}
                        rx={1}
                        fill={kind === 'combo' ? color2 : color}
                    />
                ))}
            {kind === 'area' && (
                <polygon
                    points={`${p},${h - p} ${coords.join(' ')} ${w - p},${h - p}`}
                    fill={color}
                    fillOpacity={0.25}
                />
            )}
            {(kind === 'line' ||
                kind === 'area' ||
                kind === 'combo' ||
                kind === 'dots' ||
                kind === 'step') && (
                <polyline
                    points={coords.join(' ')}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                />
            )}
            {kind === 'dots' &&
                points.map((value, index) => (
                    <circle key={index} cx={p + index * step} cy={y(value)} r={1.6} fill={color} />
                ))}
        </svg>
    );
};

export type SparklineDateField = {guid: string; title: string};

export type SparklineSettingsProps = {
    state: TableSparklineSettings;
    dateFields: SparklineDateField[];
    datasetId?: string;
    showGranularity?: boolean;
    onUpdate: (config: Partial<TableSparklineSettings>) => void;
};

export const SparklineSettings: React.FC<SparklineSettingsProps> = (props) => {
    const {state, dateFields, datasetId, showGranularity = true, onUpdate} = props;
    // The dialog does not always carry the dataset fields, so ask the API directly: the
    // granularity list must never be empty for a measure that can be unfolded.
    const [fetchedFields, setFetchedFields] = React.useState<SparklineDateField[]>([]);
    const [measures, setMeasures] = React.useState<SparklineDateField[]>([]);
    // Dimensions from the wizard state include chart-level fields (e.g. "Order date (1)"),
    // which the dataset /fields list does not have.
    const wizardDimensions = useSelector(selectDimensionFields);
    React.useEffect(() => {
        if (!datasetId) {
            return undefined;
        }
        let alive = true;
        fetch(`/api/v1/datasets/${datasetId}/fields?_=${Date.now()}`, {
            credentials: 'include',
            cache: 'no-store',
        })
            .then((response) => (response.ok ? response.json() : null))
            .then((body) => {
                if (!alive || !body) {
                    return;
                }
                const items: any[] = Array.isArray(body)
                    ? body
                    : body.fields || body.items || body.result_schema || [];
                // Any dimension can be the granularity: a date, but also a category
                // (`manager`, `Delivery service`, ...) — the series is then ordered by it.
                const dates: SparklineDateField[] = items
                    .filter((field) => field.type === 'DIMENSION' && (field.guid || field.id))
                    .map((field) => ({
                        guid: field.guid || field.id,
                        title: field.title || field.name || field.guid,
                    }));
                setFetchedFields(dates);
                setMeasures(
                    items
                        .filter((field) => field.type === 'MEASURE')
                        .map((field) => ({
                            guid: field.guid || field.id,
                            title: field.title || field.name || field.guid,
                        })),
                );
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [datasetId]);

    const availableDates = React.useMemo(() => {
        const map = new Map<string, SparklineDateField>();
        for (const field of [
            ...dateFields,
            ...(wizardDimensions || []).map((field: any) => ({
                guid: field.guid,
                title: field.title,
            })),
            ...fetchedFields,
        ]) {
            if (field.guid) {
                map.set(field.guid, field);
            }
        }
        return Array.from(map.values());
    }, [dateFields, wizardDimensions, fetchedFields]);
    const dateOptions = availableDates.map((field) => ({value: field.guid, content: field.title}));

    // Never leave the granularity looking "disabled": as soon as the dates are known,
    // default to the first one.
    React.useEffect(() => {
        if (state.enabled && !state.dateGuid && showGranularity && availableDates[0]) {
            onUpdate({dateGuid: availableDates[0].guid});
        }
    }, [state.enabled, state.dateGuid, showGranularity, availableDates, onUpdate]);

    return (
        <div className={b()}>
            <DialogFieldRow
                title="Спарклайн в ячейке"
                setting={
                    <Switch
                        checked={state.enabled}
                        onUpdate={(enabled) =>
                            onUpdate(
                                enabled && !state.dateGuid && availableDates[0]
                                    ? {enabled, dateGuid: availableDates[0].guid}
                                    : {enabled},
                            )
                        }
                    />
                }
            />
            {state.enabled ? (
                <React.Fragment>
                    {showGranularity ? (
                        <DialogFieldRow
                            title="Гранулярность"
                            setting={
                                <Select
                                    value={state.dateGuid ? [state.dateGuid] : []}
                                    options={dateOptions}
                                    placeholder="Поле-дата"
                                    onUpdate={(value) => {
                                        const field = availableDates.find(
                                            (item) => item.guid === value[0],
                                        );
                                        onUpdate({
                                            dateGuid: value[0],
                                            granularityTitle: field?.title,
                                        });
                                    }}
                                    width="max"
                                />
                            }
                        />
                    ) : null}
                    <div style={{display: 'flex', flexWrap: 'wrap', gap: 8, margin: '12px 0'}}>
                        {KINDS.map((kind) => {
                            const active = state.kind === kind.id;
                            return (
                                <button
                                    key={kind.id}
                                    type="button"
                                    title={kind.title}
                                    onClick={() => onUpdate({kind: kind.id})}
                                    style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 2,
                                        width: 84,
                                        padding: '6px 4px',
                                        borderRadius: 8,
                                        cursor: 'pointer',
                                        color: active ? '#fff' : 'rgba(255,255,255,0.7)',
                                        background: active ? 'rgba(63,140,255,0.18)' : '#23262b',
                                        border: `1px solid ${active ? '#3f8cff' : '#34383f'}`,
                                    }}
                                >
                                    <Preview
                                        kind={kind.id}
                                        color={state.colors?.[0]}
                                        color2={state.colors?.[1]}
                                    />
                                    <span style={{fontSize: 11}}>{kind.title}</span>
                                </button>
                            );
                        })}
                    </div>
                    {state.kind === 'combo' ? (
                        <React.Fragment>
                            <DialogFieldRow
                                title="Слой 1: столбец"
                                setting={<span style={{color: '#9aa0a6'}}>текущий столбец</span>}
                            />
                            <DialogFieldRow
                                title="Слой 1: тип"
                                setting={
                                    <Select
                                        value={[state.layer1Kind ?? 'bars']}
                                        options={LAYER_KINDS}
                                        onUpdate={(value) => onUpdate({layer1Kind: value[0]})}
                                        width="max"
                                    />
                                }
                            />
                            <DialogFieldRow
                                title="Слой 1: цвет"
                                setting={
                                    <Select
                                        value={[state.layer1Color ?? '#E57BC0']}
                                        options={LAYER_COLORS}
                                        onUpdate={(value) => onUpdate({layer1Color: value[0]})}
                                        width="max"
                                    />
                                }
                            />
                            <DialogFieldRow
                                title="Слой 2: столбец"
                                setting={
                                    <Select
                                        value={state.secondaryGuid ? [state.secondaryGuid] : []}
                                        options={measures.map((field) => ({
                                            value: field.guid,
                                            content: field.title,
                                        }))}
                                        placeholder="Выбери меру"
                                        onUpdate={(value) => {
                                            const measure = measures.find(
                                                (item) => item.guid === value[0],
                                            );
                                            onUpdate({
                                                secondaryGuid: value[0],
                                                secondaryTitle: measure?.title,
                                            });
                                        }}
                                        width="max"
                                    />
                                }
                            />
                            <DialogFieldRow
                                title="Слой 2: гранулярность"
                                setting={
                                    <Select
                                        value={
                                            state.secondaryDateGuid
                                                ? [state.secondaryDateGuid]
                                                : []
                                        }
                                        options={dateOptions}
                                        placeholder="Как у слоя 1"
                                        onUpdate={(value) => {
                                            const field = availableDates.find(
                                                (item) => item.guid === value[0],
                                            );
                                            onUpdate({
                                                secondaryDateGuid: value[0],
                                                secondaryDateTitle: field?.title,
                                            });
                                        }}
                                        width="max"
                                    />
                                }
                            />
                            <DialogFieldRow
                                title="Слой 2: тип"
                                setting={
                                    <Select
                                        value={[state.layer2Kind ?? 'line']}
                                        options={LAYER_KINDS}
                                        onUpdate={(value) => onUpdate({layer2Kind: value[0]})}
                                        width="max"
                                    />
                                }
                            />
                            <DialogFieldRow
                                title="Порядок слоёв"
                                setting={
                                    <Select
                                        value={[state.layerOrder ?? 'main-top']}
                                        options={ORDER_OPTIONS}
                                        onUpdate={(value) =>
                                            onUpdate({
                                                layerOrder: value[0] as
                                                    | 'main-top'
                                                    | 'secondary-top',
                                            })
                                        }
                                        width="max"
                                    />
                                }
                            />
                            <DialogFieldRow
                                title="Слой 2: цвет"
                                setting={
                                    <Select
                                        value={[state.layer2Color ?? '#4FC3F7']}
                                        options={LAYER_COLORS}
                                        onUpdate={(value) => onUpdate({layer2Color: value[0]})}
                                        width="max"
                                    />
                                }
                            />
                        </React.Fragment>
                    ) : null}
                    {state.kind === 'waffle' ? (
                        <DialogFieldRow
                            title="Точек"
                            setting={
                                <TextInput
                                    value={String(state.wafflePoints ?? 50)}
                                    onUpdate={(value) => {
                                        const count = Number(value);
                                        if (Number.isFinite(count)) {
                                            onUpdate({
                                                wafflePoints: Math.max(1, Math.min(400, Math.round(count))),
                                            });
                                        }
                                    }}
                                    size="m"
                                />
                            }
                        />
                    ) : null}
                    <DialogFieldRow
                        title="Максимум точек"
                        setting={
                            <TextInput
                                value={String(state.maxPoints ?? 0)}
                                onUpdate={(value) => {
                                    const count = Number(value);
                                    if (Number.isFinite(count)) {
                                        onUpdate({maxPoints: Math.max(0, Math.round(count))});
                                    }
                                }}
                                placeholder="0 — без ограничения"
                                size="m"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Итог в подсказке"
                        setting={
                            <Select
                                value={[state.totalMode ?? 'none']}
                                options={[
                                    {value: 'none', content: 'Не показывать'},
                                    {value: 'sum', content: 'Сумма'},
                                    {value: 'avg', content: 'Среднее'},
                                ]}
                                onUpdate={(value) =>
                                    onUpdate({totalMode: value[0] as 'none' | 'sum' | 'avg'})
                                }
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Подсказки при наведении"
                        setting={
                            <Switch
                                checked={Boolean(state.tooltips)}
                                onUpdate={(tooltips) => onUpdate({tooltips})}
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Сортировать по"
                        setting={
                            <Select
                                value={state.sortGuid ? [state.sortGuid] : []}
                                options={measures.map((field) => ({
                                    value: field.guid,
                                    content: field.title,
                                }))}
                                placeholder="Не сортировать"
                                onUpdate={(value) => onUpdate({sortGuid: value[0]})}
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Направление"
                        setting={
                            <Select
                                value={[state.sortDirection ?? 'desc']}
                                options={[
                                    {value: 'desc', content: 'По убыванию'},
                                    {value: 'asc', content: 'По возрастанию'},
                                ]}
                                onUpdate={(value) =>
                                    onUpdate({sortDirection: value[0] as 'asc' | 'desc'})
                                }
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Цвета"
                        setting={
                            <Select
                                value={[
                                    PALETTES.find(
                                        (palette) =>
                                            palette.colors.join(',') === state.colors.join(','),
                                    )?.id ?? 'pink',
                                ]}
                                options={PALETTES.map(({id, title}) => ({value: id, content: title}))}
                                onUpdate={(value) => {
                                    const palette = PALETTES.find((item) => item.id === value[0]);
                                    if (palette) {
                                        onUpdate(
                                            state.kind === 'combo'
                                                ? {
                                                      colors: palette.colors,
                                                      layer1Color:
                                                          palette.colors[0] ?? state.layer1Color,
                                                      layer2Color:
                                                          palette.colors[1] ??
                                                          palette.colors[0] ??
                                                          state.layer2Color,
                                                  }
                                                : {colors: palette.colors},
                                        );
                                    }
                                }}
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Высота"
                        setting={
                            <Select
                                value={[String(state.height ?? 30)]}
                                options={HEIGHT_OPTIONS}
                                onUpdate={(value) => onUpdate({height: Number(value[0])})}
                                width="max"
                            />
                        }
                    />
                </React.Fragment>
            ) : null}
        </div>
    );
};
