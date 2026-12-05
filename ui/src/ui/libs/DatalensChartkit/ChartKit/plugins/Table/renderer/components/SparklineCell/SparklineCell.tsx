import React from 'react';
import {createPortal} from 'react-dom';

import {i18n, lang} from 'i18n';

import type {SparklineTableCell, SparklineViewOptions} from 'shared';

const DEFAULT_COLORS = ['#4FC3F7', '#E57BC0', '#E9A13B', '#7BD88F'];
const PAD = 3;
const BAR_GAP = 2;

type SparklineCellProps = {
    cell?: SparklineTableCell;
    column: SparklineViewOptions;
};

const normalize = (values: number[]): number[] => {
    const max = values.reduce(
        (acc, value) => (Number.isFinite(value) ? Math.max(acc, value) : acc),
        0,
    );
    return values.map((value) => (max > 0 && Number.isFinite(value) ? Math.max(0, value) / max : 0));
};

const monthName = (monthIndex: number): string => {
    const date = new Date(Date.UTC(2020, monthIndex, 1));
    const name = new Intl.DateTimeFormat(lang, {month: 'long', timeZone: 'UTC'}).format(date);
    return name.charAt(0).toUpperCase() + name.slice(1);
};

const formatPeriod = (value?: string, pattern?: string): string => {
    if (!value) {
        return '';
    }
    // A categorical granularity (`Тип отчета`) has plain labels, not dates: show them as is.
    if (!/^\d{4}-\d{2}-\d{2}/.test(value)) {
        return value;
    }
    const [datePart, timePart = '00:00:00'] = value.split('T');
    const [year, month, day] = datePart.split('-');
    if (pattern) {
        const time = timePart.split('.')[0];
        const [hh = '00', mm = '00', ss = '00'] = time.split(':');
        let text = pattern
            .replace(/DD/g, day)
            .replace(/MM/g, month)
            .replace(/YYYY/g, year)
            .replace(/HH/g, hh)
            .replace(/mm/g, mm)
            .replace(/ss/g, ss);
        if (!/HH/.test(pattern)) {
            text = `${day}.${month}.${year}`;
        }
        return text;
    }
    // No pattern from the field: a month-grain period (first day, midnight) reads as
    // "Декабрь 2019", anything finer (a real day/time) keeps the full date.
    const isMonthGrain = day === '01' && timePart === '00:00:00';
    if (!isMonthGrain) {
        const time = timePart.split('.')[0];
        return time && time !== '00:00:00'
            ? `${day}.${month}.${year} ${time}`
            : `${day}.${month}.${year}`;
    }
    const index = Number(month) - 1;
    return index >= 0 && index < 12 ? `${monthName(index)} ${year}` : datePart;
};

const formatValue = (
    value: number,
    formatting?: {format?: string; precision?: number; prefix?: string; postfix?: string; unit?: string | null},
): string => {
    if (!Number.isFinite(value)) {
        return String(value);
    }
    const precision = formatting?.precision ?? 2;
    const isPercent = formatting?.format === 'percent';
    const number = isPercent ? value * 100 : value;
    const digits = Number.isFinite(precision) ? Math.max(0, Math.min(6, precision)) : 2;
    const unit = formatting?.unit;
    const scale: Record<string, {divider: number; suffix: string}> = {
        k: {divider: 1e3, suffix: ' тыс.'},
        m: {divider: 1e6, suffix: ' млн'},
        b: {divider: 1e9, suffix: ' млрд'},
        t: {divider: 1e12, suffix: ' трлн'},
    };
    const scaling = unit && scale[unit] ? scale[unit] : {divider: 1, suffix: ''};
    const text = (number / scaling.divider).toLocaleString('ru-RU', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
    });
    return `${formatting?.prefix ?? ''}${text}${scaling.suffix}${isPercent ? '%' : ''}${formatting?.postfix ?? ''}`;
};


/** Change against the previous period, in percent of the previous value. */
const deltaPercent = (values: number[], index: number): number | null => {
    if (index <= 0) {
        return null;
    }
    const previous = values[index - 1];
    const current = values[index];
    if (!Number.isFinite(previous) || !Number.isFinite(current) || previous === 0) {
        return null;
    }
    return ((current - previous) / Math.abs(previous)) * 100;
};

/** Internal `title-<guid>` placeholders must never reach the tooltip. */
const displayName = (name?: string): string | undefined =>
    name && !name.startsWith('title-') ? name : undefined;

