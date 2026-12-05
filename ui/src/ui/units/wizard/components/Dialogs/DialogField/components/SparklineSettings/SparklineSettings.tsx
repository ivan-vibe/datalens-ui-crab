import React from 'react';

import {Select, Switch, TextInput} from '@gravity-ui/uikit';
import {i18n} from 'i18n';
import {useSelector} from 'react-redux';
import {selectDimensionFields, selectMeasures} from 'ui/units/wizard/selectors/dataset';
import block from 'bem-cn-lite';
import type {SparklineKind, TableSparklineSettings} from 'shared';

import {DialogFieldRow} from '../DialogFieldRow/DialogFieldRow';

const b = block('sparkline-settings-section');

const KINDS: {id: SparklineKind; title: string}[] = [
    {id: 'bars', title: i18n('wizard', 'sparkline_kind_bars')},
    {id: 'line', title: i18n('wizard', 'sparkline_kind_line')},
    {id: 'area', title: i18n('wizard', 'sparkline_kind_area')},
    {id: 'step', title: i18n('wizard', 'sparkline_kind_step')},
    {id: 'dots', title: i18n('wizard', 'sparkline_kind_dots')},
    {id: 'combo', title: i18n('wizard', 'sparkline_kind_combo')},
    {id: 'stacked', title: i18n('wizard', 'sparkline_kind_stacked')},
    {id: 'heat', title: i18n('wizard', 'sparkline_kind_heat')},
    {id: 'bullet', title: i18n('wizard', 'sparkline_kind_bullet')},
    {id: 'deviation', title: i18n('wizard', 'sparkline_kind_deviation')},
    {id: 'compare', title: i18n('wizard', 'sparkline_kind_compare')},
    {id: 'lollipop', title: i18n('wizard', 'sparkline_kind_lollipop')},
    {id: 'waffle', title: i18n('wizard', 'sparkline_kind_waffle')},
];

const ORDER_OPTIONS = [
    {value: 'main-top', content: i18n('wizard', 'sparkline_order_main_top')},
    {value: 'secondary-top', content: i18n('wizard', 'sparkline_order_secondary_top')},
];

const LAYER_KINDS = [
    {value: 'bars', content: i18n('wizard', 'sparkline_kind_bars')},
    {value: 'line', content: i18n('wizard', 'sparkline_kind_line')},
    {value: 'area', content: i18n('wizard', 'sparkline_kind_area')},
    {value: 'step', content: i18n('wizard', 'sparkline_kind_step')},
    {value: 'dots', content: i18n('wizard', 'sparkline_kind_dots')},
    {value: 'lollipop', content: i18n('wizard', 'sparkline_kind_lollipop')},
];

const LAYER_COLORS = [
    {value: '#4FC3F7', content: i18n('wizard', 'sparkline_color_blue')},
    {value: '#E57BC0', content: i18n('wizard', 'sparkline_color_pink')},
    {value: '#E9A13B', content: i18n('wizard', 'sparkline_color_orange')},
    {value: '#7BD88F', content: i18n('wizard', 'sparkline_color_green')},
    {value: '#B794F6', content: i18n('wizard', 'sparkline_color_purple')},
];

const ColorSwatches: React.FC<{value?: string; onChange: (color: string) => void}> = ({
    value,
    onChange,
}) => (
    <div style={{display: 'flex', gap: 6, alignItems: 'center'}}>
        {LAYER_COLORS.map(({value: color, content}) => (
            <button
                key={color}
                type="button"
                title={content}
                aria-label={content}
                onClick={() => onChange(color)}
                style={{
                    width: 20,
                    height: 20,
                    padding: 0,
                    borderRadius: 4,
                    border: value === color ? '2px solid #fff' : '1px solid rgba(0,0,0,.35)',
                    background: color,
                    cursor: 'pointer',
                    boxShadow: value === color ? '0 0 0 2px rgba(255,255,255,.25)' : undefined,
                }}
            />
        ))}
    </div>
);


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

    if (kind === 'compare') {
        return (
            <svg width={w} height={h}>
                {points.map((value, index) => {
                    const previous = index > 0 ? points[index - 1] : 0;
                    const rest = p + index * step;
                    return (
                        <React.Fragment key={index}>
                            <rect x={rest - 3} y={h - p - previous} width={2} height={previous}
                                fill="#8A9097" fillOpacity={0.7} rx={1} />
                            <rect x={rest + 1} y={h - p - value} width={2} height={value}
                                fill={value >= previous ? '#3FB950' : '#F85149'} rx={1} />
                        </React.Fragment>
                    );
                })}
            </svg>
        );
    }
    if (kind === 'stacked') {
        return (
            <svg width={w} height={h}>
                {points.map((value, index) => {
                    const half = value / 2;
                    return (
                        <React.Fragment key={index}>
                            <rect x={p + index * step - 2} y={h - p - half}
                                width={Math.max(2, step - 2)} height={half}
                                rx={1} fill={color} fillOpacity={0.9} />
                            <rect x={p + index * step - 2} y={h - p - value}
                                width={Math.max(2, step - 2)} height={half}
                                rx={1} fill={color2} fillOpacity={0.9} />
                        </React.Fragment>
                    );
                })}
            </svg>
        );
    }
    if (kind === 'lollipop') {
        return (
            <svg width={w} height={h}>
                <polyline points={coords.join(' ')} fill="none" stroke={color}
                    strokeWidth={1} strokeOpacity={0.5} />
                {points.map((value, index) => (
                    <circle key={index} cx={p + index * step} cy={y(value)} r={2} fill={color} />
                ))}
            </svg>
        );
    }
    if (kind === 'waffle') {
        const cols = 7;
        const size = 3;
        return (
            <svg width={w} height={h}>
                {Array.from({length: 21}, (_, index) => (
                    <rect key={index} x={p + (index % cols) * (size + 2)}
                        y={p + Math.floor(index / cols) * (size + 2)}
                        width={size} height={size} rx={0.5}
                        fill={color} fillOpacity={index < 14 ? 1 : 0.18} />
                ))}
            </svg>
        );
    }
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
    measureFields?: SparklineDateField[];
    datasetId?: string;
    showGranularity?: boolean;
    onUpdate: (config: Partial<TableSparklineSettings>) => void;
};

