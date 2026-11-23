import React from 'react';

import type {SparklineTableCell, SparklineViewOptions} from 'shared';

const DEFAULT_COLORS = ['#4FC3F7', '#E57BC0', '#E9A13B'];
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

/**
 * Cell view `sparkline`: a series (`number[]`) drawn inside the cell.
 *
 * Combo overlays a second measure (`cell.secondary`) as a line over bars; the
 * `layerOrder` setting decides which measure is on top. Tooltips are native SVG `title`s.
 */
export const SparklineCell = (props: SparklineCellProps) => {
    const {cell, column} = props;
    const points = toPoints(cell?.value);
    const secondary = toPoints((cell as unknown as {secondary?: number[]})?.secondary);
    const kind = column.kind ?? 'bars';
    const colors = column.colors?.length ? column.colors : DEFAULT_COLORS;
    const width = Number.parseFloat(String(column.width ?? 150)) || 150;
    const height = Number.parseFloat(String(column.height ?? 30)) || 30;
    const tooltips = Boolean(column.tooltips);

    if (!points.length) {
        return null;
    }

    const innerWidth = width - PAD * 2;
    const innerHeight = height - PAD * 2;
    const count = points.length;
    const step = count > 1 ? innerWidth / (count - 1) : innerWidth;
    const barWidth = Math.max(2, count > 1 ? step - BAR_GAP : innerWidth / 2);
    const ratios = normalize(points);
    const secondaryRatios = secondary.length ? normalize(secondary) : [];
    const shapes: React.ReactNode[] = [];

    const barSeries = kind === 'combo' && column.layerOrder === 'secondary-top' ? ratios : kind === 'combo' ? secondaryRatios : ratios;
    const lineSeries = kind === 'combo' && column.layerOrder === 'secondary-top' ? secondaryRatios : ratios;
    const lineValues = kind === 'combo' && column.layerOrder === 'secondary-top' ? secondary : points;
    const barValues = kind === 'combo' && column.layerOrder === 'secondary-top' ? points : secondary.length ? secondary : points;

    const pushBars = (series: number[], color: string, values: number[]) => {
        series.forEach((ratio, index) => {
            const barHeight = Math.max(1.5, ratio * innerHeight);
            const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
            shapes.push(
                <rect
                    key={`bar-${color}-${index}`}
                    x={x}
                    y={height - PAD - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={1.5}
                    fill={color}
                >
                    {tooltips ? <title>{String(values[index] ?? '')}</title> : null}
                </rect>,
            );
        });
    };

    if (kind === 'bars') {
        pushBars(ratios, colors[0], points);
    }

    if (kind === 'combo') {
        pushBars(barSeries, colors[1] ?? colors[0], barValues);
    }

    if (kind === 'line' || kind === 'combo' || kind === 'area' || kind === 'dots' || kind === 'step') {
        const linePoints = lineSeries
            .map((ratio, index) => `${PAD + index * step},${PAD + (1 - ratio) * innerHeight}`)
            .join(' ');

        if (kind === 'area') {
            shapes.push(
                <polygon
                    key="area"
                    points={`${PAD},${height - PAD} ${linePoints} ${width - PAD},${height - PAD}`}
                    fill={colors[0]}
                    fillOpacity={0.22}
                />,
            );
        }

        shapes.push(
            <polyline
                key="line"
                points={linePoints}
                fill="none"
                stroke={colors[0]}
                strokeWidth={1.8}
                strokeLinejoin="round"
                strokeLinecap="round"
            />,
        );

        if (tooltips) {
            lineSeries.forEach((ratio, index) => {
                shapes.push(
                    <circle
                        key={`hit-${index}`}
                        cx={PAD + index * step}
                        cy={PAD + (1 - ratio) * innerHeight}
                        r={3}
                        fill="transparent"
                    >
                        <title>{String(lineValues[index] ?? '')}</title>
                    </circle>,
                );
            });
        }

        if (kind === 'dots') {
            lineSeries.forEach((ratio, index) => {
                shapes.push(
                    <circle
                        key={`dot-${index}`}
                        cx={PAD + index * step}
                        cy={PAD + (1 - ratio) * innerHeight}
                        r={1.8}
                        fill={colors[0]}
                    />,
                );
            });
        }
    }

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
                >
                    {tooltips ? <title>{String(points[index] ?? '')}</title> : null}
                </rect>,
            );
        });
    }

    if (kind === 'bullet') {
        const last = ratios[count - 1] ?? 0;
        const mean = ratios.reduce((sum, ratio) => sum + ratio, 0) / count;
        const trackY = height / 2 - 4;
        shapes.push(
            <rect key="track" x={PAD} y={trackY} width={innerWidth} height={8} rx={4} fill="#3A3F45" />,
            <rect
                key="value"
                x={PAD}
                y={trackY}
                width={Math.max(2, innerWidth * last)}
                height={8}
                rx={4}
                fill={colors[0]}
            >
                {tooltips ? <title>{String(points[count - 1] ?? '')}</title> : null}
            </rect>,
            <rect
                key="mean"
                x={PAD + innerWidth * mean - 1.5}
                y={PAD}
                width={3}
                height={innerHeight}
                rx={1.5}
                fill="#FFFFFF"
                fillOpacity={0.75}
            />,
        );
    }

    if (kind === 'deviation') {
        const mean = ratios.reduce((sum, ratio) => sum + ratio, 0) / count;
        const max = Math.max(...ratios.map((ratio) => Math.abs(ratio - mean)), 0.0001);
        const center = height / 2;
        shapes.push(
            <line key="axis" x1={PAD} y1={center} x2={width - PAD} y2={center} stroke="#4A4F55" />,
        );
        ratios.forEach((ratio, index) => {
            const diff = ratio - mean;
            const barHeight = Math.max(1.5, (Math.abs(diff) / max) * (innerHeight / 2 - 1));
            const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
            shapes.push(
                <rect
                    key={`dev-${index}`}
                    x={x}
                    y={diff >= 0 ? center - barHeight : center}
                    width={barWidth}
                    height={barHeight}
                    rx={1.5}
                    fill={diff >= 0 ? '#3FB950' : '#F85149'}
                >
                    {tooltips ? <title>{String(points[index] ?? '')}</title> : null}
                </rect>,
            );
        });
    }

    if (kind === 'lollipop') {
        const baseline = height - PAD;
        ratios.forEach((ratio, index) => {
            const y = PAD + (1 - ratio) * innerHeight;
            const x = PAD + index * step;
            shapes.push(
                <g key={`lolli-${index}`}>
                    <line x1={x} y1={baseline} x2={x} y2={y} stroke={colors[0]} strokeWidth={1.4} />
                    <circle cx={x} cy={y} r={2.2} fill={colors[0]}>
                        {tooltips ? <title>{String(points[index] ?? '')}</title> : null}
                    </circle>
                </g>,
            );
        });
    }

    if (kind === 'waffle') {
        const total = Math.max(9, Math.min(100, Number(column.wafflePoints) || 50));
        const perRow = 10;
        const rows = Math.ceil(total / perRow);
        const cell = Math.min((width - PAD * 2) / perRow, (height - PAD * 2) / rows) - 1;
        const max = Math.max(...points, 0);
        const filled = max > 0 ? Math.round((points[points.length - 1] / max) * total) : 0;
        for (let index = 0; index < total; index += 1) {
            const row = Math.floor(index / perRow);
            const col = index % perRow;
            shapes.push(
                <rect
                    key={`waffle-${index}`}
                    x={PAD + col * (cell + 1)}
                    y={PAD + row * (cell + 1)}
                    width={cell}
                    height={cell}
                    rx={1}
                    fill={colors[0]}
                    fillOpacity={index < filled ? 1 : 0.18}
                />,
            );
        }
    }

    return (
        <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={cell?.formattedValue ?? 'sparkline'}
        >
            {shapes}
        </svg>
    );
};
