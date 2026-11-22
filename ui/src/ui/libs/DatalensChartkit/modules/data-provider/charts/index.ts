import type {ChartData} from '@gravity-ui/chartkit/gravity-charts';
import type {
    AxiosError,
    AxiosRequestConfig,
    AxiosResponse,
    CancelToken,
    CancelTokenSource,
} from 'axios';
import axios from 'axios';
import type {Series as HighchartSeries} from 'highcharts';
import Highcharts from 'highcharts';
import {i18n} from 'i18n';
import cloneDeep from 'lodash/cloneDeep';
import isEqual from 'lodash/isEqual';
import merge from 'lodash/merge';
import omit from 'lodash/omit';
import pick from 'lodash/pick';
import {stringify} from 'qs';
import type {
    ChartActivityResponseData,
    ChartsStats,
    DashChartRequestContext,
    StringParams,
    WizardType,
    WorkbookId,
} from 'shared';
import {
    ControlType,
    DL_COMPONENT_HEADER,
    DL_EMBED_TOKEN_HEADER,
    DashLoadPriority,
    DashTabItemControlSourceType,
    DlComponentHeader,
    ErrorCode,
    Feature,
    MAX_SEGMENTS_NUMBER,
    WidgetKind,
} from 'shared';
import {DL} from 'ui/constants/common';
import {
    isRunBatchEnabled,
    isRunBatchStreamEnabled,
    isUnsupportedBatchError,
    isUnsupportedBatchStreamError,
    markRunBatchStreamUnsupported,
    markRunBatchUnsupported,
} from 'ui/libs/chartRunBatch';
import {isEmbeddedEntry} from 'ui/utils/embedded';
import {isEnabledFeature} from 'ui/utils/isEnabledFeature';

import type {ChartWidgetData} from '../../../../../components/Widgets/Chart/types';
import {registry} from '../../../../../registry';
import type {WidgetType} from '../../../../../units/dash/modules/constants';
import {chartToTable} from '../../../ChartKit/helpers/gravity-charts/chart-to-table';
import {isNavigatorSerie} from '../../../ChartKit/modules/graph/config/config';
import type {
    ChartKitLoadSuccess,
    ChartKitProps,
} from '../../../components/ChartKitBase/ChartKitBase';
import type {
    ControlsOnlyWidget,
    DataProvider,
    GraphWidget,
    TableWidgetData,
    Widget,
} from '../../../types';
import axiosInstance, {initConcurrencyManager} from '../../axios/axios';
import {REQUEST_ID_HEADER, TRACE_ID_HEADER, URL_OPTIONS} from '../../constants/constants';
import type {ExtraParams} from '../../datalens-chartkit-custom-error/datalens-chartkit-custom-error';
import DatalensChartkitCustomError, {
    ERROR_CODE,
} from '../../datalens-chartkit-custom-error/datalens-chartkit-custom-error';
import URI from '../../uri/uri';
import {getChartKind} from '../helpers';

import {getGraph} from './get-graph/get-graph';
import processNode from './node';
import type {
    ChartsData,
    ChartsProps,
    LogItem,
    Logs,
    ResponseError,
    ResponseSourcesSuccess,
    ResponseSuccess,
    ResponseSuccessControls,
    ResponseSuccessNode,
    ResponseSuccessNodeBase,
    Settings,
    SourcesConfig,
} from './types';
import processWizard from './wizard';

// from export-data module
declare module 'highcharts' {
    interface Chart {
        getDataRows(multiLevelHeaders?: boolean): Array<Array<number | string>>;
    }
}

export const CHARTS_ERROR_CODE = {
    CONFIG_LOADING_ERROR: 'ERR.CHARTS.CONFIG_LOADING_ERROR',
    DEPS_RESOLVE_ERROR: 'ERR.CHARTS.DEPS_RESOLVE_ERROR',
    DATA_FETCHING_ERROR: 'ERR.CHARTS.DATA_FETCHING_ERROR',
    RUNTIME_ERROR: 'ERR.CHARTS.RUNTIME_ERROR',
    RUNTIME_TIMEOUT_ERROR: 'ERR.CHARTS.RUNTIME_TIMEOUT',
    ROWS_NUMBER_OVERSIZE: 'ERR.CHARTS.ROWS_NUMBER_OVERSIZE',
    TABLE_OVERSIZE: 'ERR.CHARTS.TABLE_OVERSIZE',
    SEGMENTS_OVERSIZE: 'ERR.CHARTS.SEGMENTS_OVERSIZE',
    PROCESSING_ERROR: 'ERR.CK.PROCESSING_ERROR',
    UNSUPPORTED_TYPE: 'ERR.CHARTS.UNSUPPORTED_TYPE',
    UNSUPPORTED_DATA_TYPE: 'ERR.CHARTS.UNSUPPORTED_DATA_TYPE',
    SECRETS_ACCESS: 'ERR.CHARTS.SECRETS_ACCESS',
} as const;

type EntitiesType =
    | 'text_node'
    | 'graph_node'
    | 'graph_wizard_node'
    | 'd3_wizard_node'
    | 'table_node'
    | 'table_wizard_node'
    | 'metric_node'
    | 'metric_wizard_node'
    | 'ymap_node'
    | 'ymap_wizard_node'
    | 'markdown_node'
    | 'markup_node'
    | 'markup_wizard_node'
    | 'markup_ql_node'
    | 'control_node'
    | 'map_node'
    | ControlType.Dash;

export type EntityConfig = {
    data: Object | undefined;
    meta: {stype: EntitiesType | WizardType | undefined};
    createdAt?: string;
};

