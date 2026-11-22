export const RUN_BATCH_SETTING_KEY = 'dl-run-batch-enabled-v1';
export const RUN_BATCH_STREAM_SETTING_KEY = 'dl-run-batch-stream-enabled-v1';
export const RUN_BATCH_ERROR_KEY = 'dl-run-batch-error-v1';
export const RUN_BATCH_SETTING_EVENT = 'dl-run-batch-setting-changed';
export const OPEN_SETTINGS_EVENT = 'dl-open-settings';
const SETTINGS_PAGE_KEY = 'dl-open-settings-page-v1';

const read = (key: string): string | null => {
    try {
        return window.localStorage.getItem(key);
    } catch (error) {
        return null;
    }
};

const write = (key: string, value: string | null): void => {
    try {
        if (value === null) {
            window.localStorage.removeItem(key);
        } else {
            window.localStorage.setItem(key, value);
        }
    } catch (error) {
        // localStorage may be unavailable or disabled
    }
};

export function isRunBatchEnabled(): boolean {
    return read(RUN_BATCH_SETTING_KEY) === '1';
}

export function setRunBatchEnabled(enabled: boolean): void {
    write(RUN_BATCH_SETTING_KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent(RUN_BATCH_SETTING_EVENT, {detail: enabled}));
}

export function isRunBatchStreamEnabled(): boolean {
    return isRunBatchEnabled() && read(RUN_BATCH_STREAM_SETTING_KEY) === '1';
}

export function setRunBatchStreamEnabled(enabled: boolean): void {
    write(RUN_BATCH_STREAM_SETTING_KEY, enabled ? '1' : '0');
    window.dispatchEvent(
        new CustomEvent(RUN_BATCH_SETTING_EVENT, {detail: isRunBatchEnabled()}),
    );
}

export function getRunBatchError(): string | null {
    return read(RUN_BATCH_ERROR_KEY);
}

export function setRunBatchError(message: string | null): void {
    write(RUN_BATCH_ERROR_KEY, message);
}

export async function probeRunBatchSupport(): Promise<boolean> {
    try {
        const response = await fetch('/api/run/batch', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({requests: []}),
        });
        if (!response.ok) {
            return false;
        }
        const payload = (await response.json()) as {responses?: unknown};
        return Array.isArray(payload.responses);
    } catch (error) {
        return false;
    }
}

export async function probeRunBatchStreamSupport(): Promise<boolean> {
    try {
        const response = await fetch('/api/run/batch/stream', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {'Content-Type': 'application/json', Accept: 'application/x-ndjson'},
            body: JSON.stringify({requests: []}),
        });
        if (!response.ok) {
            return false;
        }
        return (response.headers.get('content-type') || '').includes('application/x-ndjson');
    } catch (error) {
        return false;
    }
}

export function isUnsupportedBatchStreamError(error: unknown): boolean {
    const status = (error as {response?: {status?: number}})?.response?.status;
    if (status && [404, 405, 415, 501].includes(status)) {
        return true;
    }
    const message = (error as {message?: string})?.message || '';
    return message.includes('Unsupported /api/run/batch/stream');
}

export function markRunBatchStreamUnsupported(message: string): void {
    setRunBatchStreamEnabled(false);
    setRunBatchError(message);
}

export function isUnsupportedBatchError(error: unknown): boolean {
    const status = (error as {response?: {status?: number}})?.response?.status;
    if (status && [404, 405, 415, 501].includes(status)) {
        return true;
    }
    const message = (error as {message?: string})?.message || '';
    return message.includes('Invalid /api/run/batch response');
}

export function openPerformanceSettings(): void {
    try {
        window.sessionStorage.setItem(SETTINGS_PAGE_KEY, 'performance-page');
    } catch (error) {
        // sessionStorage may be unavailable
    }
    window.dispatchEvent(
        new CustomEvent(OPEN_SETTINGS_EVENT, {detail: {page: 'performance-page'}}),
    );
}

export function getRequestedSettingsPage(): string | undefined {
    try {
        return window.sessionStorage.getItem(SETTINGS_PAGE_KEY) || undefined;
    } catch (error) {
        return undefined;
    }
}

export function clearRequestedSettingsPage(): void {
    try {
        window.sessionStorage.removeItem(SETTINGS_PAGE_KEY);
    } catch (error) {
        // sessionStorage may be unavailable
    }
}

export function markRunBatchUnsupported(message: string): void {
    setRunBatchEnabled(false);
    setRunBatchError(message);
    openPerformanceSettings();
}
