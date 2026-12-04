import React from 'react';

import type {DropdownMenuItem, Toaster} from '@gravity-ui/uikit';
import {Button, DropdownMenu, Icon, Loader} from '@gravity-ui/uikit';
import {ChevronDown, ChevronUp, CircleCheck, Xmark} from '@gravity-ui/icons';
import type {EntryDialogues} from 'components/EntryDialogues';
import {i18n} from 'i18n';
import type {SDK} from 'libs';
import _debounce from 'lodash/debounce';
import {connect} from 'react-redux';
import type {Dispatch} from 'redux';
import {bindActionCreators} from 'redux';
import ResizeObserver from 'resize-observer-polyfill';
import type {
    Dataset,
    DatasetField,
    DatasetFieldCalcMode,
    Field,
    HierarchyField,
    Link,
    Update,
} from 'shared';
import {
    DATASET_FIELD_TYPES,
    EntryScope,
    PLACE,
    SectionDatasetQA,
    getResultSchemaFromDataset,
} from 'shared';
import {closeDialog, openDialog, openDialogParameter} from 'store/actions/dialog';
import type {DatalensGlobalState} from 'ui';
import {DL, EntryDialogName, NavigationMinimal, URL_QUERY} from 'ui';
import WorkbookNavigationMinimal from 'ui/components/WorkbookNavigationMinimal/WorkbookNavigationMinimal';
import {selectDebugMode} from 'ui/store/selectors/user';
import {matchDatasetFieldFilter} from 'ui/utils/helpers';
import {mapFieldAvatar} from 'units/wizard/utils/mapFieldAvatar';
import {
    CommonDataType,
    getCommonDataType,
    getIconForDataType,
} from 'units/wizard/utils/helpers';
import {openDialogMultidataset} from 'units/wizard/actions/dialog';
import {
    selectDataset,
    selectDatasetApiErrors,
    selectDatasetError,
    selectDatasetId,
    selectDatasetLoaded,
    selectDatasetLoading,
    selectDatasets,
    selectDimensions,
    selectExtendedDimensionsAndMeasures,
    selectFields,
    selectLinks,
    selectMeasures,
} from 'units/wizard/selectors/dataset';
import {selectUpdates} from 'units/wizard/selectors/preview';
import {selectIsNavigationVisible} from 'units/wizard/selectors/settings';
import {selectHierarchies, selectVisualization} from 'units/wizard/selectors/visualization';
import {selectWidget} from 'units/wizard/selectors/widget';
import {v1 as uuidv1} from 'uuid';

import type {DialogFieldEditorProps} from '../../../../../components/DialogFieldEditor/DialogFieldEditor';
import {DIALOG_FIELD_EDITOR} from '../../../../../components/DialogFieldEditor/DialogFieldEditor';
import {registry} from '../../../../../registry';
import Utils from '../../../../../utils';
import {
    fetchDataset,
    fetchWidget,
    removeDataset,
    setCurrentDataset,
    updateDatasetByValidation,
} from '../../../actions';
import {setDatasetApiErrors, setHierarchies, setLinks} from '../../../actions/dataset';
import {setVisualizationPlaceholderItems} from '../../../actions';
import {openHierarchyEditor} from '../../../actions/hierarchyEditor';
import {setUpdates, updatePreviewAndClientChartsConfig} from '../../../actions/preview';
import {toggleNavigation} from '../../../actions/settings';
import DNDContainer from '../../../components/DND/DNDContainer';
import DatasetSelect from '../../../components/DatasetSelect/DatasetSelect';
import type {DialogFieldState} from '../../../components/Dialogs/DialogField/DialogField';
import {DIALOG_FIELD} from '../../../components/Dialogs/DialogField/DialogField';
import SearchInput from '../../../components/SearchInput/SearchInput';
import {
    AVAILABLE_DATETIMETZ_FORMATS,
    AVAILABLE_DATETIME_FORMATS,
    AVAILABLE_DATE_FORMATS,
    DATASET_ERRORS,
    ITEM_TYPES,
} from '../../../constants';
import {
    generateNextTitle,
    prepareFieldForCreate,
    prepareFieldForUpdate,
} from '../../../utils/helpers';
import {isFieldVisible} from '../../../utils/wizard';

import type {DatasetItemProps} from './DatasetItem/DatasetItem';
import DatasetItem from './DatasetItem/DatasetItem';
import {FieldsContainer} from './FieldsContainer/FieldsContainer';
import HierarchyEditor from './HierarchyEditor/HierarchyEditor';

import iconPlus from 'ui/assets/icons/plus.svg';

import './SectionDataset.scss';

type StateProps = ReturnType<typeof mapStateToProps>;
type DispatchProps = ReturnType<typeof mapDispatchToProps>;
type OwnProps = {
    sdk: SDK;
    entryDialoguesRef: React.RefObject<EntryDialogues>;
    toaster: Toaster;
    workbookId?: string;
};

interface Props extends StateProps, DispatchProps, OwnProps {}

interface State {
    fieldEditorLoading: boolean;
    fieldEditorIsVisible: boolean;
    editingField: Field | undefined;
    dialogMultidatasetVisible: boolean;
    datasetSelectHeight: number;
    navigationMode: string;
    replaceDatasetId?: string;
    datasetReplacingInProgress?: boolean;
    dialogMultidatasetInitedDataset: Dataset | undefined;
    searchPhrase: string;
    appliedSearchPhrase: string;
    fieldTypeFilters: string[];
    fieldFiltersExpanded: boolean;
    lastCheckedFields: Field[];
    fieldProblems: Array<{
        kind?: 'item' | 'formula';
        layerIndex?: number;
        placeholderId?: string;
        placeholderTitle?: string;
        index?: number;
        title: string;
        dataType?: string;
        guid?: string;
        missingRefs?: string[];
        updateIndex?: number;
    }> | null;
    datasetItemsLoading: boolean;
}

class SectionDataset extends React.Component<Props, State> {
    private resizeObserver: ResizeObserver;
    private navigationButtonRef = React.createRef<HTMLDivElement>();
    private debouncedApply?: ReturnType<typeof _debounce>;

    constructor(props: Props) {
        super(props);

        this.resizeObserver = new ResizeObserver(this.onDatasetSelectResize);

        this.state = {
            fieldEditorLoading: false,
            fieldEditorIsVisible: false,
            editingField: undefined,
            dialogMultidatasetVisible: false,
            datasetSelectHeight: 0,
            navigationMode: '',
            dialogMultidatasetInitedDataset: undefined,
            searchPhrase: '',
            appliedSearchPhrase: '',
            fieldTypeFilters: [],
            fieldFiltersExpanded: false,
            fieldProblems: null,
            lastCheckedFields: [],
            datasetItemsLoading: false,
        };
    }