export interface EntityRequestOptions {
    data: {
        config: EntityConfig | undefined;
        widgetType?: DashTabItemControlSourceType | WidgetType;
        params: StringParams | undefined;
        id?: string;
        key?: string;
        path?: string | undefined;
        uiOnly?: boolean;
        tabId?: string;
        responseOptions?: {
            includeConfig?: boolean;
            includeLogs?: boolean;
        };
        controlData?: {
            id: string;
            tabId?: string;
            widgetId?: string;
        };
        workbookId?: WorkbookId;
    };
    headers?: Record<string, any>;
    cancelToken?: CancelTokenSource['token'];
    'axios-retry'?: {
        retries: number;
    };
}

const STATS_COLLECT_TIMEOUT = 5 * 1000;

const CANCEL_REQUEST_CODE = 'REQUEST_CANCELED';

function isResponseSuccessNode(data: ResponseSuccess): data is ResponseSuccessNode {
    return 'type' in data;
}

const RUN_BATCH_WINDOW_MS = 0;
const RUN_BATCH_MAX = 64;
const STREAM_RENDER_BATCH_MS = 16;

type PendingRunRequest = {
    data: unknown;
    headers: Record<string, string | null>;
    endpoint: string;
    config: AxiosRequestConfig;
    requestId?: string;
    cancelToken?: CancelToken;
    signature: string;
    resolve: (response: AxiosResponse) => void;
    reject: (error: unknown) => void;
};

class ChartsDataProvider implements DataProvider<ChartsProps, ChartsData, CancelTokenSource> {
    static printLogs(logs?: string) {
        if (!logs) {
            return;
        }

        const engineLogs: Logs = logs.includes('__ee_special_value__')
            ? JSON.parse(logs, (_: string, value: string) => {
                  if (value === '__ee_special_value__NaN') {
                      return NaN;
                  }
                  if (value === '__ee_special_value__Infinity') {
                      return Infinity;
                  }
                  if (value === '__ee_special_value__-Infinity') {
                      return -Infinity;
                  }

                  return value;
              })
            : JSON.parse(logs);

        Object.entries<LogItem[][] | undefined>(engineLogs).forEach(([key, value]) => {
            /* eslint-disable no-console */
            if (value && value.length) {
                console.group(key);
                value.forEach((log) => {
                    const logValues = log.map((logItem) => logItem.value);
                    console.log(...logValues);
                });
                console.groupEnd();
                /* eslint-enable no-console */
            }
        });
    }

    static formatError(
        originalError: ResponseError['error'] & {
            extra?: {logs_v2?: string; sources?: ResponseSourcesSuccess; hideRetry?: boolean};
        },
        isEditMode: boolean,
    ) {
        let message = '';
        const code = originalError.code;
        let details: DatalensChartkitCustomError['details'] =
            'details' in originalError ? originalError.details : {};
        // @ts-ignore
        let debug: DatalensChartkitCustomError['debug'] =
            'debug' in originalError ? originalError.debug : {};
        const extra: ExtraParams = {
            ...(originalError.extra || {}),
            hideRetry: originalError.extra?.hideRetry || false,
            openedMore: isEditMode,
            showErrorMessage: true,
            showMore: false,
        };

        switch (originalError.code) {
            case CHARTS_ERROR_CODE.CONFIG_LOADING_ERROR:
                switch (originalError.details.code) {
                    case 403:
                        message = i18n('chartkit.data-provider', 'error-no-view-rights');
                        debug = details;
                        details = {};
                        extra.hideDebugInfo = true;
                        break;
                    case 404:
                        message = i18n('chartkit.data-provider', 'error-not-found');
                        debug = details;
                        details = {};
                        extra.hideRetry = false;
                        extra.hideDebugInfo = true;
                        break;
                    default:
                        message = i18n('chartkit.data-provider', 'error-not-loaded');
                        break;
                }
                break;
            case CHARTS_ERROR_CODE.DEPS_RESOLVE_ERROR:
            case CHARTS_ERROR_CODE.RUNTIME_ERROR: {
                message = i18n('chartkit.data-provider', 'error-execution');
                details = pick(originalError.details, 'stackTrace', 'description');
                debug = Object.assign(
                    debug,
                    omit(originalError.details, 'stackTrace', 'description'),
                );
                extra.hideDebugInfo = true;
                break;
            }
            case CHARTS_ERROR_CODE.RUNTIME_TIMEOUT_ERROR: {
                message = i18n('chartkit.data-provider', 'error-runtime-timeout');
                extra.hideRetry = false;
                extra.showMore = true;
                debug.code = originalError.code;
                break;
            }
            case CHARTS_ERROR_CODE.DATA_FETCHING_ERROR: {
                message = i18n('chartkit.data-provider', 'error-data-fetching');

                const detailsSources = Object.entries(originalError.details.sources);

                details = detailsSources.reduce((result: Record<string, object>, [key, value]) => {
                    const body =
                        typeof value.body === 'string' ? {response: value.body} : value.body;

                    const preparedError = {
                        code: value.code,
                        status: value.status,
                        sourceType: value.sourceType,
                        message: value.message,
                        details: value.details,
                        ...body,
                    };

                    if (preparedError.code === ErrorCode.ChytTableAccessDenied) {
                        message = i18n('chartkit.data-provider', 'error-chyt-table-access');
                        extra.openedMore = false;
                        extra.showErrorMessage = false;
                    }

                    result[key] = preparedError;
                    return result;
                }, {});

                debug.sources = originalError.details.sources;

                break;
            }
            case CHARTS_ERROR_CODE.ROWS_NUMBER_OVERSIZE:
                message = i18n('chartkit.data-provider', 'error-too-many-rows');
                extra.hideRetry = false;
                break;
            case CHARTS_ERROR_CODE.TABLE_OVERSIZE: {
                const detailsType = details.type as 'cells' | 'columns';
                const type = i18n('chartkit.data-provider', `error-oversize_${detailsType}`);
                message = i18n('chartkit.data-provider', 'error-oversize-table', {
                    type,
                });
                extra.hideRetry = false;

                delete details.type;
                break;
            }
            case CHARTS_ERROR_CODE.SEGMENTS_OVERSIZE: {
                message = i18n('chartkit.data-provider', 'error-oversize-segments', {
                    maxNumber: MAX_SEGMENTS_NUMBER,
                });
                extra.hideRetry = false;
                break;
            }
            case CHARTS_ERROR_CODE.SECRETS_ACCESS:
                message = i18n('chartkit.data-provider', 'error-secrets-access');
                details = {};
                break;
            case CHARTS_ERROR_CODE.UNSUPPORTED_DATA_TYPE:
                message = i18n('chartkit.data-provider', 'error-unsupported-data-type');
                extra.hideRetry = true;
                break;
        }

        return new DatalensChartkitCustomError(message, {code, details, debug, extra});
    }