const toPoints = (raw: unknown): number[] => {
    if (Array.isArray(raw)) {
        return raw.map(Number).filter((value) => Number.isFinite(value));
    }
    if (typeof raw === 'string' && raw.trim().startsWith('[')) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                return parsed.map(Number).filter((value) => Number.isFinite(value));
            }
        } catch {
            return [];
        }
    }
    return [];
};

export const SparklineCell = (props: SparklineCellProps) => {
    const {cell, column} = props;
    // A pivot cell carries its own view options (the head is built by the pivot engine),
    // so the cell overrides the column for every sparkline setting.
    const options: SparklineViewOptions = {...column};
    const cellOptions = cell as unknown as Record<string, unknown> | undefined;
    if (cellOptions) {
        for (const key of [
            'kind',
            'colors',
            'height',
            'width',
            'showTooltips',
            'showDelta',
            'wafflePoints',
            'layer1Kind',
            'layer1Color',
            'layer2Kind',
            'layer2Color',
            'layerOrder',
            'formatting',
            'dateFormat',
            'name',
            'secondaryTitle',
            'granularityTitle',
            'secondaryDateTitle',
            'totalMode',
        ]) {
            if (cellOptions[key] !== undefined) {
                (options as unknown as Record<string, unknown>)[key] = cellOptions[key];
            }
        }
    }
    const points = toPoints(cell?.value);
    // Two-layer kinds (combo overlays, stacked sums) use the second measure; any leftover
    // `secondaryGuid` must not leak into plain bars/line tooltips.
    const hasSecondLayer =
        (options.kind ?? 'bars') === 'combo' || (options.kind ?? 'bars') === 'stacked';
    const secondary = hasSecondLayer
        ? toPoints((cell as unknown as {secondary?: number[]})?.secondary)
        : [];
    const kind = options.kind ?? 'bars';
    const colors = options.colors?.length ? options.colors : DEFAULT_COLORS;
    const width = Number.parseFloat(String(options.width ?? 150)) || 150;
    const height = Number.parseFloat(String(options.height ?? 30)) || 30;
    const tooltips = Boolean(options.showTooltips);
    const showDelta = options.showDelta !== false;
    const dates = Array.isArray((cell as unknown as {dates?: string[]})?.dates)
        ? ((cell as unknown as {dates: string[]}).dates as string[])
        : [];
    const secondaryDates = Array.isArray(
        (cell as unknown as {secondaryDates?: string[]})?.secondaryDates,
    )
        ? ((cell as unknown as {secondaryDates: string[]}).secondaryDates as string[])
        : [];
    // The second layer can be built on another granularity, so its values are matched to the
    // hovered period by date; the plain index is only used when both series share the periods.
    const secondaryIndexAt = (index: number): number => {
        if (!secondary.length) {
            return -1;
        }
        // Prefer matching by date even when the lengths happen to be equal: the second layer
        // may be built on another granularity and then the values are shifted.
        if (secondaryDates.length && dates.length) {
            return secondaryDates.indexOf(dates[index]);
        }
        return secondary[index] === undefined ? -1 : index;
    };
    const [hover, setHover] = React.useState<{x: number; y: number; index: number} | null>(null);

    if (!points.length) {
        return null;
    }

    const innerWidth = width - PAD * 2;
    const innerHeight = height - PAD * 2;
    const count = points.length;
    const step = count > 1 ? innerWidth / (count - 1) : innerWidth;
    const barWidth = Math.max(2, count > 1 ? step - BAR_GAP : innerWidth / 2);
    const shapes: React.ReactNode[] = [];

    /** Draw one layer (bars / line / area / step / dots / lollipop) for a series. */
    const drawLayer = (values: number[], layerKind: string, color: string, key: string) => {
        const ratios = normalize(values);
        const line = ratios.map(
            (ratio, index) => `${PAD + index * step},${PAD + (1 - ratio) * innerHeight}`,
        );

        if (layerKind === 'bars') {
            ratios.forEach((ratio, index) => {
                const barHeight = Math.max(1.5, ratio * innerHeight);
                const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
                shapes.push(
                    <rect
                        key={`${key}-bar-${index}`}
                        x={x}
                        y={height - PAD - barHeight}
                        width={barWidth}
                        height={barHeight}
                        rx={1.5}
                        fill={color}
                    />,
                );
            });
        }

        if (layerKind === 'area') {
            shapes.push(
                <polygon
                    key={`${key}-area`}
                    points={`${PAD},${height - PAD} ${line.join(' ')} ${width - PAD},${height - PAD}`}
                    fill={color}
                    fillOpacity={0.22}
                />,
            );
        }

        if (layerKind === 'line' || layerKind === 'area' || layerKind === 'step') {
            const pointsAttr =
                layerKind === 'step'
                    ? ratios
                          .map((ratio, index) => {
                              const x = PAD + index * step;
                              return index === 0
                                  ? `${x},${PAD + (1 - ratio) * innerHeight}`
                                  : `${x},${PAD + (1 - ratios[index - 1]) * innerHeight} ${x},${
                                        PAD + (1 - ratio) * innerHeight
                                    }`;
                          })
                          .join(' ')
                    : line.join(' ');
            shapes.push(
                <polyline
                    key={`${key}-line`}
                    points={pointsAttr}
                    fill="none"
                    stroke={color}
                    strokeWidth={1.8}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                />,
            );
        }

        // Hover targets for the tooltip: every kind gets one hit area per point.
        ratios.forEach((ratio, index) => {
            shapes.push(
                <circle
                    key={`${key}-hit-${index}`}
                    cx={PAD + index * step}
                    cy={PAD + (1 - ratio) * innerHeight}
                    r={Math.max(3, barWidth / 2)}
                    fill="transparent"
                    onMouseEnter={(event) => setHover({x: event.clientX, y: event.clientY, index})}
                />,
            );
        });

        if (layerKind === 'dots' || layerKind === 'lollipop') {
            ratios.forEach((ratio, index) => {
                const x = PAD + index * step;
                const y = PAD + (1 - ratio) * innerHeight;
                if (layerKind === 'lollipop') {
                    shapes.push(
                        <line
                            key={`${key}-stem-${index}`}
                            x1={x}
                            y1={height - PAD}
                            x2={x}
                            y2={y}
                            stroke={color}
                            strokeWidth={1.4}
                        />,
                    );
                }
                shapes.push(
                    <circle
                        key={`${key}-dot-${index}`}
                        cx={x}
                        cy={y}
                        r={layerKind === 'lollipop' ? 2.4 : 1.9}
                        fill={color}
                        onMouseEnter={(event) => setHover({x: event.clientX, y: event.clientY, index})}
                        />,
                );
            });
        }
    };

    if (kind === 'combo') {
        const drawFirst = () => {
            if (secondary.length) {
                drawLayer(secondary, options.layer2Kind ?? 'line', options.layer2Color ?? colors[1] ?? DEFAULT_COLORS[1], 'l2');
            }
        };
        const drawMain = () => {
            drawLayer(points, options.layer1Kind ?? 'bars', options.layer1Color ?? colors[0] ?? DEFAULT_COLORS[0], 'l1');
        };
        // Draw bottom first: "Слой 2 сверху" means the secondary series is painted last.
        if (options.layerOrder === 'secondary-top') {
            drawMain();
            drawFirst();
        } else {
            drawFirst();
            drawMain();
        }
    } else if (kind === 'stacked') {
        // Two layers stacked on top of each other, normalised by the per-period sum.
        const sums = points.map((value, index) => (value || 0) + (secondary[index] || 0));
        const max = Math.max(...sums, 0) || 1;
        const bottom = height - PAD;
        points.forEach((value, index) => {
            const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
            const h1 = Math.max(0, ((value || 0) / max) * innerHeight);
            const h2 = Math.max(0, ((secondary[index] || 0) / max) * innerHeight);
            shapes.push(
                <rect
                    key={`stack-1-${index}`}
                    x={x}
                    y={bottom - h1}
                    width={barWidth}
                    height={Math.max(1, h1)}
                    rx={1.5}
                    fill={options.layer1Color ?? colors[0] ?? DEFAULT_COLORS[0]}
                />,
            );
            if (secondary.length) {
                shapes.push(
                    <rect
                        key={`stack-2-${index}`}
                        x={x}
                        y={bottom - h1 - h2}
                        width={barWidth}
                        height={Math.max(1, h2)}
                        rx={1.5}
                        fill={options.layer2Color ?? colors[1] ?? DEFAULT_COLORS[1]}
                    />,
                );
            }
        });
    } else if (kind === 'compare') {
        // Two bars per period: the previous one in grey and the current one coloured by the
        // change (green when it grew, red when it fell). Bars of one pair sit close together.
        const bottom = height - PAD;
        const max = Math.max(...points, ...points.map((_, index) => (index > 0 ? points[index - 1] : 0)), 1);
        const barWidth = Math.max(1, Math.min(6, step * 0.3));
        points.forEach((value, index) => {
            const previous = index > 0 ? points[index - 1] : 0;
            const groupX = PAD + index * step;
            const hPrev = Math.max(0, (Math.max(0, previous) / max) * innerHeight);
            const hCur = Math.max(0, (Math.max(0, value) / max) * innerHeight);
            const xPrev = groupX - barWidth - 0.5;
            const xCur = groupX + 0.5;
            shapes.push(
                <rect key={`cmp-prev-${index}`} x={xPrev} y={bottom - hPrev} width={barWidth}
                    height={Math.max(0, hPrev)} rx={1} fill="#8A9097" fillOpacity={0.6} />,
            );
            shapes.push(
                <rect key={`cmp-cur-${index}`} x={xCur} y={bottom - hCur} width={barWidth}
                    height={Math.max(1, hCur)} rx={1}
                    fill={value >= previous ? '#3FB950' : '#F85149'} />,
            );
        });
    } else if (kind === 'waffle') {
        const total = Math.max(9, Math.min(100, Number(options.wafflePoints) || 50));
        // Pick the grid shape that makes the squares as big as possible for the cell.
        const perRow = Math.max(4, Math.min(total, Math.round(Math.sqrt((total * width) / height))));
        const rows = Math.ceil(total / perRow);
        const size = Math.min((width - PAD * 2) / perRow, (height - PAD * 2) / rows) - 1;
        const countPoints = points.length || 0;
        for (let index = 0; index < total; index += 1) {
            const row = Math.floor(index / perRow);
            const col = index % perRow;
            // One cube per granularity: it is lit when that point has data and is not zero.
            const hasPoint = index < countPoints;
            const value = hasPoint ? points[index] : 0;
            const lit = hasPoint && Number.isFinite(value) && value !== 0;
            shapes.push(
                <rect
                    key={`waffle-${index}`}
                    x={PAD + col * (size + 1)}
                    y={PAD + row * (size + 1)}
                    width={size}
                    height={size}
                    rx={1}
                    fill={lit ? colors[index % colors.length] : '#5A5F66'}
                    fillOpacity={lit ? 1 : 0.18}
                />,
            );
        }
    } else if (kind === 'heat' || kind === 'bullet' || kind === 'deviation') {
        const ratios = normalize(points);
        if (kind === 'heat') {
            const cellWidth = Math.max(3, step - 1);
            ratios.forEach((ratio, index) => {
                shapes.push(
                    <rect
                        key={`heat-${index}`}
                        x={PAD + index * step - cellWidth / 2 + (count > 1 ? 0 : innerWidth / 2)}
                        y={PAD}
                        width={cellWidth}
                        height={innerHeight}
                        rx={2}
                        fill={colors[0]}
                        fillOpacity={0.15 + 0.85 * ratio}
                    />,
                );
            });
        } else if (kind === 'bullet') {
            const last = ratios[count - 1] ?? 0;
            const mean = ratios.reduce((sum, ratio) => sum + ratio, 0) / count;
            shapes.push(
                <rect key="track" x={PAD} y={height / 2 - 4} width={innerWidth} height={8} rx={4} fill="#3A3F45" />,
                <rect key="value" x={PAD} y={height / 2 - 4} width={Math.max(2, innerWidth * last)} height={8} rx={4} fill={colors[0]} />,
                <rect key="mean" x={PAD + innerWidth * mean - 1.5} y={PAD} width={3} height={innerHeight} rx={1.5} fill="#FFFFFF" fillOpacity={0.75} />,
            );
        } else {
            const mean = ratios.reduce((sum, ratio) => sum + ratio, 0) / count;
            const max = Math.max(...ratios.map((ratio) => Math.abs(ratio - mean)), 0.0001);
            shapes.push(
                <line key="axis" x1={PAD} y1={height / 2} x2={width - PAD} y2={height / 2} stroke="#4A4F55" />,
            );
            ratios.forEach((ratio, index) => {
                const diff = ratio - mean;
                const barHeight = Math.max(1.5, (Math.abs(diff) / max) * (innerHeight / 2 - 1));
                const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
                shapes.push(
                    <rect
                        key={`dev-${index}`}
                        x={x}
                        y={diff >= 0 ? height / 2 - barHeight : height / 2}
                        width={barWidth}
                        height={barHeight}
                        rx={1.5}
                        fill={diff >= 0 ? '#3FB950' : '#F85149'}
                    />,
                );
            });
        }
    } else {
        drawLayer(points, kind, colors[0], 'main');
    }

    return (
        <div style={{position: 'relative', width: '100%', maxWidth: width, height, overflow: 'hidden'}}>
            <svg
                width="100%"
                height={height}
                viewBox={`0 0 ${width} ${height}`}
                preserveAspectRatio="none"
                style={{display: 'block'}}
                role="img"
                onMouseMove={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const offset = event.clientX - rect.left - PAD;
                    const index = Math.max(
                        0,
                        Math.min(count - 1, Math.round(offset / (step || 1))),
                    );
                    setHover({x: event.clientX, y: event.clientY, index});
                }}
                onMouseLeave={() => setHover(null)}
            >
                {shapes}
            </svg>
            {tooltips && hover
                ? createPortal(
                      <div
                          style={{
                              position: 'fixed',
                              left: Math.min(hover.x + 14, window.innerWidth - 240),
                              top: Math.max(hover.y - 24, 8),
                              zIndex: 100000,
                              minWidth: 200,
                              padding: '10px 12px',
                              borderRadius: 10,
                              background: 'rgba(28,30,35,0.98)',
                              border: '1px solid #3a3f45',
                              boxShadow: '0 10px 28px rgba(0,0,0,0.5)',
                              fontSize: 12,
                              color: '#fff',
                              pointerEvents: 'none',
                              animation: 'sparkFade .12s ease-out',
                          }}
                      >
                          <style>{'@keyframes sparkFade{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}'}</style>
                          <div style={{fontWeight: 600, marginBottom: 8, fontSize: 13}}>
                              {formatPeriod(dates[hover.index], options.dateFormat)}
                          </div>
                          <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                              <span style={{width: 9, height: 9, borderRadius: 2, background: options.layer1Color ?? colors[0]}} />
                              <span style={{flex: 1, opacity: 0.9}}>{displayName(options.name) ?? i18n('wizard', 'sparkline_tooltip_value')}</span>
                              <span style={{fontVariantNumeric: 'tabular-nums', fontWeight: 500}}>
                                  {formatValue(points[hover.index], options.formatting)}
                              </span>
                              {(() => {
                                  if (!showDelta) {
                                      return null;
                                  }
                                  const delta = deltaPercent(points, hover.index);
                                  if (delta === null) {
                                      return null;
                                  }
                                  return (
                                      <span
                                          style={{
                                              marginLeft: 6,
                                              fontSize: 11,
                                              color: delta >= 0 ? '#7BD88F' : '#F87060',
                                              fontVariantNumeric: 'tabular-nums',
                                          }}
                                      >
                                          {delta >= 0 ? '+' : ''}
                                          {delta.toFixed(1)}%
                                      </span>
                                  );
                              })()}
                          </div>
                          {secondaryIndexAt(hover.index) >= 0 ? (
                              <div style={{display: 'flex', alignItems: 'center', gap: 8, marginTop: 6}}>
                                  <span style={{width: 9, height: 9, borderRadius: 2, background: options.layer2Color ?? colors[1]}} />
                                  <span style={{flex: 1, opacity: 0.9}}>{displayName(options.secondaryTitle) ?? i18n('wizard', 'sparkline_tooltip_layer2')}</span>
                                  <span style={{fontVariantNumeric: 'tabular-nums', fontWeight: 500}}>
                                      {formatValue(secondary[secondaryIndexAt(hover.index)], options.formatting)}
                                  </span>
                                  {(() => {
                                      if (!showDelta) {
                                          return null;
                                      }
                                      const delta = deltaPercent(secondary, secondaryIndexAt(hover.index));
                                      if (delta === null) {
                                          return null;
                                      }
                                      return (
                                          <span
                                              style={{
                                                  marginLeft: 6,
                                                  fontSize: 11,
                                                  color: delta >= 0 ? '#7BD88F' : '#F87060',
                                                  fontVariantNumeric: 'tabular-nums',
                                              }}
                                          >
                                              {delta >= 0 ? '+' : ''}
                                              {delta.toFixed(1)}%
                                          </span>
                                      );
                                  })()}
                              </div>
                          ) : null}
                          {secondaryIndexAt(hover.index) >= 0 && (options.totalMode ?? 'none') !== 'none' ? (
                              <div style={{display: 'flex', gap: 8, marginTop: 8, paddingTop: 8, borderTop: '1px solid #3a3f45', opacity: 0.85}}>
                                  <span style={{flex: 1}}>
                                      {(options.totalMode ?? 'none') === 'avg' ? i18n('wizard', 'sparkline_total_avg') : i18n('wizard', 'sparkline_total_sum')}
                                  </span>
                                  <span style={{fontVariantNumeric: 'tabular-nums'}}>
                                      {formatValue(
                                          (options.totalMode ?? 'none') === 'avg'
                                              ? ((points[hover.index] ?? 0) + (secondary[secondaryIndexAt(hover.index)] ?? 0)) / 2
                                              : (points[hover.index] ?? 0) + (secondary[secondaryIndexAt(hover.index)] ?? 0),
                                          options.formatting,
                                      )}
                                  </span>
                              </div>
                          ) : null}
                      </div>,
                      document.body,
                  )                : null}
        </div>
    );
};