    componentDidMount() {
        this.resizeObserver.observe(this.navigationButtonRef.current!);
    }

    componentWillUnmount() {
        this.resizeObserver.disconnect();
    }

    onDatasetSelectResize = () => {
        this.setState({
            datasetSelectHeight: this.navigationButtonRef.current?.clientHeight || 0,
        });
    };

    createField = ({field}: {field: Field}) => {
        const dataset = this.props.dataset!;

        const withAvatar = mapFieldAvatar(field, dataset.dataset?.source_avatars || []);
        const preparedField = prepareFieldForCreate({
            field: withAvatar,
            dataset,
        });

        this.props.updateDatasetByValidation({
            dataset,
            updates: [
                {
                    action: 'add_field',
                    field: preparedField,
                },
            ],
        });
    };

    // Without the groupingChanged flag, the following case breaks:
    // - duplicate the formula field of the date|datetime type
    // - changing his grouping
    updateField = ({field, groupingChanged}: {field: Field; groupingChanged?: boolean}) => {
        const dataset = this.props.dataset!;

        const withAvatar = mapFieldAvatar(field, dataset.dataset?.source_avatars || []);
        const preparedField = prepareFieldForUpdate({
            field: withAvatar,
            groupingChanged,
        });

        this.props.updateDatasetByValidation({
            dataset,
            updates: [
                {
                    action: 'update_field',
                    field: preparedField,
                },
            ],
        });
    };

    saveAsNewField = (field: Field) => {
        const {updates} = this.props;
        const dataset = this.props.dataset!;

        const resultSchema = getResultSchemaFromDataset(dataset);

        const guid = uuidv1();

        let {title} = field;

        const fieldNext: Update['field'] = {
            ...field,
            guid,
        };

        const existedTitles = [...resultSchema, ...updates].map(
            (row) => (row as DatasetField).title || (row as Update).field.title || '',
        );
        title = generateNextTitle(existedTitles, title);

        fieldNext.title = title;
        fieldNext.originalFormula = field.originalFormula || field.formula;

        if (field.grouping && field.grouping !== 'none') {
            const [operation, mode] = field.grouping.split('-');

            let functionName;
            if (operation === 'trunc') {
                functionName = 'datetrunc';
            } else {
                functionName = 'datepart';
                fieldNext.data_type = DATASET_FIELD_TYPES.INTEGER;
                fieldNext.cast = DATASET_FIELD_TYPES.INTEGER;
            }

            field.formula = `${functionName}([${field.originalTitle || field.title}], "${mode}")`;

            fieldNext.grouping = field.grouping;

            fieldNext.originalDateCast = field.cast;
            fieldNext.originalSource = field.source;
        }

        if (field.formula) {
            // If there is a formula there, then we will put down all the accompanying attributes of the formula

            // In the grouping, we will allow aggregation
            if (fieldNext.grouping && fieldNext.grouping !== 'none') {
                fieldNext.aggregation = field.aggregation;
            } else {
                fieldNext.aggregation = field.aggregation || 'none';
            }

            fieldNext.calc_mode = 'formula';
            fieldNext.formula = field.formula;
            fieldNext.source = '';
        } else {
            // If there is just a field, then we will put down all the accompanying attributes of a simple field
            fieldNext.aggregation = field.aggregation;
            fieldNext.calc_mode = 'direct';
            fieldNext.source = field.source;
            fieldNext.cast = field.cast;
            fieldNext.data_type = field.data_type;
        }

        return this.props.updateDatasetByValidation({
            dataset,
            updates: [
                {
                    action: 'add_field',
                    field: fieldNext,
                },
            ],
        });
    };

    removeField = async ({field}: {field: Field}) => {
        const {dataset} = this.props;

        const failed = await (this.props.updateDatasetByValidation({
            dataset: dataset!,
            updates: [
                {
                    action: 'delete_field',
                    field,
                },
            ],
        }) as unknown as Promise<boolean>);

        if (failed) {
            this.props.toaster.add({
                title: i18n('wizard', 'label_error-remove-field'),
                name: 'WIZARD',
                theme: 'danger',
            });
        }
    };

    openDialogFieldEditor = async (item?: Field) => {
        const {dataset, fields, workbookId} = this.props;

        const fieldEditorFields = fields.filter(
            (field) => !field.quickFormula && !field.hidden && !field.virtual,
        );

        let field: Field | undefined;
        if (item) {
            if (item.local) {
                if (item.formula) {
                    field = item;
                } else {
                    field = {
                        ...item,
                        local: false,
                        title: '',
                        guid: uuidv1(),
                        calc_mode: 'formula' as DatasetFieldCalcMode,
                        formula: `[${item.originalTitle || item.title}]`,
                    };
                }
            } else if (item.formula) {
                // Editing an existing formula field is an update, not a copy: keeping the
                // title and guid lets the editor save it instead of only offering
                // "Save as new field".
                field = item;
            } else {
                field = {
                    ...item,
                    title: '',
                    guid: uuidv1(),
                    fakeTitle: '',
                    calc_mode: 'formula' as DatasetFieldCalcMode,
                    formula: `[${item.originalTitle || item.title}]`,
                };
            }
        }

        if (dataset) {
            const props: DialogFieldEditorProps<Field> = {
                datasetContent: dataset.dataset,
                datasetId: dataset.id,
                workbookId: workbookId ?? null,
                datasetOptions: dataset.options,
                field,
                fields: fieldEditorFields,
                onlyFormulaEditor: true,
                onClose: this.closeDialogFieldEditor,
                onSave: this.onSaveDialogFieldEditor,
                onCreate: this.onCreateDialogFieldEditor,
                onLoadStart: () => {
                    this.setState({fieldEditorLoading: true});
                },
                onLoadComplete: () => {
                    this.setState({fieldEditorLoading: false});
                },
            };
            this.props.openDialog({
                id: DIALOG_FIELD_EDITOR,
                props,
            });
        }
    };

    closeDialogFieldEditor = () => {
        this.props.closeDialog();
    };