    static graphToTable(graph: GraphWidget & ChartsData): TableWidgetData & ChartsData {
        // it looks expensive, but less labor-intensive than trying to parse all possible data options at the lines
        // @ts-ignore
        // TODO@types
        const chart = Highcharts.chart(
            document.createElement('div'),
            getGraph(Object.assign({highcharts: graph.libraryConfig}, graph.config), graph.data)
                .config,
        );

        const dataRows = chart.getDataRows();

        const head: TableWidgetData['data']['head'] = [];
        const rows: TableWidgetData['data']['rows'] = [];

        if (chart.xAxis[0].options.type === 'datetime') {
            head.push({
                id: 'date',
                name: i18n('chartkit.data-provider', 'date'),
                type: 'date',
            });
        } else {
            head.push({
                id: 'categories',
                name: i18n('chartkit.data-provider', 'categories'),
                type: 'text',
            });
        }

        const [firstRow, ...restRows] = dataRows;
        const [, ...restHead] = firstRow;

        restHead.forEach((name) => {
            head.push({
                id: name.toString(),
                name: name.toString(),
                type: 'number',
                view: 'number',
                precision: graph.config.precision,
            });
        });

        restRows.forEach((values) => {
            rows.push({values});
        });

        return {
            // TODO: in theory, you need to pick keys from WidgetBase and omit the libraryConfig key
            ...graph,
            type: 'table',
            config: {
                sort: head[0].id,
                order: 'desc',
            },
            data: {
                head,
                rows,
            },
        };
    }

    static postProcess(processed: Widget & ChartsData): Widget & ChartsData {
        const denormalizedParams = Object.keys(processed.params).reduce(
            (result: Record<string, string>, key) => {
                const value = processed.params[key];
                result[key] = Array.isArray(value) && value.length ? value[0] : (value as string);
                return result;
            },
            {},
        );
        /** @depreacted _editor_type to support links from the Stat */
        const chartType = denormalizedParams['_chart_type'] || denormalizedParams['_editor_type'];

        if (chartType === WidgetKind.Table) {
            switch (processed.type) {
                case WidgetKind.Graph: {
                    return ChartsDataProvider.graphToTable(processed);
                }
                case WidgetKind.GravityCharts: {
                    return {
                        ...processed,
                        type: 'table',
                        data: chartToTable({chartData: processed.data as ChartData}),
                    } as Widget & ChartsData;
                }
            }
        }

        if (processed.type === WidgetKind.GravityCharts) {
            const newConfig: GraphWidget['config'] = {
                hideComments:
                    denormalizedParams[URL_OPTIONS.HIDE_COMMENTS] === '1' ||
                    (processed.config?.hideComments &&
                        denormalizedParams[URL_OPTIONS.HIDE_COMMENTS] !== '0'),
                hideHolidays: denormalizedParams[URL_OPTIONS.HIDE_HOLIDAYS] === '1',
            };
            const withoutLineLimit = denormalizedParams[URL_OPTIONS.WITHOUT_LINE_LIMIT];

            if (withoutLineLimit !== undefined) {
                newConfig.withoutLineLimit = Boolean(withoutLineLimit);
            }

            return {
                ...processed,
                config: {
                    ...processed.config,
                    ...newConfig,
                },
            };
        }

        if (processed.type === 'graph') {
            const newConfig: GraphWidget['config'] = {
                hideComments:
                    denormalizedParams[URL_OPTIONS.HIDE_COMMENTS] === '1' ||
                    (processed.config.hideComments &&
                        denormalizedParams[URL_OPTIONS.HIDE_COMMENTS] !== '0'),
                hideHolidays: denormalizedParams[URL_OPTIONS.HIDE_HOLIDAYS] === '1',
                normalizeDiv: denormalizedParams[URL_OPTIONS.NORMALIZE_DIV] === '1',
                normalizeSub: denormalizedParams[URL_OPTIONS.NORMALIZE_SUB] === '1',
            };

            const withoutLineLimit = denormalizedParams[URL_OPTIONS.WITHOUT_LINE_LIMIT];
            if (withoutLineLimit !== undefined) {
                newConfig.withoutLineLimit = Boolean(withoutLineLimit);
            }

            const title = denormalizedParams['_graph_title'];
            if (title) {
                newConfig.title = title.toString();
            }

            const subtitle = denormalizedParams['_graph_subtitle'];
            if (subtitle) {
                newConfig.subtitle = subtitle.toString();
            }

            if (denormalizedParams['_highstock_start'] || denormalizedParams['_highstock_end']) {
                newConfig.highstock = {
                    override_range_min: parseInt(denormalizedParams['_highstock_start'], 10),
                    override_range_max: parseInt(denormalizedParams['_highstock_end'], 10),
                };
            }

            return {
                ...processed,
                config: {
                    ...processed.config,
                    ...newConfig,
                },
            };
        }

        return processed;
    }

