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
    // The table data may arrive as a number[] or as its JSON text (`"[1, 2, 3]"`),
    // depending on the engine path (typed vs legacy) — accept both.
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
 * Cell view `sparkline`: the same mechanism as `bar`, but the cell value is a series
 * (`number[]`) and the whole mini chart is drawn in one SVG.
 *
 * The engine decides which series a row gets (an `array_float` field today, a second
 * `dims + date` query later) and only passes `view/kind/colors/height` here.
 */
export const SparklineCell = (props: SparklineCellProps) => {
    const {cell, column} = props;
    const points = toPoints(cell?.value);
    const kind = column.kind ?? 'bars';
    const colors = column.colors?.length ? column.colors : DEFAULT_COLORS;
    // The engine sends the column width as a CSS value (`"170px"`); the SVG needs a number.
    const width = Number.parseFloat(String(column.width ?? 150)) || 150;
    const height = Number.parseFloat(String(column.height ?? 30)) || 30;

    if (!points.length) {
        return null;
    }

    const innerWidth = width - PAD * 2;
    const innerHeight = height - PAD * 2;
    const count = points.length;
    const step = count > 1 ? innerWidth / (count - 1) : innerWidth;
    const barWidth = Math.max(2, count > 1 ? step - BAR_GAP : innerWidth / 2);
    const ratios = normalize(points);
    const shapes: React.ReactNode[] = [];

    const pushBars = (opacities: number[], color: string, base: number, scale: number) => {
        ratios.forEach((ratio, index) => {
            const barHeight = Math.max(1.5, ratio * scale);
            const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
            shapes.push(
                <rect
                    key={`bar-${color}-${index}`}
                    x={x}
                    y={base - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={1.5}
                    fill={color}
                    fillOpacity={opacities[index]}
                />,
            );
        });
    };

    if (kind === 'bars' || kind === 'combo') {
        pushBars(
            ratios.map(() => 1),
            colors[kind === 'combo' ? 1 : 0] ?? colors[0],
            height - PAD,
            innerHeight,
        );
    }

    const linePoints = ratios
        .map((ratio, index) => `${PAD + index * step},${PAD + (1 - ratio) * innerHeight}`);

    if (kind === 'area') {
        shapes.push(
            <polygon
                key="area"
                points={`${PAD},${height - PAD} ${linePoints.join(' ')} ${width - PAD},${height - PAD}`}
                fill={colors[0]}
                fillOpacity={0.22}
            />,
        );
    }

    if (kind === 'step') {
        const stepPoints: string[] = [];
        ratios.forEach((ratio, index) => {
            const x = PAD + index * step;
            const y = PAD + (1 - ratio) * innerHeight;
            if (index === 0) {
                stepPoints.push(`${x},${y}`);
            } else {
                stepPoints.push(`${x},${stepPoints[stepPoints.length - 1].split(',')[1]}`);
                stepPoints.push(`${x},${y}`);
            }
        });
        shapes.push(
            <polyline
                key="step"
                points={stepPoints.join(' ')}
                fill="none"
                stroke={colors[0]}
                strokeWidth={1.8}
                strokeLinejoin="round"
            />,
        );
    }

    if (kind === 'dots') {
        ratios.forEach((ratio, index) => {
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

    if (kind === 'line' || kind === 'combo' || kind === 'area' || kind === 'dots') {
        const line = ratios
            .map((ratio, index) => `${PAD + index * step},${PAD + (1 - ratio) * innerHeight}`)
            .join(' ');
        shapes.push(
            <polyline
                key="line"
                points={line}
                fill="none"
                stroke={colors[0]}
                strokeWidth={1.8}
                strokeLinejoin="round"
                strokeLinecap="round"
            />,
        );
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
                />,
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
            />,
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
                />,
            );
        });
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
