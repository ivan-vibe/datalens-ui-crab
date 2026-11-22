import React from 'react';

import {Alert, HelpMark, SegmentedRadioGroup, Switch, Text} from '@gravity-ui/uikit';
import {I18n} from 'i18n';
import {Settings as SettingsComponent} from '@gravity-ui/navigation';

import {
    RUN_BATCH_SETTING_EVENT,
    getRunBatchError,
    isRunBatchEnabled,
    isRunBatchStreamEnabled,
    probeRunBatchStreamSupport,
    probeRunBatchSupport,
    setRunBatchEnabled,
    setRunBatchError,
    setRunBatchStreamEnabled,
} from 'ui/libs/chartRunBatch';

const i18n = I18n.keyset('component.aside-header-settings.view');

export const OptimizationSettings = () => {
    const [enabled, setEnabled] = React.useState(isRunBatchEnabled);
    const [streaming, setStreaming] = React.useState(isRunBatchStreamEnabled);
    const [checking, setChecking] = React.useState(false);
    const [checkingStream, setCheckingStream] = React.useState(false);
    const [error, setError] = React.useState(getRunBatchError);

    React.useEffect(() => {
        const sync = () => {
            setEnabled(isRunBatchEnabled());
            setStreaming(isRunBatchStreamEnabled());
            setError(getRunBatchError());
        };
        window.addEventListener(RUN_BATCH_SETTING_EVENT, sync);
        return () => window.removeEventListener(RUN_BATCH_SETTING_EVENT, sync);
    }, []);

    const handleUpdate = async (value: boolean) => {
        setError(null);
        setRunBatchError(null);
        if (!value) {
            setRunBatchEnabled(false);
            setRunBatchStreamEnabled(false);
            setEnabled(false);
            setStreaming(false);
            return;
        }

        setChecking(true);
        const supported = await probeRunBatchSupport();
        setChecking(false);
        if (!supported) {
            const message = i18n('error_chart-batching-unsupported');
            setRunBatchEnabled(false);
            setRunBatchStreamEnabled(false);
            setRunBatchError(message);
            setEnabled(false);
            setStreaming(false);
            setError(message);
            return;
        }

        setRunBatchStreamEnabled(false);
        setStreaming(false);
        setRunBatchEnabled(true);
        setEnabled(true);
    };

    const handleStreamingUpdate = async (value: boolean) => {
        setError(null);
        setRunBatchError(null);
        if (!value || !enabled) {
            setRunBatchStreamEnabled(false);
            setStreaming(false);
            return;
        }

        setCheckingStream(true);
        const supported = await probeRunBatchStreamSupport();
        setCheckingStream(false);
        if (!supported) {
            const message = i18n('error_chart-streaming-unsupported');
            setRunBatchStreamEnabled(false);
            setRunBatchError(message);
            setStreaming(false);
            setError(message);
            return;
        }
        setRunBatchStreamEnabled(true);
        setStreaming(true);
    };

    return (
        <React.Fragment>
            <Text
                color="secondary"
                style={{display: 'block', marginBottom: 16, lineHeight: '18px'}}
            >
                {i18n('description_chart-batching')}
            </Text>
            <SettingsComponent.Item
                title={i18n('field_chart-batching')}
                highlightedTitle={i18n('field_chart-batching')}
                align="top"
                description={
                    <HelpMark>
                        {i18n('tooltip_chart-batching')}
                    </HelpMark>
                }
            >
                <SegmentedRadioGroup
                    value={enabled ? 'batch' : 'standard'}
                    disabled={checking}
                    onUpdate={(value) => handleUpdate(value === 'batch')}
                >
                    <SegmentedRadioGroup.Option value="standard">
                        {i18n('value_chart-batching-standard')}
                    </SegmentedRadioGroup.Option>
                    <SegmentedRadioGroup.Option value="batch">
                        {i18n('value_chart-batching-batch')}
                    </SegmentedRadioGroup.Option>
                </SegmentedRadioGroup>
            </SettingsComponent.Item>
            <SettingsComponent.Item
                title={i18n('field_chart-streaming')}
                highlightedTitle={i18n('field_chart-streaming')}
                align="top"
                description={
                    <HelpMark>
                        {i18n('tooltip_chart-streaming')}
                    </HelpMark>
                }
            >
                <Switch
                    checked={streaming}
                    disabled={!enabled || checking || checkingStream}
                    size="l"
                    onUpdate={handleStreamingUpdate}
                />
            </SettingsComponent.Item>
            {error ? <Alert theme="danger" message={error} /> : null}
        </React.Fragment>
    );
};