    static gatherStats(input: ChartKitLoadSuccess<ChartsData>['data'] & {requestId: string}) {
        const {loadedData, widgetRendering, yandexMapAPIWaiting, requestId} = input;

        const widget = ('widgetData' in input ? input.widgetData : input.widget) as ChartWidgetData;

        const stats: ChartsStats = {
            url: window.location.href,
            requestId,
            groupId: null,
            scope: null,
            entryId: loadedData.entryId,
            query: stringify(loadedData.params, {arrayFormat: 'repeat'}),
            type: loadedData.type,
            widgetRendering,
            yandexMapAPIWaiting,
            sourcesCount: Object.keys(loadedData.sources).length,
            pointsCount: null,
            seriesCount: null,
            graphType: null,
            mixedGraphType: null,
            columnsCount: null,
            rowsCount: null,
            configResolving: null,
            dataFetching: null,
            jsExecution: null,
            chartKind: getChartKind(loadedData),
        };

        if (loadedData.timings) {
            Object.assign(stats, loadedData.timings);
        }

        if (['graph', 'timeseries'].includes(loadedData.type) && widget && 'series' in widget) {
            let pointsCount = 0;
            const graphType: {[key: string]: number} = {};

            if (loadedData.type === 'graph') {
                const series = widget.series as HighchartSeries[];
                series
                    .filter((serie) => !isNavigatorSerie(serie))
                    .forEach((serie) => {
                        const data = serie.options.data as number[];
                        pointsCount += (data && data.length) || 0;
                        graphType[serie.type] = (graphType[serie.type] || 0) + 1;
                    });
                stats.seriesCount = (widget.series as HighchartSeries[]).length || 0;
            } else {
                const options = widget.options;
                // TODO: add the correct types
                const series = widget.series as any[];
                const defaultChartType =
                    (loadedData as Widget).libraryConfig?.chart?.series?.type || 'line';
                series.forEach((serie, i) => {
                    pointsCount += serie.length;
                    const sOptions = options?.series?.[i];
                    if (sOptions) {
                        const gType = sOptions.type || defaultChartType;
                        graphType[gType] = (graphType[gType] || 0) + 1;
                    }
                });
                stats.seriesCount = (widget.series as HighchartSeries[]).length || 0 - 1;
            }

            const sortedGraphType = Object.entries(graphType).sort((a, b) => b[1] - a[1])[0][0];

            stats.pointsCount = pointsCount;

            stats.mixedGraphType = Object.keys(graphType).length > 1 ? 1 : 0;
            stats.graphType = JSON.stringify(sortedGraphType);
        }

        if (loadedData.type === 'table' && loadedData.data.rows) {
            const firstRow = loadedData.data.rows.length && loadedData.data.rows[0];
            if (firstRow) {
                // TODO: still take from data.columns, because there may be no data in the table
                stats.columnsCount = (('values' in firstRow && firstRow.values.length) ||
                    ('cells' in firstRow && firstRow.cells.length)) as number;
                stats.rowsCount = loadedData.data.rows.length;
            }
        }

        return stats;
    }

    private settings: Settings = {
        endpoint: '/',
        lang: 'ru',
        noRetry: false,
    };

    private endpointCounter = 0;

    private pendingRunRequests: PendingRunRequest[] = [];

    private runBatchTimer: ReturnType<typeof setTimeout> | null = null;

    private collectStatsBatchQueue: ChartsStats[] = [];

    private collectStatsTimerId: number | null = null;

    private get requestEndpoint() {
        if (Array.isArray(this.settings.endpoint)) {
            return this.settings.endpoint[this.endpointCounter++ % this.settings.endpoint.length];
        }
        return this.settings.endpoint;
    }

    get endpoint() {
        return Array.isArray(this.settings.endpoint)
            ? this.settings.endpoint[0]
            : this.settings.endpoint;
    }
    // @ts-ignore Moving to TS 4.9. Improve generics
    setSettings = (newSettings: Partial<Settings>) => {
        if ('maxConcurrentRequests' in newSettings) {
            initConcurrencyManager(newSettings.maxConcurrentRequests || Infinity);
        }

        Object.assign(this.settings, newSettings);
        if (Array.isArray(this.settings.endpoint)) {
            this.settings.endpoint = this.settings.endpoint.map((value) =>
                value.replace(/\/$/, ''),
            );
        } else {
            this.settings.endpoint = this.settings.endpoint.replace(/\/$/, '');
        }
    };

    // CHARTS-2284
    // compare only by fields registered in some static field or take ChartsProps keys
    isEqualProps(a: ChartsProps, b: ChartsProps) {
        return isEqual(a, b);
    }

    getRequestCancellation() {
        return axios.CancelToken.source();
    }

    cancelRequests(requestCancellation: CancelTokenSource) {
        if (requestCancellation) {
            requestCancellation.cancel(CANCEL_REQUEST_CODE);
        }
    }

    async getWidget({
        props,
        contextHeaders,
        requestId,
        requestCancellation,
        widgetElement,
        responseOptions,
    }: {
        props: ChartsProps;
        contextHeaders?: DashChartRequestContext;
        requestId: string;
        requestCancellation: CancelTokenSource;
        responseOptions?: {
            includeConfig?: boolean;
        };
        widgetElement?: Element;
    }) {
        const loaded = await this.load({
            data: props,
            contextHeaders,
            requestId,
            requestCancellation,
            includeConfig: responseOptions?.includeConfig,
        });

        if (loaded) {
            // @ts-ignore
            if (loaded.NO_DATA_AVAILABLE_HERE) {
                throw new DatalensChartkitCustomError(
                    i18n('chartkit.data-provider', 'error-unsupported-type'),
                    {
                        code: CHARTS_ERROR_CODE.UNSUPPORTED_TYPE,
                        extra: {hideRetry: true},
                    },
                );
            }

            const processed = isResponseSuccessNode(loaded)
                ? await processNode<ResponseSuccessNode, Widget>({
                      loaded,
                      noJsonFn: this.settings.noJsonFn,
                      widgetElement,
                  })
                : // @ts-ignore Types from the js file are incorrect
                  processWizard(loaded);

            return ChartsDataProvider.postProcess(processed);
        }

        return null;
    }

