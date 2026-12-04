/**
 * Per-column sparkline settings: the cell value is a series (`array_float` / `array_int`)
 * and the engine turns it into `view: "sparkline"` (the same mechanism as `barsSettings`).
 */
export type SparklineKind =
    | 'bars'
    | 'line'
    | 'combo' | 'stacked'
    | 'stacked'
    | 'heat'
    | 'bullet'
    | 'deviation'
    | 'area'
    | 'step'
    | 'dots'
    | 'lollipop'
    | 'waffle';

export interface TableSparklineSettings {
    enabled: boolean;
    kind: SparklineKind;
    colors: string[];
    height: number;
    /** The dimension the measure is unfolded by (e.g. `Order month`). */
    dateGuid?: string;
    /** Second measure overlaid on top of the main one (combo). */
    secondaryGuid?: string;
    secondaryTitle?: string;
    secondaryDateGuid?: string;
    granularityTitle?: string;
    secondaryDateTitle?: string;
    /** Show only the pivot column's period (default) instead of the whole timeline. */
    limitToColumn?: boolean;
    totalMode?: 'none' | 'sum' | 'avg';
    maxPoints?: number;
    sortGuid?: string;
    sortDirection?: 'asc' | 'desc';
    /** `top` draws the secondary measure as the line over the bars. */
    layerOrder?: 'main-top' | 'secondary-top';
    layer1Kind?: string;
    layer1Color?: string;
    layer2Kind?: string;
    layer2Color?: string;
    /** Native hover tooltips with the point values. */
    tooltips?: boolean;
    /** Waffle: number of dots. */
    wafflePoints?: number;
}
