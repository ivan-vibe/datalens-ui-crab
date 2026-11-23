/**
 * Per-column sparkline settings: the cell value is a series (`array_float` / `array_int`)
 * and the engine turns it into `view: "sparkline"` (the same mechanism as `barsSettings`).
 */
export type SparklineKind =
    | 'bars'
    | 'line'
    | 'combo'
    | 'heat'
    | 'bullet'
    | 'deviation'
    | 'area'
    | 'step'
    | 'dots';

export interface TableSparklineSettings {
    enabled: boolean;
    kind: SparklineKind;
    colors: string[];
    height: number;
    /** The dimension the measure is unfolded by (e.g. `Order month`). */
    dateGuid?: string;
}