    async makeActivityRequest({
        props,
        contextHeaders,
        requestId,
    }: {
        props: ChartsProps;
        contextHeaders?: DashChartRequestContext;
        requestId: string;
    }) {
        const {
            id,
            source,
            params,
            widgetType,
            config: {type, data: configData, key, createdAt} = {},
            workbookId,
        } = props;

        const isEditMode = Boolean(type && configData);
        const includeLogs = this.settings.includeLogs || isEditMode;

        try {
            const result = await this.makeRequest({
                url: `${this.requestEndpoint}${DL.API_PREFIX}/run-activity`,
                data: {
                    id,
                    key,
                    path: source,
                    params,
                    widgetType,
                    config: isEditMode
                        ? {
                              data: configData,
                              createdAt: createdAt,
                              meta: {stype: type},
                          }
                        : undefined,
                    responseOptions: {
                        includeLogs,
                    },
                    workbookId,
                },
                headers: this.getLoadHeaders(requestId, contextHeaders),
            });
            const responseData: ChartActivityResponseData = result.data;
            const headers = result.headers;

            return this.getExtendedResponse({responseData, headers, includeLogs});
        } catch (error) {
            if (error.response?.data) {
                return this.getExtendedResponse({
                    responseData: error.response.data,
                    headers: error.response.headers,
                    includeLogs,
                });
            }

            return this.processError({
                error,
                requestId,
                includeLogs,
                isEditMode,
            });
        }
    }

    async getControls({
        props,
        contextHeaders,
        requestId,
        requestCancellation,
    }: {
        props: ChartsProps;
        contextHeaders?: DashChartRequestContext;
        requestId: string;
        requestCancellation: CancelTokenSource;
    }) {
        const loaded = await this.load({
            data: props,
            contextHeaders,
            requestId,
            requestCancellation,
            onlyControls: true,
        });

        if (loaded) {
            return processNode<ResponseSuccessControls, ControlsOnlyWidget>({loaded});
        }

        return null;
    }

    async getConfig() {
        try {
            const {data} = await axiosInstance.get<SourcesConfig>(
                `${this.endpoint}/api/private/config`,
                this.prepareRequestConfig({}),
            );
            return data;
        } catch (error) {
            console.warn('CHARTS_CONFIG_FETCH_FAILED', error);
            return {};
        }
    }

    // called when status: 'success'
    pushStats(input: ChartKitLoadSuccess<ChartsData>, externalStats: Partial<ChartsStats> = {}) {
        // console.log('CHARTS_DATA_PROVIDER_PUSH_STATS', input);
        const stats = Object.assign(
            ChartsDataProvider.gatherStats({
                ...input.data,
                requestId: input.requestId,
            }),
            externalStats,
        );

        if (this.collectStatsTimerId) {
            window.clearTimeout(this.collectStatsTimerId);
        }

        this.collectStatsTimerId = window.setTimeout(
            this.collectStats.bind(this),
            STATS_COLLECT_TIMEOUT,
        );

        this.collectStatsBatchQueue.push(stats);
    }

    prepareRequestConfig(config: AxiosRequestConfig) {
        if (this.settings.requestDecorator) {
            const {headers, data} = this.settings.requestDecorator(
                Object.assign({headers: {}, data: {}}, pick(config, ['headers', 'data'])),
            );
            config.headers = headers;
            config.data = data;
        }
        return config;
    }

    async makeRequest(requestOptions: EntityRequestOptions & {url?: string}) {
        const stype = (requestOptions.data?.config as EntityConfig)?.meta?.stype;
        const isControlRequest =
            stype === ControlType.Dash ||
            requestOptions.data?.widgetType === DashTabItemControlSourceType.External;

        const isLowPriority =
            (!this.settings.loadPriority && isControlRequest) ||
            (this.settings.loadPriority === DashLoadPriority.Charts && isControlRequest) ||
            (this.settings.loadPriority === DashLoadPriority.Selectors && !isControlRequest);

        if (isLowPriority) {
            await Promise.resolve();
        }

        // correcting sending parameters as an empty array
        if (requestOptions?.data?.params) {
            const dataParams = requestOptions.data.params;

            Object.entries(dataParams).forEach(([paramKey, paramValue]) => {
                dataParams[paramKey] =
                    Array.isArray(paramValue) && paramValue.length < 1 ? [''] : paramValue;
            });
        }

        const headers = {...requestOptions.headers};

        if (isEmbeddedEntry()) {
            const getSecureEmbeddingToken = registry.chart.functions.get('getSecureEmbeddingToken');

            headers[DL_EMBED_TOKEN_HEADER] = getSecureEmbeddingToken();
        }

        const endpoint = this.requestEndpoint;
        const runUrl = `${endpoint}${DL.API_PREFIX}/run`;
        const requestUrl = requestOptions.url || runUrl;
        const config = this.prepareRequestConfig({
            ...requestOptions,
            url: requestUrl,
            method: 'post',
            headers,
        });

        // The native charts backend supports POST /api/run/batch. Coalesce all run
        // requests that arrive in the same frame into one batch; the client-side
        // fallback below keeps behaviour identical if the endpoint is unavailable.
        if (requestUrl === runUrl && isRunBatchEnabled()) {
            return this.enqueueRunRequest({
                data: requestOptions.data,
                headers,
                endpoint,
                config,
                requestId: headers[REQUEST_ID_HEADER] || undefined,
                cancelToken: requestOptions.cancelToken,
                signature: this.getRunBatchSignature(endpoint, headers),
            });
        }

        return axiosInstance(config);
    }

    private getRunBatchSignature(endpoint: string, headers: Record<string, string | null>) {
        const stableHeaders = Object.entries(headers)
            .filter(([name]) => name.toLowerCase() !== REQUEST_ID_HEADER.toLowerCase())
            .map(([name, value]) => `${name.toLowerCase()}:${value ?? ''}`)
            .sort();
        return `${endpoint}|${stableHeaders.join('|')}`;
    }