export const SparklineSettings: React.FC<SparklineSettingsProps> = (props) => {
    const {state, dateFields, measureFields, showGranularity = true, onUpdate} = props;
    const wizardMeasures = useSelector(selectMeasures);
    // Layer 2 can be any measure of the chart, including chart-level (local) fields that the
    // dataset schema does not contain.
    const measures = React.useMemo(() => {
        const map = new Map<string, SparklineDateField>();
        for (const field of [
            ...(measureFields || []),
            ...(wizardMeasures || []).map((field: any) => ({
                guid: field.guid,
                title: field.fakeTitle || field.title,
            })),
        ]) {
            if (field.guid && !map.has(field.guid)) {
                map.set(field.guid, field);
            }
        }
        return Array.from(map.values());
    }, [measureFields, wizardMeasures]);
    // Chart-level dimensions are not part of the dialog's dataset fields; keep them too.
    const wizardDimensions = useSelector(selectDimensionFields);
    const availableDates = React.useMemo(() => {
        const map = new Map<string, SparklineDateField>();
        for (const field of [
            ...dateFields,
            ...(wizardDimensions || []).map((field: any) => ({
                guid: field.guid,
                title: field.title,
                data_type: field.data_type,
            })),
        ]) {
            if (field.guid) {
                map.set(field.guid, field);
            }
        }
        // Date fields first: a measure's sparkline defaults to a real date, and a string
        // dimension (`ID РК`) is only chosen deliberately as a category granularity.
        const isDate = (field: SparklineDateField) =>
            ['date', 'datetime', 'genericdatetime', 'datetimetz'].includes(
                String((field as {data_type?: string}).data_type || '').toLowerCase(),
            );
        return Array.from(map.values()).sort((left, right) => {
            const dateFirst = Number(isDate(right)) - Number(isDate(left));
            return dateFirst !== 0 ? dateFirst : left.title.localeCompare(right.title);
        });
    }, [dateFields, wizardDimensions]);
    const dateOptions = availableDates.map((field) => ({value: field.guid, content: field.title}));
    const defaultDateGuid = availableDates[0]?.guid;
    const hasGranularityValue =
        Boolean(state.dateGuid) && dateOptions.some((option) => option.value === state.dateGuid);

    // Never leave the granularity looking "disabled": as soon as the dates are known,
    // default to the first one.
    React.useEffect(() => {
        if (!state.enabled || !showGranularity || !defaultDateGuid) {
            return;
        }
        // Never keep a granularity that is not among the chart's fields any more: that is
        // how `ID РК` (a string) ended up in `dateGuid` and the sparkline looked broken.
        if (!state.dateGuid || !dateOptions.some((option) => option.value === state.dateGuid)) {
            onUpdate({
                dateGuid: defaultDateGuid,
                granularityTitle: availableDates[0]?.title,
            });
        }
    }, [
        state.enabled,
        state.dateGuid,
        showGranularity,
        defaultDateGuid,
        dateOptions,
        availableDates,
        onUpdate,
    ]);

    return (
        <div className={b()}>
            <DialogFieldRow
                title={i18n('wizard', 'sparkline_title')}
                setting={
                    <Switch
                        checked={state.enabled}
                        onUpdate={(enabled) =>
                            onUpdate(
                                enabled && (!state.dateGuid || !hasGranularityValue) && defaultDateGuid
                                    ? {
                                          enabled,
                                          dateGuid: defaultDateGuid,
                                          granularityTitle: availableDates[0]?.title,
                                      }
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
                            title={i18n('wizard', 'sparkline_granularity')}
                            setting={
                                <Select
                                    value={hasGranularityValue ? [state.dateGuid as string] : []}
                                    options={dateOptions}
                                    placeholder={i18n('wizard', 'sparkline_granularity_placeholder')}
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
                                title={i18n('wizard', 'sparkline_layer1_column')}
                                setting={<span style={{color: '#9aa0a6'}}>текущий столбец</span>}
                            />
                            <DialogFieldRow
                                title={i18n('wizard', 'sparkline_layer1_type')}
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
                                title={i18n('wizard', 'sparkline_layer1_color')}
                                setting={
                                    <ColorSwatches
                                        value={state.layer1Color ?? '#E57BC0'}
                                        onChange={(layer1Color) => onUpdate({layer1Color})}
                                    />
                                }
                            />
                            <DialogFieldRow
                                title={i18n('wizard', 'sparkline_layer2_column')}
                                setting={
                                    <Select
                                        value={state.secondaryGuid ? [state.secondaryGuid] : []}
                                        options={measures.map((field) => ({
                                            value: field.guid,
                                            content: field.title,
                                        }))}
                                        placeholder={i18n('wizard', 'sparkline_layer2_placeholder')}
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
                                title={i18n('wizard', 'sparkline_layer2_granularity')}
                                setting={
                                    <Select
                                        value={
                                            state.secondaryDateGuid
                                                ? [state.secondaryDateGuid]
                                                : []
                                        }
                                        options={dateOptions}
                                        placeholder={i18n('wizard', 'sparkline_layer2_granularity_placeholder')}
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
                                title={i18n('wizard', 'sparkline_layer2_type')}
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
                                title={i18n('wizard', 'sparkline_layer_order')}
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
                                title={i18n('wizard', 'sparkline_layer2_color')}
                                setting={
                                    <ColorSwatches
                                        value={state.layer2Color ?? '#4FC3F7'}
                                        onChange={(layer2Color) => onUpdate({layer2Color})}
                                    />
                                }
                            />
                        </React.Fragment>
                    ) : null}
                    {state.kind === 'waffle' ? (
                        <DialogFieldRow
                            title={i18n('wizard', 'sparkline_waffle_points')}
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
                        title={i18n('wizard', 'sparkline_max_points')}
                        setting={
                            <TextInput
                                value={String(state.maxPoints ?? 0)}
                                onUpdate={(value) => {
                                    const count = Number(value);
                                    if (Number.isFinite(count)) {
                                        onUpdate({maxPoints: Math.max(0, Math.round(count))});
                                    }
                                }}
                                placeholder={i18n('wizard', 'sparkline_max_points_placeholder')}
                                size="m"
                            />
                        }
                    />
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_total')}
                        setting={
                            <Select
                                value={[state.totalMode ?? 'none']}
                                options={[
                                    {value: 'none', content: i18n('wizard', 'sparkline_total_none')},
                                    {value: 'sum', content: i18n('wizard', 'sparkline_total_sum')},
                                    {value: 'avg', content: i18n('wizard', 'sparkline_total_avg')},
                                ]}
                                onUpdate={(value) =>
                                    onUpdate({totalMode: value[0] as 'none' | 'sum' | 'avg'})
                                }
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_tooltips')}
                        setting={
                            <Switch
                                checked={Boolean(state.showTooltips)}
                                onUpdate={(showTooltips) => onUpdate({showTooltips})}
                            />
                        }
                    />
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_show_delta')}
                        setting={
                            <Switch
                                checked={state.showDelta !== false}
                                onUpdate={(showDelta) => onUpdate({showDelta})}
                            />
                        }
                    />
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_sort_by')}
                        setting={
                            <Select
                                value={state.sortGuid ? [state.sortGuid] : []}
                                options={[
                                    {
                                        value: '',
                                        content: i18n('wizard', 'sparkline_sort_none'),
                                    },
                                    ...measures.map((field) => ({
                                        value: field.guid,
                                        content: field.title,
                                    })),
                                ]}
                                placeholder={i18n('wizard', 'sparkline_sort_none')}
                                onUpdate={(value) =>
                                    onUpdate({sortGuid: value[0] || undefined})
                                }
                                width="max"
                            />
                        }
                    />
                    {state.sortGuid ? (
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_direction')}
                        setting={
                            <Select
                                value={[state.sortDirection ?? 'desc']}
                                options={[
                                    {value: 'desc', content: i18n('wizard', 'sparkline_direction_desc')},
                                    {value: 'asc', content: i18n('wizard', 'sparkline_direction_asc')},
                                ]}
                                onUpdate={(value) =>
                                    onUpdate({sortDirection: value[0] as 'asc' | 'desc'})
                                }
                                width="max"
                            />
                        }
                    />
                    ) : null}
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_colors')}
                        setting={
                            <ColorSwatches
                                value={state.colors?.[0] ?? '#E57BC0'}
                                onChange={(color) =>
                                    onUpdate(
                                        state.kind === 'combo' || state.kind === 'stacked'
                                            ? {colors: [color], layer1Color: color}
                                            : {colors: [color]},
                                    )
                                }
                            />
                        }
                    />
                    <DialogFieldRow
                        title={i18n('wizard', 'sparkline_height')}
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
