import type {Field, SparklineKind, TableSparklineSettings} from 'shared';
import {
    DATASET_FIELD_TYPES,
    PlaceholderId,
    WizardVisualizationId,
    isMeasureType,
    isNumberField,
} from 'shared';

const SPARKLINE_TYPES = [DATASET_FIELD_TYPES.ARRAY_FLOAT, DATASET_FIELD_TYPES.ARRAY_INT];

/**
 * A sparkline is a *column view* of an array field: the flat table (and, later, the pivot
 * measures) show the series as a mini chart instead of the raw array text.
 */
export const showSparklineInDialogField = (
    visualizationId: string | undefined,
    placeholderId: PlaceholderId | undefined,
    field?: Field,
): boolean => {
    const isFlatTable =
        visualizationId === WizardVisualizationId.FlatTable &&
        placeholderId === PlaceholderId.FlatTableColumns;
    // A pivot measure is a column view too: the pivot engine already builds the series per
    // row/column, so the same settings block belongs in its field dialog.
    const isPivotMeasure =
        visualizationId === WizardVisualizationId.PivotTable &&
        (placeholderId === PlaceholderId.Measures ||
            placeholderId === PlaceholderId.PivotTableColumns ||
            placeholderId === PlaceholderId.PivotTableRows);
    if (!field || !(isFlatTable || isPivotMeasure)) {
        return false;
    }
    if (SPARKLINE_TYPES.includes(field.data_type as DATASET_FIELD_TYPES)) {
        return true;
    }
    return isNumberField(field) && isMeasureType(field);
};

export const getDefaultSparklineSettings = (): TableSparklineSettings => ({
    // A new measure must not arrive with the sparkline already on: it used to inherit
    // `enabled` from the previous measure, together with a possibly wrong granularity.
    enabled: false,
    kind: 'bars' as SparklineKind,
    colors: ['#E57BC0'],
    height: 30,
    dateGuid: undefined,
    limitToColumn: true,
});