    private runTraceEnabled: boolean | null = null;

    private isRunTraceEnabled(): boolean {
        if (typeof window === 'undefined') {
            return false;
        }
        if (this.runTraceEnabled === null) {
            try {
                this.runTraceEnabled =
                    window.localStorage.getItem('dl-run-trace') === '1';
            } catch (error) {
                this.runTraceEnabled = false;
            }
        }
        return this.runTraceEnabled;
    }

    private runTrace(event: string, data: Record<string, unknown> = {}) {
        if (!this.isRunTraceEnabled()) {
            return;
        }
        const target = window as Window & {__DL_RUN_TRACE?: Array<Record<string, unknown>>};
        const trace = (target.__DL_RUN_TRACE ||= []);
        trace.push({t: Math.round(performance.now() * 10) / 10, event, ...data});
        if (trace.length > 500) {
            trace.splice(0, trace.length - 500);
        }
    }

    private tracePaint(kind: string, index: number) {
        if (!this.isRunTraceEnabled()) {
            return;
        }
        requestAnimationFrame(() => this.runTrace(kind, {index}));
    }

    private enqueueRunRequest(
        request: Omit<PendingRunRequest, 'resolve' | 'reject'>,
    ): Promise<AxiosResponse> {
        return new Promise((resolve, reject) => {
            this.pendingRunRequests.push({...request, resolve, reject});
            this.runTrace('enqueue', {size: this.pendingRunRequests.length});
            if (this.pendingRunRequests.length >= RUN_BATCH_MAX) {
                this.flushRunBatch();
                return;
            }
            if (this.runBatchTimer === null) {
                this.runBatchTimer = setTimeout(() => {
                    this.runBatchTimer = null;
                    this.flushRunBatch();
                }, RUN_BATCH_WINDOW_MS);
            }
        });
    }

    private flushRunBatch() {
        if (this.runBatchTimer !== null) {
            clearTimeout(this.runBatchTimer);
            this.runBatchTimer = null;
        }
        if (!this.pendingRunRequests.length) {
            return;
        }

        const pending = this.pendingRunRequests;
        this.pendingRunRequests = [];
        this.runTrace('flush', {count: pending.length});

        const groups = new Map<string, PendingRunRequest[]>();
        pending.forEach((request) => {
            let cancelled = false;
            try {
                request.cancelToken?.throwIfRequested();
            } catch (error) {
                cancelled = true;
                request.reject(error);
            }
            if (cancelled) {
                return;
            }
            const group = groups.get(request.signature) || [];
            group.push(request);
            groups.set(request.signature, group);
        });

        groups.forEach((group) => {
            if (group.length === 1) {
                const [request] = group;
                axiosInstance(request.config).then(request.resolve, request.reject);
                return;
            }
            this.sendRunBatchGroup(group).catch((error) => {
                if (isUnsupportedBatchError(error)) {
                    markRunBatchUnsupported(
                        'Сервер не поддерживает /api/run/batch. Батчинг выключен; включить его можно только с Rust-монолитом.',
                    );
                }
                // Batch endpoint is optional (Python/older deployments). Never lose
                // chart requests: replay them individually with the original configs.
                group.forEach((request) => {
                    axiosInstance(request.config).then(request.resolve, request.reject);
                });
                if (error) {
                    // The fallback owns the final result; log only for diagnostics.
                    console.warn('CHARTKIT_RUN_BATCH_FALLBACK', error);
                }
            });
        });
    }

    private async sendRunBatchGroup(requests: PendingRunRequest[]): Promise<void> {
        this.runTrace('group', {
            count: requests.length,
            stream: isRunBatchStreamEnabled(),
        });
        if (isRunBatchStreamEnabled()) {
            try {
                await this.sendRunBatchStream(requests);
                return;
            } catch (error) {
                if (isUnsupportedBatchStreamError(error)) {
                    markRunBatchStreamUnsupported(
                        'Сервер не поддерживает /api/run/batch/stream. Стриминг выключен; батчинг продолжит работу без него.',
                    );
                }
                // Stream is optional; the regular batch below preserves behaviour.
            }
        }
        await this.sendRunBatch(requests);
    }

