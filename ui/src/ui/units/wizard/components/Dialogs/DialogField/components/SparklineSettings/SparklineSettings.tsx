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
];

const PALETTES: {id: string; title: string; colors: string[]}[] = [
    {id: 'pink', title: 'Розовая', colors: ['#E57BC0']},
    {id: 'blue', title: 'Голубая', colors: ['#4FC3F7']},
    {id: 'green', title: 'Зелёная', colors: ['#7BD88F']},
    {id: 'orange', title: 'Оранжевая', colors: ['#E9A13B']},
    {id: 'combo', title: 'Линия + столбцы', colors: ['#4FC3F7', '#E9A13B']},
];

export type SparklineDateField = {guid: string; title: string};

export type SparklineSettingsProps = {
    state: TableSparklineSettings;
    dateFields: SparklineDateField[];
    onUpdate: (config: Partial<TableSparklineSettings>) => void;
};

export const SparklineSettings: React.FC<SparklineSettingsProps> = (props) => {
    const {state, dateFields, onUpdate} = props;
    const dateOptions = dateFields.map((field) => ({value: field.guid, content: field.title}));

    return (
        <div className={b()}>
            <DialogFieldRow
                title="Спарклайн в ячейке"
                setting={
                    <Switch
                        checked={state.enabled}
                        onUpdate={(enabled) => onUpdate({enabled})}
                    />
                }
            />
            {state.enabled ? (
                <React.Fragment>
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
                </React.Fragment>
            ) : null}
        </div>
    );
};