    onNavigationClick = async (data: {entryId: string}) => {
        const {
            datasetError,
            datasets,
            datasetApiErrors,
            fetchDataset,
            removeDataset,
            setCurrentDataset,
            toggleNavigation,
            datasetId,
            setDatasetApiErrors,
        } = this.props;

        const newDatasetId = data.entryId;

        toggleNavigation(false);

        const prevDatasetId = this.state.replaceDatasetId || datasetId;

        const prevDataset = datasets.find((dataset) => dataset.id === prevDatasetId);

        if (prevDataset) {
            if (prevDataset.id !== data.entryId) {
                const existingDataset = datasets.find(
                    (someDataset) => someDataset.id === newDatasetId,
                );

                if (existingDataset) {
                    setCurrentDataset({dataset: existingDataset});
                } else {
                    await fetchDataset({
                        id: newDatasetId,
                        replacing: this.state.navigationMode === 'replace',
                    });

                    const {dataset: newDataset} = this.props;

                    if (this.state.navigationMode === 'replace') {
                        this.setState({datasetReplacingInProgress: true});
                        await removeDataset({
                            datasetId: prevDataset.id,
                            newDataset,
                        });

                        if (datasets.length > 1) {
                            this.openDialogMultidataset({initedDataset: newDataset});
                        }
                    } else if (!datasetError) {
                        this.openDialogMultidataset({initedDataset: newDataset});
                    }
                }
            }
        } else {
            if (datasetApiErrors.some((item) => item.datasetId === prevDatasetId)) {
                setDatasetApiErrors({
                    datasetApiErrors: datasetApiErrors.filter(
                        (item) => item.datasetId !== prevDatasetId,
                    ),
                });
            }

            await fetchDataset({
                id: newDatasetId,
            });
        }

        this.setState({
            navigationMode: '',
            replaceDatasetId: '',
            datasetReplacingInProgress: false,
        });
    };

    onDatasetChange = (dataset: Dataset) => {
        if (this.props.dataset !== dataset) {
            this.props.setCurrentDataset({dataset});
        }
    };

    onPreselectClick = () => {
        this.props.toggleNavigation();
    };

    onOpenDatasetClick = (id: string, isSharedDataset: boolean) => {
        const url = new URL(`${DL.ENDPOINTS.dataset}/${id}`, window.location.origin);
        if (isSharedDataset && this.props.workbookId) {
            url.searchParams.set(URL_QUERY.BINDED_WORKBOOK, this.props.workbookId);
        }
        window.open(url);
    };

    onAddDatasetClick = () => {
        const {toggleNavigation} = this.props;

        this.setState({
            navigationMode: 'add',
        });

        toggleNavigation(true);
    };

    onReplaceDatasetClick = (id: string) => {
        const {toggleNavigation} = this.props;

        this.setState({
            navigationMode: 'replace',
            replaceDatasetId: id,
        });

        toggleNavigation(true);
    };

    onRemoveDatasetClick = (datasetId: string) => {
        const {removeDataset, setDatasetApiErrors, datasetApiErrors} = this.props;

        if (window.confirm(i18n('wizard', 'toast_confirm-remove-item'))) {
            removeDataset({datasetId});

            if (datasetApiErrors.some((item) => item.datasetId === datasetId)) {
                setDatasetApiErrors({
                    datasetApiErrors: datasetApiErrors.filter(
                        (item) => item.datasetId !== datasetId,
                    ),
                });
            }
        }
    };

    onButtonDatasetTryAgainClick = () => {
        const {extractEntryId} = registry.common.functions.getAll();
        const entryId = extractEntryId(window.location.pathname);

        if (entryId) {
            this.props.fetchWidget({entryId});
        }
    };

    onButtonDatasetRequestRightsClick = () => {
        const {dataset, entryDialoguesRef, datasetId} = this.props;

        entryDialoguesRef.current!.open({
            dialog: EntryDialogName.Unlock,
            dialogProps: {
                // @ts-ignore
                entry: {
                    ...dataset,
                    entryId: datasetId || dataset!.id,
                },
            },
        });
    };

    onNavigationClose = (event: any) => {
        const {toggleNavigation, isNavigationVisible} = this.props;

        const className = event.target.getAttribute('class') || '';

        // TODO: this logic is clearly not the best. onOutsideClick should be handled correctly inside the Popup, but this does not happen
        if (isNavigationVisible) {
            if (
                (this.navigationButtonRef.current &&
                    !this.navigationButtonRef.current.contains(event.target) &&
                    className.indexOf &&
                    className.indexOf('menu__') === -1 &&
                    className.indexOf('multidataset') === -1 &&
                    event.composedPath().every((x: any) => {
                        const pathElementClassName = x.getAttribute?.('class');
                        return (
                            !pathElementClassName ||
                            pathElementClassName.indexOf('dl-navigation-minimal__popup') === -1
                        );
                    })) ||
                (event instanceof KeyboardEvent && event.code === 'Escape')
            ) {
                toggleNavigation(false);
            }
        }
    };

    onSaveDialogFieldEditor = (field: Field) => {
        // `onSave` only fires for an already existing field, so it is always an update —
        // for a dataset field it becomes a chart-scoped `update_field`.
        this.updateField({field: field});

        this.closeDialogFieldEditor();
    };

    onCreateDialogFieldEditor = (field: DatasetField) => {
        this.createField({field: field as Field});

        this.closeDialogFieldEditor();
    };

    openDialogField = (
        item: Field,
        extra: {
            title?: boolean;
            label?: string;
            hideLabel?: boolean;
        },
    ) => {
        const {dataset, visualization} = this.props;
        this.props.openDialog({
            id: DIALOG_FIELD,
            props: {
                item,
                extra,
                visualization,
                options: dataset && dataset.options,
                onCancel: this.closeDialogField,
                formattingEnabled: false,
                onApply: this.onDialogFieldApply.bind(null, item),
                markupTypeEnabled: false,
            },
        });
    };

    closeDialogField = () => {
        this.props.closeDialog();
    };

    openDialogMultidataset = ({initedDataset}: {initedDataset?: Dataset}) =>
        this.props.openDialogMultidataset({
            onAddDatasetClick: this.onAddDialogMultidatasetClick,
            onRemoveDatasetClick: this.onRemoveDialogMultidatasetClick,
            onApply: this.onApplyDialogMultidataset,
            initedDataset,
        });

    onClickEditDatasetItem = (item: Field) => {
        if ((item as unknown as {asPseudo: boolean}).asPseudo) {
            return;
        }

        this.openDialogFieldEditor(item);
    };

    onClickDuplicateDatasetItem = (item: Field) => {
        return this.saveAsNewField(item);
    };

    onClickRemoveDatasetItem = async (item: Field) => {
        // Dataset fields are removed from this chart with a `delete_field` update, so the
        // column actually disappears instead of staying until it is removed by hand.
        return this.removeField({field: item});
    };

    onApplyDialogMultidataset = ({links}: {links: Link[]}) => {
        const {setLinks, updatePreviewAndClientChartsConfig, closeDialog} = this.props;

        // It is necessary to update the reference to the array and redraw the components that depend on it
        const newLinks = [...links];

        setLinks({
            links: newLinks,
        });

        updatePreviewAndClientChartsConfig({});

        closeDialog();
    };