    private async sendRunBatchStream(requests: PendingRunRequest[]): Promise<void> {
        const [first] = requests;
        const streamConfig = this.prepareRequestConfig({
            url: `${first.endpoint}${DL.API_PREFIX}/run/batch/stream`,
            method: 'post',
            data: {requests: requests.map((request) => request.data)},
            headers: first.headers,
        });

        const headers: Record<string, string> = {'Content-Type': 'application/json'};
        Object.entries(streamConfig.headers || {}).forEach(([name, value]) => {
            if (value !== undefined && value !== null) {
                headers[name] = String(value);
            }
        });
        headers.Accept = 'application/x-ndjson';

        const streamStarted = performance.now();
        this.runTrace('stream_fetch_start', {count: requests.length});
        const response = await fetch(streamConfig.url as string, {
            method: 'POST',
            credentials: 'same-origin',
            headers,
            body: JSON.stringify(streamConfig.data),
        });
        this.runTrace('stream_headers', {
            status: response.status,
            ms: Math.round(performance.now() - streamStarted),
        });
        if (!response.ok) {
            const error = new Error(`Unsupported /api/run/batch/stream (${response.status})`);
            (error as Error & {response?: {status?: number}}).response = {
                status: response.status,
            };
            throw error;
        }
        if (!(response.headers.get('content-type') || '').includes('application/x-ndjson')) {
            throw new Error('Unsupported /api/run/batch/stream response');
        }
        const reader = response.body?.getReader();
        if (!reader) {
            throw new Error('Unsupported /api/run/batch/stream body');
        }

        const responseHeaders = Object.fromEntries(response.headers.entries());
        const settled = new Set<number>();
        const pendingEvents: Array<{
            index: number;
            status: number;
            body?: unknown;
            error?: unknown;
        }> = [];
        let flushScheduled = false;
        const decoder = new TextDecoder();
        let buffer = '';

        const applyEvent = (event: {
            index: number;
            status: number;
            body?: unknown;
            error?: unknown;
        }) => {
            const request = requests[event.index];
            const status = event.status;
            const itemHeaders = {
                ...responseHeaders,
                [REQUEST_ID_HEADER]: request.requestId || responseHeaders[REQUEST_ID_HEADER],
            };
            this.runTrace('stream_item', {index: event.index, status});
            if (status >= 200 && status < 300) {
                request.resolve({
                    data: event.body,
                    status,
                    statusText: '',
                    headers: itemHeaders,
                    config: request.config as AxiosResponse['config'],
                    request: undefined,
                });
                this.tracePaint('stream_paint', event.index);
                return;
            }
            const responseData = event.error ?? event.body ?? {error: 'Chart request failed'};
            request.reject(
                new axios.AxiosError(
                    `Request failed with status code ${status}`,
                    String(status),
                    request.config as AxiosResponse['config'],
                    undefined,
                    {
                        data: responseData,
                        status,
                        statusText: '',
                        headers: itemHeaders,
                        config: request.config as AxiosResponse['config'],
                        request: undefined,
                    },
                ),
            );
        };

        const flushEvents = () => {
            flushScheduled = false;
            const events = pendingEvents.splice(0, pendingEvents.length);
            // The server emits charts in completion order. Applying a frame's events in
            // request order keeps the visible insertion stable when several arrive together.
            events.sort((left, right) => left.index - right.index).forEach(applyEvent);
        };

        const scheduleFlush = () => {
            if (flushScheduled) {
                return;
            }
            flushScheduled = true;
            // Resolve charts that arrived close together in one render pass. This keeps
            // ChartKit from doing a full dashboard render once per NDJSON line.
            setTimeout(flushEvents, STREAM_RENDER_BATCH_MS);
        };

        const settleLine = (line: string) => {
            if (!line.trim()) {
                return;
            }
            let event: {index?: number; status?: number; body?: unknown; error?: unknown};
            try {
                event = JSON.parse(line);
            } catch (error) {
                return;
            }
            const index = Number(event.index);
            if (!Number.isInteger(index) || index < 0 || index >= requests.length || settled.has(index)) {
                return;
            }
            settled.add(index);
            pendingEvents.push({
                index,
                status: Number(event.status) || 500,
                body: event.body,
                error: event.error,
            });
            scheduleFlush();
        };

        try {
            while (true) {
                const {value, done} = await reader.read();
                if (done) {
                    break;
                }
                if (!settled.size) {
                    this.runTrace('stream_first_chunk', {
                        ms: Math.round(performance.now() - streamStarted),
                        bytes: value.length,
                    });
                }
                buffer += decoder.decode(value, {stream: true});
                let newline = buffer.indexOf('\n');
                while (newline >= 0) {
                    settleLine(buffer.slice(0, newline));
                    buffer = buffer.slice(newline + 1);
                    newline = buffer.indexOf('\n');
                }
            }
            buffer += decoder.decode();
            settleLine(buffer);
        } catch (error) {
            flushEvents();
            if (settled.size === 0) {
                throw error;
            }
            // Partial stream: do not lose the charts that were not emitted yet.
            requests.forEach((request, index) => {
                if (!settled.has(index)) {
                    settled.add(index);
                    axiosInstance(request.config).then(request.resolve, request.reject);
                }
            });
            return;
        }

        flushEvents();
        if (settled.size === 0) {
            throw new Error('Unsupported /api/run/batch/stream response');
        }
        this.runTrace('stream_done', {
            settled: settled.size,
            ms: Math.round(performance.now() - streamStarted),
        });
        requests.forEach((request, index) => {
            if (!settled.has(index)) {
                axiosInstance(request.config).then(request.resolve, request.reject);
            }
        });
    }

    private async sendRunBatch(requests: PendingRunRequest[]): Promise<void> {
        const [first] = requests;
        const batchConfig = this.prepareRequestConfig({
            url: `${first.endpoint}${DL.API_PREFIX}/run/batch`,
            method: 'post',
            data: {requests: requests.map((request) => request.data)},
            headers: first.headers,
        });

        const batchStarted = performance.now();
        const response = await axiosInstance(batchConfig);
        this.runTrace('batch_response', {ms: Math.round(performance.now() - batchStarted)});
        const payload = response.data as {responses?: Array<{status?: number; body?: unknown; error?: unknown}>};
        if (!Array.isArray(payload.responses) || payload.responses.length !== requests.length) {
            throw new Error('Invalid /api/run/batch response');
        }

        requests.forEach((request, index) => {
            const item = payload.responses?.[index];
            const status = Number(item?.status) || 500;
            const responseHeaders = {
                ...response.headers,
                [REQUEST_ID_HEADER]: request.requestId || response.headers[REQUEST_ID_HEADER],
            };
            if (status >= 200 && status < 300) {
                request.resolve({
                    data: item?.body,
                    status,
                    statusText: '',
                    headers: responseHeaders,
                    config: request.config as AxiosResponse['config'],
                    request: response.request,
                });
                this.tracePaint('batch_paint', index);
                return;
            }

            const responseData = item?.error ?? item?.body ?? {error: 'Chart request failed'};
            request.reject(
                new axios.AxiosError(
                    `Request failed with status code ${status}`,
                    String(status),
                    request.config as AxiosResponse['config'],
                    response.request,
                    {
                        data: responseData,
                        status,
                        statusText: '',
                        headers: responseHeaders,
                        config: request.config as AxiosResponse['config'],
                        request: response.request,
                    },
                ),
            );
        });
    }

