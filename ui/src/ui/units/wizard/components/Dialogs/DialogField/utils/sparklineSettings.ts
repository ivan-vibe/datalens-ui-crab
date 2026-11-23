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
): boolean =>
    visualizationId === WizardVisualizationId.FlatTable &&
    placeholderId === PlaceholderId.FlatTableColumns &&
    Boolean(
        field &&
            (SPARKLINE_TYPES.includes(field.data_type as DATASET_FIELD_TYPES) ||
                (isNumberField(field) && isMeasureType(field))),
    );

export const getDefaultSparklineSettings = (): TableSparklineSettings => ({
    enabled: true,
    kind: 'bars' as SparklineKind,
    colors: ['#E57BC0'],
    height: 30,
    dateGuid: undefined,
});
