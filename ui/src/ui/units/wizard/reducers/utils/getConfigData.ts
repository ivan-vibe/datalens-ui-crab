import lodash from 'lodash';
import type {ClientChartsConfig, Field, ServerDatasetField, Shared} from 'shared';
import {ChartsConfigVersion, getResultSchemaFromDataset, getSortedData} from 'shared';

import type {ConfigDataState} from '../preview';

export const getConfigData = (state: ConfigDataState): ClientChartsConfig => {
    const datasetsIds: string[] = state.datasets.map((dataset) => dataset.id);
    const datasetsPartialFields: ServerDatasetField[][] = state.datasets.map((dataset) => {
        const schema = getResultSchemaFromDataset(dataset) as Field[];
        return schema.map(
            (field): ServerDatasetField => ({
                guid: field.guid,
                title: field.title,
                calc_mode: field.calc_mode,
            }),
        );
    });

    const unsorteredData: ClientChartsConfig = lodash.cloneDeep({
        colors: state.colors,
        colorsConfig: state.colorsConfig,
        extraSettings: state.extraSettings || {},
        filters: state.filters,
        geopointsConfig: state.geopointsConfig,
        hierarchies: state.hierarchies,
        labels: state.labels,
        links: state.links,
        sort: state.sort,
        tooltips: state.tooltips,
        type: 'datalens',
        updates: state.updates,
        visualization: state.visualization as Shared['visualization'],
        shapes: state.shapes,
        shapesConfig: state.shapesConfig,
        segments: state.segments,
        version: ChartsConfigVersion.V15,
        datasetsIds: datasetsIds,
        datasetsPartialFields: datasetsPartialFields,
    });

    // Backward compatibility: old charts stored the tooltip flag as `sparklineSettings.tooltips`.
    // The chart config also has a top-level `tooltips` array, and the config serializer expects
    // an array there, so a boolean crashed the page with `n.map is not a function`.
    const migrateSettings = (field: any) => {
        const settings = field?.sparklineSettings;
        if (settings && Object.prototype.hasOwnProperty.call(settings, 'tooltips')) {
            if (settings.showTooltips === undefined) {
                settings.showTooltips = Boolean(settings.tooltips);
            }
            delete settings.tooltips;
        }
    };
    const visualizationAny = unsorteredData.visualization as any;
    const layers = visualizationAny?.layers?.length
        ? visualizationAny.layers
        : [visualizationAny];
    layers.forEach((layer: any) =>
        (layer?.placeholders || []).forEach((placeholder: any) =>
            (placeholder.items || []).forEach(migrateSettings),
        ),
    );
    (unsorteredData.updates || []).forEach((update: any) => migrateSettings(update.field));

    return getSortedData(unsorteredData) as ClientChartsConfig;
};
