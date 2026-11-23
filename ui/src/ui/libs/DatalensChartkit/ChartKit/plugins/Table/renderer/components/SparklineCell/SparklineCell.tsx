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
    const max = values.reduce((acc, value) => (Number.isFinite(value) ? Math.max(acc, value) : acc), 0);
    return values.map((value) => (max > 0 && Number.isFinite(value) ? Math.max(0, value) / max : 0));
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
    const raw = cell?.value as unknown;
    // The table data may arrive as a number[] or as its JSON text (`"[1, 2, 3]"`), depending
    // on the engine path (typed vs legacy) — accept both.
    let points: number[] = [];
    if (Array.isArray(raw)) {
        points = raw as number[];
    } else if (typeof raw === 'string' && raw.trim().startsWith('[')) {
        try {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                points = parsed as number[];
            }
        } catch {
            points = [];
        }
    }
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
    const barWidth = Math.max(2, step - BAR_GAP);
    const series = normalize(points);
    const shapes: React.ReactNode[] = [];

    if (kind === 'bars' || kind === 'combo') {
        const bars = normalize(points);
        bars.forEach((ratio, index) => {
            const barHeight = Math.max(1.5, ratio * innerHeight);
            const x = PAD + (count > 1 ? index * step : innerWidth / 2) - barWidth / 2;
            shapes.push(
                <rect
                    key={`bar-${index}`}
                    x={x}
                    y={height - PAD - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={1.5}
                    fill={colors[kind === 'combo' ? 1 : 0]}
                />,
            );
        });
    }

    if (kind === 'line' || kind === 'combo') {
        const line = series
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
