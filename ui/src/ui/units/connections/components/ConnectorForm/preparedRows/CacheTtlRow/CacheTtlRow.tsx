import React from 'react';

import {I18n} from 'i18n';
import {connect} from 'react-redux';
import type {Dispatch} from 'redux';
import {bindActionCreators} from 'redux';
import type {CacheTtlRowItem} from 'shared/schema/types';
import type {DatalensGlobalState} from 'ui';

import {InnerFieldKey} from '../../../../constants';
import {changeForm, changeInnerForm} from '../../../../store';
import {Input, Label, RadioButton} from '../../components';
import {getPreparedCacheValue} from '../../utils';

const i18n = I18n.keyset('connections.form');
const CACHE_TTL_MIN = 0;
const CACHE_TTL_MAX = 24 * 60 * 60;
const CACHE_TTL_MODE = {
    OFF: 'off',
    DEFAULT: 'default',
    CUSTOMIZABLE: 'customizable',
};

type DispatchState = ReturnType<typeof mapStateToProps>;
type DispatchProps = ReturnType<typeof mapDispatchToProps>;
type CacheTtlRowProps = DispatchState & DispatchProps & Omit<CacheTtlRowItem, 'type'>;

const getInitialCacheTtlMode = (value?: string | null) => {
    if (value === null || value === undefined) {
        return CACHE_TTL_MODE.DEFAULT;
    }
    if (String(value).trim() === '0') {
        return CACHE_TTL_MODE.OFF;
    }
    return CACHE_TTL_MODE.CUSTOMIZABLE;
};

const CacheTtlRowComponent = (props: CacheTtlRowProps) => {
    const {actions, form, innerForm, labelText, disabled, name} = props;
    const value = form[name] as string | null;
    const cacheTtlMode = innerForm[InnerFieldKey.CacheTtlMode] as string;

    const radioButtonBeforeUpdateHandler = (nextCacheTtlMode: string) => {
        const nextCacheTtlSec =
            nextCacheTtlMode === CACHE_TTL_MODE.DEFAULT
                ? null
                : nextCacheTtlMode === CACHE_TTL_MODE.OFF
                  ? '0'
                  : '0';
        actions.changeForm({[name]: nextCacheTtlSec});
    };

    React.useEffect(() => {
        const initialCacheTtlMode = getInitialCacheTtlMode(value);
        actions.changeInnerForm({[InnerFieldKey.CacheTtlMode]: initialCacheTtlMode});
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const prepareValue = React.useCallback((inputValue: string) => {
        return getPreparedCacheValue({
            value: inputValue,
            maxValue: CACHE_TTL_MAX,
            minValue: CACHE_TTL_MIN,
        });
    }, []);

    return (
        <React.Fragment>
            <Label text={labelText || i18n('field_cache-ttl-sec')} />
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: 8,
                    minWidth: 260,
                    flex: 1,
                    maxWidth: 560,
                }}
            >
            <RadioButton
                name={InnerFieldKey.CacheTtlMode}
                options={[
                    {text: i18n('value_off'), value: CACHE_TTL_MODE.OFF},
                    {text: i18n('value_default'), value: CACHE_TTL_MODE.DEFAULT},
                    {
                        text: i18n('value_customizable-cache-ttl'),
                        value: CACHE_TTL_MODE.CUSTOMIZABLE,
                    },
                ]}
                inner={true}
                controlProps={{disabled}}
                beforeUpdate={radioButtonBeforeUpdateHandler}
            />
            <Label
                text={
                    cacheTtlMode === CACHE_TTL_MODE.OFF
                        ? i18n('cache_ttl_hint_off')
                        : cacheTtlMode === CACHE_TTL_MODE.DEFAULT
                          ? i18n('cache_ttl_hint_default')
                          : i18n('cache_ttl_hint_custom')
                }
            />
            {cacheTtlMode === CACHE_TTL_MODE.CUSTOMIZABLE && (
                <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
                    <Input
                        name={name}
                        width="s"
                        controlProps={{
                            disabled,
                            type: 'number',
                            controlProps: {min: CACHE_TTL_MIN, max: CACHE_TTL_MAX},
                        }}
                        prepareValue={prepareValue}
                    />
                    <Label text={i18n('field_cache-ttl-sec_unit')} />
                </div>
            )}
            </div>
        </React.Fragment>
    );
};

const mapStateToProps = (state: DatalensGlobalState) => {
    return {
        form: state.connections.form,
        innerForm: state.connections.innerForm,
    };
};

const mapDispatchToProps = (dispatch: Dispatch) => {
    return {
        actions: bindActionCreators(
            {
                changeForm,
                changeInnerForm,
            },
            dispatch,
        ),
    };
};

export const CacheTtlRow = connect(mapStateToProps, mapDispatchToProps)(CacheTtlRowComponent);