    onAddDialogMultidatasetClick = () => {
        const {closeDialog, toggleNavigation} = this.props;

        closeDialog();

        this.setState({
            navigationMode: 'add',
        });

        toggleNavigation(true);
    };

    onRemoveDialogMultidatasetClick = (dataset: Dataset) => {
        if (confirm(i18n('wizard', 'toast_confirm-remove-item'))) {
            this.props.removeDataset({datasetId: dataset.id});
        }
    };

    onSearchInputChange = (value: string) => {
        this.setState(
            {
                searchPhrase: value,
            },
            () => {
                if (this.debouncedApply) {
                    this.debouncedApply.cancel();
                }

                const searchPhrase = value.toLowerCase();

                this.debouncedApply = _debounce(() => {
                    this.setState({
                        appliedSearchPhrase: searchPhrase,
                    });
                }, 150);

                this.debouncedApply();
            },
        );
    };

    handleCreateParameterField = (field: DatasetField) => {
        const {dataset} = this.props;

        if (!dataset) {
            return;
        }

        const parameterField = {
            ...field,
            datasetId: dataset.id,
            local: true,
        } as Field;

        this.props.updateDatasetByValidation({
            dataset,
            updates: [
                {
                    action: 'add_field',
                    field: parameterField,
                },
            ],
        });
    };

    renderDatasetItem = (props: any) => {
        const datasetItemProps: DatasetItemProps = {
            dndProps: props,
            links: this.props.links,
            removeHierarchy: this.removeHierarchy,
            openHierarchyEditor: this.props.openHierarchyEditor,
            openDialogField: this.openDialogField,
            onClickEditDatasetItem: this.onClickEditDatasetItem,
            openDialogMultidataset: this.openDialogMultidataset.bind(null, {}),
            openDialog: this.props.openDialog,
            onClickDuplicateDatasetItem: async (item) => {
                this.setState({
                    datasetItemsLoading: true,
                });

                await this.onClickDuplicateDatasetItem(item);

                this.setState({
                    datasetItemsLoading: false,
                });
            },
            onClickRemoveDatasetItem: async (item) => {
                this.setState({
                    datasetItemsLoading: true,
                });

                await this.onClickRemoveDatasetItem(item);

                this.setState({
                    datasetItemsLoading: false,
                });
            },
        };

        // div is necessary because DnDItem needs a `native element node', not a React component
        return (
            <div>
                <DatasetItem {...datasetItemProps} />
            </div>
        );
    };

    private getVisualizationLayers(): any[] {
        const vis: any = this.props.visualization || {};
        return vis.layers?.length ? vis.layers : [vis];
    }

    private datasetFieldsForRepair(): Field[] {
        if (this.state.lastCheckedFields?.length) {
            return this.state.lastCheckedFields;
        }
        const {dataset, fields} = this.props;
        // Never fall back to the extended wizard list: it contains the chart's own local
        // fields, so a deleted dataset field would look present and the check would pass.
        const schema = dataset?.dataset?.result_schema as unknown as Field[] | undefined;
        if (schema?.length) {
            return schema;
        }
        return ((fields as unknown as Field[]) || []).filter(
            (field) => !(field as unknown as {local?: boolean}).local,
        );
    }

    /** The dataset schema from the server, never the cached redux copy. */
    private async fetchDatasetFields(datasetId: string): Promise<Field[]> {
        try {
            const response = await fetch(`/api/v1/datasets/${datasetId}/fields?_=${Date.now()}`, {
                credentials: 'include',
                cache: 'no-store',
            });
            if (!response.ok) {
                return [];
            }
            const data = await response.json();
            const fields = (data.fields || data.result?.fields || []) as Field[];
            return fields.map((field) => ({
                ...field,
                guid: field.guid || (field as unknown as {id?: string}).id || '',
            }));
        } catch {
            return [];
        }
    }

    private collectFieldProblems(datasetFields: Field[]) {
        const byGuid = new Set(datasetFields.map((field) => field.guid));
        const problems: NonNullable<State['fieldProblems']> = [];
        this.getVisualizationLayers().forEach((layer, layerIndex) => {
            (layer?.placeholders || []).forEach((placeholder: any) => {
                (placeholder.items || []).forEach((item: any, index: number) => {
                    if (item.type === 'PSEUDO' || item.local) {
                        return;
                    }
                    if (!item.guid || !byGuid.has(item.guid)) {
                        problems.push({
                            layerIndex,
                            placeholderId: placeholder.id,
                            placeholderTitle: placeholder.title || placeholder.id,
                            index,
                            title: item.title,
                            dataType: item.data_type,
                        });
                    }
                });
            });
        });
        return problems;
    }

    private applyProblems(nextProblems: NonNullable<State['fieldProblems']> | null) {
        this.setState({fieldProblems: nextProblems});
        this.props.updatePreviewAndClientChartsConfig({});
    }

    private removeProblemItem = (problem: NonNullable<State['fieldProblems']>[number]) => {
        if (problem.kind === 'formula') {
            const updates = ((this.props.updates || []) as Array<unknown>).filter(
                (_item, index) => index !== problem.updateIndex,
            );
            this.props.setUpdates({updates: updates as never});
            this.getVisualizationLayers().forEach((layer) => {
                (layer?.placeholders || []).forEach((placeholder: any) => {
                    const items = (placeholder.items || []).filter(
                        (item: any) => item.guid !== problem.guid,
                    );
                    if (items.length !== (placeholder.items || []).length) {
                        this.props.setVisualizationPlaceholderItems({
                            visualization: layer,
                            placeholder,
                            items,
                        });
                    }
                });
            });
            const remaining = (this.state.fieldProblems || []).filter((item) => item !== problem);
            this.applyProblems(remaining.length ? remaining : null);
            return;
        }
        const layers = this.getVisualizationLayers();
        const layer = layers[problem.layerIndex ?? -1];
        const placeholder = (layer?.placeholders || []).find(
            (item: any) => item.id === problem.placeholderId,
        );
        if (!placeholder) {
            return;
        }
        const items = (placeholder.items || []).filter(
            (_: unknown, index: number) => index !== problem.index,
        );
        this.props.setVisualizationPlaceholderItems({
            visualization: layer,
            placeholder,
            items,
        });
        const datasetFields = this.datasetFieldsForRepair();
        // `setVisualizationPlaceholderItems` is async through connect; the local model is
        // already updated, so filter the current list by the removed position.
        const remaining = (this.state.fieldProblems || [])
            .filter(
                (item) =>
                    item.layerIndex !== problem.layerIndex ||
                    item.placeholderId !== problem.placeholderId,
            )
            .map((item) =>
                item.layerIndex === problem.layerIndex &&
                item.placeholderId === problem.placeholderId &&
                (item.index ?? 0) > (problem.index ?? 0)
                    ? {...item, index: (item.index ?? 1) - 1}
                    : item,
            );
        this.applyProblems(remaining.length ? remaining : this.collectFieldProblems(datasetFields));
    };

