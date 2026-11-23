import type {DLTheme, ThemesState} from './themeModel';
import {THEME_STATE_KEY, createThemeId} from './themeModel';

const API_URL = '/api/themes';

function readLocalState(): ThemesState {
    try {
        const raw = window.localStorage.getItem(THEME_STATE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw) as ThemesState;
            return {
                themes: Array.isArray(parsed.themes) ? parsed.themes : [],
                activeId: parsed.activeId || null,
                assignments: parsed.assignments || {},
                hiddenThemes: Array.isArray(parsed.hiddenThemes) ? parsed.hiddenThemes : [],
            };
        }
    } catch (error) {
        // ignore
    }
    return {themes: [], activeId: null, assignments: {}, hiddenThemes: []};
}

function writeLocalState(state: ThemesState): void {
    try {
        window.localStorage.setItem(THEME_STATE_KEY, JSON.stringify(state));
    } catch (error) {
        // ignore
    }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
    const csrfMeta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]');
    const response = await fetch(url, {
        credentials: 'same-origin',
        headers: {
            'Content-Type': 'application/json',
            ...(csrfMeta?.content ? {'X-CSRF-Token': csrfMeta.content} : {}),
        },
        ...init,
    });
    if (!response.ok) {
        throw new Error(`Theme API ${response.status}`);
    }
    return (await response.json()) as T;
}

function isApiAvailable(): boolean {
    return typeof window !== 'undefined';
}

let themeStateRequest: Promise<ThemesState> | null = null;

async function loadThemeState(): Promise<ThemesState> {
    if (isApiAvailable()) {
        try {
            const state = await request<ThemesState>(API_URL);
            if (state && Array.isArray(state.themes)) {
                writeLocalState(state);
                return state;
            }
        } catch (error) {
            // fall through to the local state
        }
    }
    return readLocalState();
}

export function fetchThemeState(): Promise<ThemesState> {
    // Several widgets mount at once; one request is enough.
    if (!themeStateRequest) {
        themeStateRequest = loadThemeState().finally(() => {
            themeStateRequest = null;
        });
    }
    return themeStateRequest;
}


export async function createTheme(theme: DLTheme): Promise<DLTheme> {
    return request<DLTheme>(API_URL, {
        method: 'POST',
        body: JSON.stringify({theme: {...theme, id: theme.id || createThemeId()}}),
    });
}

export async function updateTheme(theme: DLTheme): Promise<DLTheme> {
    return request<DLTheme>(`${API_URL}/${encodeURIComponent(theme.id)}`, {
        method: 'PUT',
        body: JSON.stringify({theme}),
    });
}

export async function deleteTheme(themeId: string): Promise<void> {
    await request(`${API_URL}/${encodeURIComponent(themeId)}`, {method: 'DELETE'});
}

export async function setActiveTheme(themeId: string | null): Promise<void> {
    await request(`${API_URL}/active`, {
        method: 'POST',
        body: JSON.stringify({id: themeId}),
    });
}

export async function assignTheme(userId: string, themeId: string | null): Promise<void> {
    await request(`${API_URL}/assign`, {
        method: 'POST',
        body: JSON.stringify({userId, themeId}),
    });
}

export function getCachedThemeState(): ThemesState {
    return readLocalState();
}
