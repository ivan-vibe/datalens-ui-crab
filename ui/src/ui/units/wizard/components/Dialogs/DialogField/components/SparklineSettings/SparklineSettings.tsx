import React from 'react';

import {Select, Switch} from '@gravity-ui/uikit';
import block from 'bem-cn-lite';
import type {SparklineKind, TableSparklineSettings} from 'shared';

import {DialogFieldRow} from '../DialogFieldRow/DialogFieldRow';

const b = block('sparkline-settings-section');

const KIND_OPTIONS: {value: SparklineKind; content: string}[] = [
    {value: 'bars', content: 'Столбцы'},
    {value: 'line', content: 'Линия'},
    {value: 'combo', content: 'Столбцы + линия'},
    {value: 'heat', content: 'Тепловая полоса'},
    {value: 'bullet', content: 'Прогресс к лидеру'},
    {value: 'deviation', content: 'Отклонение от среднего'},
    {value: 'area', content: 'Площадь'},
    {value: 'step', content: 'Ступеньки'},
    {value: 'dots', content: 'Точки'},
];

const HEIGHT_OPTIONS = [
    {value: '24', content: '24 px'},
    {value: '30', content: '30 px'},
    {value: '40', content: '40 px'},
];

const PALETTES: {id: string; title: string; colors: string[]}[] = [
    {id: 'pink', title: 'Розовая', colors: ['#E57BC0']},
    {id: 'blue', title: 'Голубая', colors: ['#4FC3F7']},
    {id: 'green', title: 'Зелёная', colors: ['#7BD88F']},
    {id: 'orange', title: 'Оранжевая', colors: ['#E9A13B']},
    {id: 'combo', title: 'Линия + столбцы', colors: ['#4FC3F7', '#E9A13B']},
    {id: 'violet', title: 'Фиолетовая', colors: ['#B794F6']},
    {id: 'red', title: 'Красная', colors: ['#F87060']},
    {id: 'teal', title: 'Бирюзовая', colors: ['#42C6A5']},
];

export type SparklineDateField = {guid: string; title: string};

export type SparklineSettingsProps = {
    state: TableSparklineSettings;
    dateFields: SparklineDateField[];
    datasetId?: string;
    showGranularity?: boolean;
    onUpdate: (config: Partial<TableSparklineSettings>) => void;
};

export const SparklineSettings: React.FC<SparklineSettingsProps> = (props) => {
    const {state, dateFields, datasetId, showGranularity = true, onUpdate} = props;
    // The dialog does not always carry the dataset fields, so ask the API directly: the
    // granularity list must never be empty for a measure that can be unfolded.
    const [fetchedFields, setFetchedFields] = React.useState<SparklineDateField[]>([]);
    React.useEffect(() => {
        if (!datasetId) {
            return undefined;
        }
        let alive = true;
        fetch(`/api/v1/datasets/${datasetId}/fields`, {credentials: 'include'})
            .then((response) => (response.ok ? response.json() : null))
            .then((body) => {
                if (!alive || !body) {
                    return;
                }
                const items: any[] = Array.isArray(body)
                    ? body
                    : body.fields || body.items || body.result_schema || [];
                const dates: SparklineDateField[] = items
                    .filter((field) => {
                        const id = field.guid || field.id;
                        const type = field.data_type;
                        return (
                            id &&
                            (type === 'date' || type === 'genericdatetime' || type === 'datetimetz')
                        );
                    })
                    .map((field) => ({guid: field.guid || field.id, title: field.title || field.name || field.guid}));
                setFetchedFields(dates);
            })
            .catch(() => undefined);
        return () => {
            alive = false;
        };
    }, [datasetId]);

    const availableDates = dateFields.length ? dateFields : fetchedFields;
    const dateOptions = availableDates.map((field) => ({value: field.guid, content: field.title}));

    return (
        <div className={b()}>
            <DialogFieldRow
                title="Спарклайн в ячейке"
                setting={
                    <Switch
                        checked={state.enabled}
                        onUpdate={(enabled) =>
                            onUpdate(
                                enabled && !state.dateGuid && availableDates[0]
                                    ? {enabled, dateGuid: availableDates[0].guid}
                                    : {enabled},
                            )
                        }
                    />
                }
            />
            {state.enabled ? (
                <React.Fragment>
                    {showGranularity ? (
                    <DialogFieldRow
                        title="Гранулярность"
                        setting={
                            <Select
                                value={state.dateGuid ? [state.dateGuid] : []}
                                options={dateOptions}
                                placeholder="Поле-дата"
                                onUpdate={(value) => onUpdate({dateGuid: value[0]})}
                                width="max"
                                disabled={!dateOptions.length}
                            />
                        }
                    />
                    ) : null}
                    <DialogFieldRow
                        title="Тип графика"
                        setting={
                            <Select
                                value={[state.kind]}
                                options={KIND_OPTIONS}
                                onUpdate={(value) =>
                                    onUpdate({kind: value[0] as SparklineKind})
                                }
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Цвета"
                        setting={
                            <Select
                                value={[
                                    PALETTES.find(
                                        (palette) =>
                                            palette.colors.join(',') === state.colors.join(','),
                                    )?.id ?? 'pink',
                                ]}
                                options={PALETTES.map(({id, title}) => ({value: id, content: title}))}
                                onUpdate={(value) => {
                                    const palette = PALETTES.find((item) => item.id === value[0]);
                                    if (palette) {
                                        onUpdate({colors: palette.colors});
                                    }
                                }}
                                width="max"
                            />
                        }
                    />
                    <DialogFieldRow
                        title="Высота"
                        setting={
                            <Select
                                value={[String(state.height ?? 30)]}
                                options={HEIGHT_OPTIONS}
                                onUpdate={(value) => onUpdate({height: Number(value[0])})}
                                width="max"
                            />
                        }
                    />
                </React.Fragment>
            ) : null}
        </div>
    );
};