    getGoAwayLink(
        {
            loadedData,
            propsData,
        }: {
            loadedData: (Widget & ChartsData) | {};
            propsData: ChartKitProps<ChartsProps, ChartsData>;
        },
        {extraParams = {}, idPrefix = ''},
    ) {
        let url = idPrefix;

        let id = propsData.id;
        if (!id && loadedData && 'entryId' in loadedData) {
            id = loadedData.entryId;
        }

        url += id ? id : propsData.source;

        const query = URI.makeQueryString({...propsData.params, ...extraParams});

        return url + query;
    }

    private getExtendedResponse<
        T extends ResponseSuccess | ResponseSuccessControls | ChartActivityResponseData,
    >(args: {responseData: T; headers: AxiosResponse<any, any>['headers']; includeLogs: boolean}) {
        const {responseData, headers, includeLogs} = args;

        // TODO: return output when receiving onLoad
        if (includeLogs && 'logs_v2' in responseData) {
            ChartsDataProvider.printLogs((responseData as ResponseSuccessNodeBase).logs_v2);
        }

        if (headers[REQUEST_ID_HEADER]) {
            responseData.requestId = headers[REQUEST_ID_HEADER];
        }

        if (headers[TRACE_ID_HEADER]) {
            responseData.traceId = headers[TRACE_ID_HEADER];
        }

        return responseData;
    }

    private getLoadHeaders(requestId: string, contextHeaders?: DashChartRequestContext) {
        const headers: Record<string, string | null> = {
            ...(contextHeaders ?? {}),
            [REQUEST_ID_HEADER]: requestId,
        };
        if (isEnabledFeature(Feature.UseComponentHeader)) {
            headers[DL_COMPONENT_HEADER] = DlComponentHeader.UI;
        }

        return headers;
    }

    private processError(args: {
        error: any;
        requestId: string;
        includeLogs?: boolean;
        isEditMode?: boolean;
    }) {
        const {error, requestId, includeLogs, isEditMode = false} = args;

        if (axios.isCancel(error)) {
            return null;
        }

        const debug = {requestId};
        if (!error.response) {
            throw DatalensChartkitCustomError.wrap(error, {code: ERROR_CODE.NETWORK, debug});
        }

        const {
            response: {status, data},
        }: AxiosError<ResponseError> = error;

        if (includeLogs) {
            ChartsDataProvider.printLogs(data.logs_v2);
        }

        if (status === 489) {
            throw DatalensChartkitCustomError.wrap(error, {
                code: ERROR_CODE.UNAUTHORIZED,
                debug,
            });
        }

        const extra = {logs_v2: data.logs_v2, sources: data.sources, params: data.params};

        if (data.error) {
            throw DatalensChartkitCustomError.wrap(
                error,
                ChartsDataProvider.formatError(merge({debug, extra}, data.error), isEditMode),
            );
        }

        // error loading data in Wizard
        // @ts-ignore
        if (data.errorType === 'wizard_data_fetching_error') {
            throw DatalensChartkitCustomError.wrap(
                error,
                ChartsDataProvider.formatError(
                    {
                        code: CHARTS_ERROR_CODE.DATA_FETCHING_ERROR,
                        // @ts-ignore
                        details: {sources: data.sources},
                        debug,
                        extra,
                    },
                    isEditMode,
                ),
            );
        }

        throw DatalensChartkitCustomError.wrap(error, {debug, extra});
    }

    private async load({
        data,
        contextHeaders,
        requestId,
        requestCancellation,
        onlyControls = false,
        includeConfig = true,
    }: {
        data: ChartsProps;
        contextHeaders?: DashChartRequestContext;
        requestId: string;
        requestCancellation: CancelTokenSource;
        onlyControls?: boolean;
        includeConfig?: boolean;
    }) {
        const {
            id,
            source,
            params,
            widgetType,
            widgetConfig,
            config: {type, data: configData, key, createdAt} = {},
            workbookId,
        } = data;

        const isEditMode = Boolean(type && configData);
        const includeLogs = this.settings.includeLogs || isEditMode;

        const requestOptions = {
            data: {
                id,
                key,
                path: source,
                params,
                widgetType,
                widgetConfig,
                config: isEditMode
                    ? {
                          data: configData,
                          createdAt: createdAt,
                          meta: {stype: type},
                          tenantSettings: {
                              defaultColorPaletteId:
                                  window.DL.tenantSettings?.defaultColorPaletteId,
                          },
                      }
                    : undefined,
                responseOptions: {
                    // relevant for graph_wizard and metric_wizard
                    includeConfig,
                    includeLogs,
                },
                uiOnly: onlyControls || undefined,
                workbookId,
            },
            headers: this.getLoadHeaders(requestId, contextHeaders),
            'axios-retry': {
                retries: isEditMode || this.settings.noRetry ? 0 : 1,
            },
            cancelToken: requestCancellation['token'],
        };

        try {
            const result = await this.makeRequest(requestOptions);
            const responseData = this.getExtendedResponse({
                responseData: result.data,
                headers: result.headers,
                includeLogs,
            });

            if (this.settings.includeUnresolvedParams) {
                responseData.unresolvedParams = cloneDeep(params);
            }

            return responseData;
        } catch (error) {
            return this.processError({
                error,
                requestId,
                includeLogs,
                isEditMode,
            });
        }
    }

    private async collectStats() {
        try {
            const stats = this.collectStatsBatchQueue.splice(0, this.collectStatsBatchQueue.length);

            const requestCollectChartkitStats = registry.common.functions.get(
                'requestCollectChartkitStats',
            );
            await requestCollectChartkitStats(stats);
        } catch (error) {
            console.error('CHARTKIT_COLLECT_STATS_FAILED', error);
        }

        if (this.collectStatsBatchQueue.length) {
            this.collectStatsTimerId = window.setTimeout(
                this.collectStats.bind(this),
                STATS_COLLECT_TIMEOUT,
            );
        }
    }
}

export {ChartsDataProvider};

export * from './types';