    private replaceProblemItem = (
        problem: NonNullable<State['fieldProblems']>[number],
        replacement: Field,
    ) => {
        const layers = this.getVisualizationLayers();
        const layer = layers[problem.layerIndex ?? -1];
        const placeholder = (layer?.placeholders || []).find(
            (item: any) => item.id === problem.placeholderId,
        );
        if (!placeholder) {
            return;
        }
        const items = (placeholder.items || []).map((item: Field, index: number) =>
            index === problem.index
                ? {...item, ...replacement, datasetId: this.props.dataset?.id, local: false}
                : item,
        );
        this.props.setVisualizationPlaceholderItems({
            visualization: layer,
            placeholder,
            items,
        });
        const remaining = (this.state.fieldProblems || []).filter(
            (item) =>
                item.layerIndex !== problem.layerIndex ||
                item.placeholderId !== problem.placeholderId ||
                item.index !== problem.index,
        );
        this.applyProblems(remaining.length ? remaining : null);
    };

    /** One click after a dataset replacement: re-link chart fields to the current dataset. */
    checkFields = async () => {
        const datasetId = this.props.dataset?.id;
        const freshFields = datasetId ? await this.fetchDatasetFields(datasetId) : [];
        const datasetFields = freshFields.length ? freshFields : this.datasetFieldsForRepair();
        this.setState({lastCheckedFields: datasetFields});
        const normalize = (title: string) =>
            String(title || '')
                .replace(/[\[\]]/g, '')
                .replace(/[✅⚠️❌]/g, '')
                .trim()
                .toLowerCase();
        const byGuid = new Map(datasetFields.map((field) => [field.guid, field]));
        const byTitle = new Map(datasetFields.map((field) => [normalize(field.title), field]));
        const titleSet = new Set(datasetFields.map((field) => normalize(field.title)));
        let fixed = 0;
        const problems: NonNullable<State['fieldProblems']> = [];
        this.getVisualizationLayers().forEach((layer, layerIndex) => {
            (layer?.placeholders || []).forEach((placeholder: any) => {
                const items = (placeholder.items || []).map((item: Field, index: number) => {
                    if ((item as unknown as {type?: string}).type === 'PSEUDO') {
                        return item;
                    }
                    if (item.local && (item.quickFormula || item.formula)) {
                        // A chart-level formula field is valid without being in the dataset.
                        return item;
                    }
                    if (item.local) {
                        const sourceName = normalize(
                            (item as unknown as {source?: string}).source || item.title,
                        );
                        if (!sourceName || !titleSet.has(sourceName)) {
                            problems.push({
                                layerIndex,
                                placeholderId: placeholder.id,
                                placeholderTitle: placeholder.title || placeholder.id,
                                index,
                                title: item.fakeTitle || item.originalTitle || item.title,
                                dataType: item.data_type,
                            });
                            return item;
                        }
                    }
                    const resolved =
                        (item.guid && byGuid.get(item.guid)) ||
                        byTitle.get(normalize(item.title));
                    if (!resolved) {
                        problems.push({
                            layerIndex,
                            placeholderId: placeholder.id,
                            placeholderTitle: placeholder.title || placeholder.id,
                            index,
                            title: item.title,
                            dataType: item.data_type,
                        });
                        return item;
                    }
                    const resolvedItem = resolved as Field;
                    const changed =
                        item.guid !== resolvedItem.guid ||
                        item.title !== resolvedItem.title ||
                        item.data_type !== resolvedItem.data_type ||
                        item.aggregation !== resolvedItem.aggregation ||
                        item.local === true ||
                        Boolean(
                            (item as unknown as {conflict?: unknown}).conflict ||
                                (item as unknown as {undragable?: unknown}).undragable ||
                                item.valid === false,
                        );
                    if (!changed) {
                        return item;
                    }
                    fixed += 1;
                    const next = {
                        ...item,
                        ...resolvedItem,
                        datasetId: this.props.dataset?.id,
                        local: false,
                        conflict: undefined,
                        undragable: false,
                        valid: true,
                    } as Field & {conflict?: string; undragable?: boolean};
                    delete next.conflict;
                    delete next.undragable;
                    return next;
                });
                this.props.setVisualizationPlaceholderItems({
                    visualization: layer,
                    placeholder,
                    items,
                });
            });
        });
        // Local formulas may reference dataset fields that no longer exist (`[Продажа]`).
        // Those fields cannot be re-linked, so they are reported with the missing names.
        const updateFields = (this.props.updates || []) as Array<{action?: string; field?: any}>;
        updateFields.forEach((update, updateIndex) => {
            const field = update.field;
            if (!field || (update.action !== 'add_field' && update.action !== 'update_field')) {
                return;
            }
            const refs = [...String(field.formula || '').matchAll(/\[([^\]]+)\]/g)]
                .map((match) => normalize(match[1]))
                .filter((ref) => ref && !titleSet.has(ref));
            if (refs.length) {
                problems.push({
                    kind: 'formula',
                    title: field.title || field.formula,
                    guid: field.guid,
                    missingRefs: refs,
                    updateIndex,
                });
            }
        });
        this.props.updatePreviewAndClientChartsConfig({});
        if (problems.length) {
            this.setState({fieldProblems: problems});
        } else {
            this.setState({fieldProblems: null});
            this.props.toaster.add({
                title: fixed
                    ? `${i18n('wizard', 'toast_check_fields_fixed')}: ${fixed}`
                    : i18n('wizard', 'toast_nothing_to_fix'),
                name: 'wizard-check-fields',
                theme: 'success',
            });
        }
    };

    renderFieldProblemsDialog() {
        const problems = this.state.fieldProblems || [];
        const datasetFields = this.datasetFieldsForRepair();
        if (!problems.length) {
            return null;
        }
        return (
            <div className="dataset-problems">
                <div className="dataset-problems__card">
                    <div className="dataset-problems__header">
                        <span>
                            {i18n('wizard', 'label_missing_fields_title')}: {problems.length}
                        </span>
                        <button
                            type="button"
                            className="dataset-problems__close"
                            onClick={() => this.setState({fieldProblems: null})}
                        >
                            <Icon data={Xmark} size={16} />
                        </button>
                    </div>
                    <div className="dataset-problems__list">
                        {problems.map((problem) => {
                            const candidates = datasetFields.filter(
                                (field) =>
                                    !problem.dataType || field.data_type === problem.dataType,
                            );
                            return (
                                <div
                                    key={`${problem.layerIndex}-${problem.placeholderId}-${problem.index}`}
                                    className="dataset-problems__row"
                                >
                                    <span className="dataset-problems__title">
                                        {problem.title}
                                    </span>
                                    <span className="dataset-problems__where">
                                        {problem.kind === 'formula'
                                            ? `нет: ${(problem.missingRefs || []).join(', ')}`
                                            : problem.placeholderTitle}
                                    </span>
                                    {problem.kind === 'formula' ? (
                                        <span />
                                    ) : (
                                    <select
                                        className="dataset-problems__select"
                                        defaultValue=""
                                        onChange={(event) => {
                                            const field = candidates.find(
                                                (item) => item.guid === event.target.value,
                                            );
                                            if (field) {
                                                this.replaceProblemItem(problem, field);
                                            }
                                        }}
                                    >
                                        <option value="" disabled>
                                            {i18n('wizard', 'label_replace_with')}
                                        </option>
                                        {candidates.map((field) => (
                                            <option key={field.guid} value={field.guid}>
                                                {field.title}
                                            </option>
                                        ))}
                                    </select>
                                    )}
                                    <Button
                                        size="s"
                                        view="outlined"
                                        onClick={() => this.removeProblemItem(problem)}
                                    >
                                        {i18n('wizard', 'button_remove')}
                                    </Button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        );
    }

    renderSections = () => {
        const {visualization, dlDebugMode} = this.props;
        const invalidFieldsCount = (() => {
            const vis: any = visualization || {};
            const layers: any[] = vis.layers?.length ? vis.layers : [vis];
            const datasetGuids = new Set(
                ((this.props.fields || []) as unknown as Field[]).map((field) => field.guid),
            );
            let count = 0;
            layers.forEach((layer: any) =>
                (layer.placeholders || []).forEach((placeholder: any) =>
                    (placeholder.items || []).forEach((item: any) => {
                        // `Measure Names`, date axis and other pseudo fields never live in the
                        // dataset schema; counting them produced a permanent red "1".
                        if (item.type === 'PSEUDO') {
                            return;
                        }
                        const missingInDataset =
                            !item.local &&
                            item.guid &&
                            datasetGuids.size > 0 &&
                            !datasetGuids.has(item.guid);
                        if (item.conflict || item.valid === false || missingInDataset) {
                            count += 1;
                        }
                    }),
                ),
            );
            return count;
        })();
        let {dimensions, measures} = this.props;

        const {searchPhrase, appliedSearchPhrase, datasetItemsLoading} = this.state;

        ({dimensions, measures} = selectExtendedDimensionsAndMeasures(
            visualization,
            dimensions,
            measures,
        ));

        if (appliedSearchPhrase) {
            dimensions = dimensions.filter((item) =>
                matchDatasetFieldFilter(appliedSearchPhrase, dlDebugMode, {
                    title: item.title,
                    description: item.description,
                    guid: item.guid,
                }),
            );

            measures = measures.filter((item) =>
                matchDatasetFieldFilter(appliedSearchPhrase, dlDebugMode, {
                    title: item.title,
                    description: item.description,
                    guid: item.guid,
                }),
            );
        }

        const {fieldTypeFilters, fieldFiltersExpanded} = this.state;
        if (fieldTypeFilters.length) {
            const matchesType = (item: {data_type: DATASET_FIELD_TYPES}) =>
                fieldTypeFilters.includes(getCommonDataType(item.data_type));
            dimensions = dimensions.filter(matchesType);
            measures = measures.filter(matchesType);
        }

        const filteredDimensions = dimensions.filter(isFieldVisible);
        const filteredMeasures = measures.filter(isFieldVisible);

        return (
            <div
                className="dataset-wrapper"
                data-qa={SectionDatasetQA.DatasetFields}
                style={{
                    height: `calc(100% - ${this.state.datasetSelectHeight}px)`,
                }}
            >
                {datasetItemsLoading && (
                    <div className="dataset-veil">
                        <Loader className="dataset-fields-loader" size={'s'} />
                    </div>
                )}
                <div className="subcontainer actions-subcontainer">
                    <div className="subheader actions-subheader">
                        <SearchInput
                            text={searchPhrase}
                            placeholder={i18n('wizard', 'field_search')}
                            onChange={this.onSearchInputChange}
                        />

                        {this.renderAddButton()}
                    </div>
                    <div className="dataset-field-filters">
                        <div className="dataset-field-filters__header">
                            <button
                                type="button"
                                className="dataset-field-filters__toggle"
                                onClick={() =>
                                    this.setState({
                                        fieldFiltersExpanded: !fieldFiltersExpanded,
                                    })
                                }
                            >
                                <Icon
                                    data={fieldFiltersExpanded ? ChevronUp : ChevronDown}
                                    size={14}
                                />
                                <span>{i18n('wizard', 'label_field_filters')}</span>
                            </button>
                            <Button
                                view="outlined"
                                size="s"
                                onClick={this.checkFields}
                                title={i18n('wizard', 'button_check_fields')}
                                style={
                                    invalidFieldsCount
                                        ? {
                                              borderColor: 'rgba(255, 89, 89, 0.55)',
                                              color: '#ff9b9b',
                                              background: 'rgba(255, 89, 89, 0.12)',
                                          }
                                        : undefined
                                }
                            >
                                <Icon data={CircleCheck} size={14} />
                                <span className="dataset-field-filters__check-text">
                                    {i18n('wizard', 'button_check_fields')}
                                </span>
                                {invalidFieldsCount ? (
                                    <span className="dataset-field-filters__badge">
                                        {invalidFieldsCount}
                                    </span>
                                ) : null}
                            </Button>
                        </div>
                        {fieldFiltersExpanded ? (
                            <div className="dataset-field-type-filter">
                                {[
                                    {id: 'all', key: 'field_filter_all'},
                                    {
                                        id: CommonDataType.Date,
                                        key: 'field_filter_dates',
                                        iconType: DATASET_FIELD_TYPES.DATE,
                                    },
                                    {
                                        id: CommonDataType.String,
                                        key: 'field_filter_strings',
                                        iconType: DATASET_FIELD_TYPES.STRING,
                                    },
                                    {
                                        id: CommonDataType.Number,
                                        key: 'field_filter_numbers',
                                        iconType: DATASET_FIELD_TYPES.FLOAT,
                                    },
                                    {
                                        id: CommonDataType.Geo,
                                        key: 'field_filter_geo',
                                        iconType: DATASET_FIELD_TYPES.GEOPOINT,
                                    },
                                    {
                                        id: CommonDataType.Boolean,
                                        key: 'field_filter_boolean',
                                        iconType: DATASET_FIELD_TYPES.BOOLEAN,
                                    },
                                ].map((chip) => {
                                    const active =
                                        chip.id === 'all'
                                            ? fieldTypeFilters.length === 0
                                            : fieldTypeFilters.includes(chip.id);
                                    return (
                                        <button
                                            key={chip.id}
                                            type="button"
                                            className="dataset-field-type-filter__chip"
                                            style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: 6,
                                                height: 26,
                                                padding: '0 12px',
                                                borderRadius: 13,
                                                border: `1px solid ${
                                                    active
                                                        ? 'rgba(91, 156, 246, 0.7)'
                                                        : 'rgba(255, 255, 255, 0.16)'
                                                }`,
                                                background: active
                                                    ? 'rgba(91, 156, 246, 0.16)'
                                                    : 'transparent',
                                                color: active
                                                    ? '#8ab9ff'
                                                    : 'rgba(255, 255, 255, 0.72)',
                                                fontSize: 12,
                                                lineHeight: '24px',
                                                cursor: 'pointer',
                                                whiteSpace: 'nowrap',
                                            }}
                                            onClick={() =>
                                                this.setState(({fieldTypeFilters: current}) => {
                                                    if (chip.id === 'all') {
                                                        return {fieldTypeFilters: []};
                                                    }
                                                    return {
                                                        fieldTypeFilters: current.includes(chip.id)
                                                            ? current.filter(
                                                                  (id) => id !== chip.id,
                                                              )
                                                            : [...current, chip.id],
                                                    };
                                                })
                                            }
                                        >
                                            {chip.iconType ? (
                                                <Icon
                                                    data={getIconForDataType(chip.iconType)}
                                                    size={12}
                                                />
                                            ) : null}
                                            <span className="dataset-field-type-filter__text">
                                                {i18n('wizard', chip.key)}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ) : null}
                    </div>
                </div>
                <div className="subcontainer dimensions-subcontainer">
                    <div className="subheader dimensions-subheader">
                        <span>{i18n('wizard', 'section_dimensions')}</span>
                    </div>
                    <DNDContainer
                        id="dimensions-container"
                        noRemove={true}
                        items={filteredDimensions}
                        allowedTypes={ITEM_TYPES.DIMENSIONS}
                        wrapTo={this.renderDatasetItem}
                    />
                </div>
                {this.getHierarchySubcontainer()}
                <HierarchyEditor />
                {filteredMeasures.length > 0 && (
                    <div className="subcontainer measures-subcontainer">
                        <div className="subheader measures-subheader">
                            <span>{i18n('wizard', 'section_measures')}</span>
                        </div>
                        <DNDContainer
                            id="measures-container"
                            noRemove={true}
                            allowedTypes={ITEM_TYPES.MEASURES}
                            items={filteredMeasures}
                            wrapTo={this.renderDatasetItem}
                        />
                    </div>
                )}
                {this.state.fieldProblems ? this.renderFieldProblemsDialog() : null}
                <FieldsContainer
                    wrapTo={this.renderDatasetItem}
                    appliedSearchPhrase={appliedSearchPhrase}
                />
            </div>
        );
    };

    getHierarchySubcontainer() {
        let {hierarchies} = this.props;
        const {appliedSearchPhrase} = this.state;

        if (!hierarchies.length) {
            return null;
        }

        if (appliedSearchPhrase) {
            hierarchies = hierarchies.filter((item) => {
                return item.title.toLowerCase().includes(appliedSearchPhrase);
            });
        }

        return (
            <div className="subcontainer hierarchy-subcontainer">
                <div className="subheader hierarchy-subheader">
                    <span>{i18n('wizard', 'section_hierarchy')}</span>
                </div>
                <DNDContainer
                    id="hierarchy-container"
                    noRemove={true}
                    items={hierarchies}
                    wrapTo={this.renderDatasetItem}
                />
            </div>
        );
    }

    renderBlank() {
        return (
            <div className="dataset-blank" data-qa={SectionDatasetQA.DatasetEmptyMessage}>
                {i18n('wizard', 'label_dataset-blank')}
            </div>
        );
    }

    renderSectionsOrBlank = () => {
        const {datasetLoading, datasetLoaded, datasetError} = this.props;
        const {datasetReplacingInProgress} = this.state;

        if (datasetLoading || datasetReplacingInProgress) {
            return <Loader className="dataset-fields-loader" size={'s'} />;
        }

        if (datasetError) {
            const {status, details} = Utils.parseErrorResponse(datasetError);
            const scope = details.scope || 'dataset';

            let datasetErrorText;

            if (status === 403) {
                datasetErrorText =
                    DATASET_ERRORS[`403-${scope}` as keyof typeof DATASET_ERRORS] ||
                    DATASET_ERRORS.UNKNOWN;
            } else {
                datasetErrorText =
                    DATASET_ERRORS[status as keyof typeof DATASET_ERRORS] || DATASET_ERRORS.UNKNOWN;
            }

            let errorContent;

            if (datasetErrorText === DATASET_ERRORS['403-dataset']) {
                errorContent = (
                    <div>
                        <Button
                            qa={SectionDatasetQA.RequestDatasetAccess}
                            onClick={this.onButtonDatasetRequestRightsClick}
                            view={'action'}
                            size="l"
                        >
                            {i18n('wizard', 'button_access-rights')}
                        </Button>
                    </div>
                );
            } else if (datasetErrorText === DATASET_ERRORS[404]) {
                errorContent = <div></div>;
            } else {
                errorContent = (
                    <div>
                        <Button
                            className="btn-retry"
                            onClick={this.onButtonDatasetTryAgainClick}
                            view={'action'}
                            qa="wizard-dataset-btn-retry"
                            size="l"
                        >
                            {i18n('wizard', 'button_retry')}
                        </Button>
                    </div>
                );
            }

            return (
                <div className="error">
                    {i18n('wizard', datasetErrorText)}
                    {errorContent}
                </div>
            );
        }

        return datasetLoaded ? this.renderSections() : this.renderBlank();
    };

    removeHierarchy = (hierarchy: HierarchyField) => {
        const hierarchies = this.props.hierarchies.filter((el) => el.guid !== hierarchy.guid);

        this.props.setHierarchies({
            hierarchies,
        });

        this.props.updatePreviewAndClientChartsConfig({});
    };

    renderAddButton() {
        return (
            <DropdownMenu
                size="s"
                switcherWrapperClassName="add-param-btn-wrapper"
                renderSwitcher={({onClick, onKeyDown}) => (
                    <Button
                        className="add-param-btn"
                        view="outlined"
                        size="m"
                        loading={this.state.fieldEditorLoading}
                        qa="add-param"
                        onClick={onClick}
                        onKeyDown={onKeyDown}
                    >
                        <Icon data={iconPlus} size={15} />
                    </Button>
                )}
                items={this.getDropdownItems()}
            />
        );
    }

    render() {
        const {
            sdk,
            dataset,
            datasets,
            datasetApiErrors,
            datasetLoading,
            isNavigationVisible,
            datasetLoaded,
            widget,
        } = this.props;

        const workbookId = widget.workbookId as string;

        const startFrom = widget?.key.replace(/[^/]+$/, '');

        const {getPlaceSelectParameters} = registry.common.functions.getAll();

        return (
            <div
                className={`datasets-container${!datasetLoaded ? ' blank' : ''}`}
                data-qa={SectionDatasetQA.DatasetContainer}
            >
                <div
                    className="actions-container datasets-actions-container"
                    ref={this.navigationButtonRef}
                >
                    {datasetLoading ? (
                        <div className="datasets-actions-loader-wrapper">
                            <Loader className="dataset-list-loader" size="s" />
                        </div>
                    ) : (
                        <React.Fragment>
                            <DatasetSelect
                                dataset={dataset}
                                datasets={datasets}
                                datasetApiErrors={datasetApiErrors}
                                onChange={this.onDatasetChange}
                                onPreselectClick={this.onPreselectClick}
                                onOpenDatasetClick={this.onOpenDatasetClick}
                                onAddDatasetClick={this.onAddDatasetClick}
                                onReplaceDatasetClick={this.onReplaceDatasetClick}
                                openDialogMultidataset={this.openDialogMultidataset}
                                onRemoveDatasetClick={this.onRemoveDatasetClick}
                                toggleNavigation={this.props.toggleNavigation}
                                isPopupVisible={this.props.isNavigationVisible}
                            />
                            {workbookId ? (
                                <WorkbookNavigationMinimal
                                    anchor={this.navigationButtonRef}
                                    visible={isNavigationVisible}
                                    onClose={this.onNavigationClose}
                                    onEntryClick={this.onNavigationClick}
                                    workbookId={workbookId}
                                    scope={EntryScope.Dataset}
                                />
                            ) : (
                                <NavigationMinimal
                                    sdk={sdk}
                                    anchor={this.navigationButtonRef}
                                    visible={isNavigationVisible}
                                    onClose={this.onNavigationClose}
                                    onEntryClick={this.onNavigationClick}
                                    clickableScope="dataset"
                                    scope="dataset"
                                    startFrom={startFrom}
                                    ignoreWorkbookEntries={true}
                                    ignoreSharedEntries={true}
                                    placeSelectParameters={getPlaceSelectParameters([
                                        PLACE.ROOT,
                                        PLACE.FAVORITES,
                                        PLACE.DATASETS,
                                    ])}
                                />
                            )}
                        </React.Fragment>
                    )}
                </div>
                {this.renderSectionsOrBlank()}
            </div>
        );
    }

    private getDropdownItems = (): DropdownMenuItem[] => {
        return [
            {
                action: () => {
                    this.openDialogFieldEditor();
                },
                text: i18n('wizard', 'add_field_item'),
                qa: SectionDatasetQA.CreateFieldButton,
            },
            {
                action: () => {
                    this.props.openHierarchyEditor();
                },
                text: i18n('wizard', 'add_hierarchy_item'),
                qa: SectionDatasetQA.CreateHierarchyButton,
            },
            {
                action: () => {
                    this.props.openDialogParameter({
                        type: 'create',
                        onApply: this.handleCreateParameterField,
                    });
                },
                text: i18n('wizard', 'add_parameter_item'),
                qa: SectionDatasetQA.CreateParameterButton,
            },
        ];
    };

    private onDialogFieldApply = (
        target: Field,
        {title, cast, aggregation, format, grouping, formatting}: DialogFieldState,
    ) => {
        let groupingChanged = false;

        if (target.title !== title) {
            target.title = title!;
        }

        if (target.format !== format) {
            target.format = format!;
        }

        if (target.cast !== cast) {
            // TODO: there are a couple of similar places, probably this good can be carried out in a separate function
            if (cast === 'date') {
                target.format = AVAILABLE_DATE_FORMATS[2];
            } else if (cast === 'genericdatetime') {
                target.format = AVAILABLE_DATETIME_FORMATS[5];
            } else if (cast === 'datetimetz') {
                target.format = AVAILABLE_DATETIMETZ_FORMATS[7];
            }

            target.cast = cast!;
            target.data_type = cast as unknown as DATASET_FIELD_TYPES;
        }

        if (target.aggregation !== aggregation) {
            target.aggregation = aggregation!;
        }

        if (target.grouping !== grouping) {
            groupingChanged = true;
            target.grouping = grouping!;
        }

        if (target.formatting !== formatting) {
            target.formatting = formatting;
        }

        // A dataset field is edited through a chart-scoped `update_field`, not by creating a
        // copy: otherwise Apply leaves the old column in place and adds a renamed duplicate.
        this.updateField({field: target, groupingChanged});
        this.closeDialogField();
    };
}

const mapStateToProps = (state: DatalensGlobalState, ownProps: OwnProps) => {
    const {workbookId} = ownProps;

    let widget = selectWidget(state);

    if (widget.fake && workbookId) {
        widget = {
            ...widget,
            workbookId,
        };
    }

    return {
        datasetLoading: selectDatasetLoading(state),
        datasetLoaded: selectDatasetLoaded(state),
        isNavigationVisible: selectIsNavigationVisible(state),
        fields: selectFields(state),
        dataset: selectDataset(state),
        datasets: selectDatasets(state),
        datasetApiErrors: selectDatasetApiErrors(state),
        links: selectLinks(state),
        updates: selectUpdates(state),
        datasetError: selectDatasetError(state),
        measures: selectMeasures(state),
        dimensions: selectDimensions(state),
        visualization: selectVisualization(state),
        hierarchies: selectHierarchies(state),
        widget,
        datasetId: selectDatasetId(state),
        dlDebugMode: selectDebugMode(state),
    };
};

const mapDispatchToProps = (dispatch: Dispatch) => {
    return bindActionCreators(
        {
            updatePreviewAndClientChartsConfig,
            setVisualizationPlaceholderItems,
            setUpdates,
            fetchDataset,
            setCurrentDataset,
            removeDataset,
            setLinks,
            toggleNavigation,
            updateDatasetByValidation,
            setHierarchies,
            openHierarchyEditor,
            openDialog,
            closeDialog,
            fetchWidget,
            openDialogMultidataset,
            openDialogParameter,
            setDatasetApiErrors,
        },
        dispatch,
    );
};

export default connect(mapStateToProps, mapDispatchToProps)(SectionDataset);
