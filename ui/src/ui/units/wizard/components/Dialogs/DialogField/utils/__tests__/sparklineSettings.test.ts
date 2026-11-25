import {DATASET_FIELD_TYPES, PlaceholderId, WizardVisualizationId} from 'shared';

import {getDefaultSparklineSettings, showSparklineInDialogField} from '../sparklineSettings';

jest.mock('shared', () => ({
    ...jest.requireActual('shared'),
    isMeasureType: (field: {type?: string}) => field.type === 'MEASURE',
    isNumberField: (field: {data_type?: string}) =>
        ['integer', 'float', 'uinteger'].includes(String(field.data_type)),
}));

const measure = {type: 'MEASURE', data_type: DATASET_FIELD_TYPES.FLOAT} as never;
const dimension = {type: 'DIMENSION', data_type: DATASET_FIELD_TYPES.STRING} as never;

describe('showSparklineInDialogField', () => {
    it('enables sparkline for a flat-table measure', () => {
        expect(
            showSparklineInDialogField(
                WizardVisualizationId.FlatTable,
                PlaceholderId.FlatTableColumns,
                measure,
            ),
        ).toBe(true);
    });

    it('enables sparkline for pivot measures in every pivot placeholder', () => {
        for (const placeholder of [
            PlaceholderId.Measures,
            PlaceholderId.PivotTableColumns,
            PlaceholderId.PivotTableRows,
        ]) {
            expect(
                showSparklineInDialogField(WizardVisualizationId.PivotTable, placeholder, measure),
            ).toBe(true);
        }
    });

    it('keeps dimensions without the sparkline block', () => {
        expect(
            showSparklineInDialogField(
                WizardVisualizationId.PivotTable,
                PlaceholderId.PivotTableColumns,
                dimension,
            ),
        ).toBe(false);
    });

    it('does not enable the sparkline for a new measure', () => {
        const defaults = getDefaultSparklineSettings();
        expect(defaults.enabled).toBe(false);
        expect(defaults.dateGuid).toBeUndefined();
    });
});
