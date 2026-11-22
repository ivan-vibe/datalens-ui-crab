import React from 'react';

import {toaster} from '@gravity-ui/uikit/toaster-singleton';
import {DL} from 'ui/constants';

import {
    assignTheme,
    createTheme,
    deleteTheme,
    fetchThemeState,
    getCachedThemeState,
    setActiveTheme,
    updateTheme,
} from './themeApi';
import type {ThemeTexts} from './themeI18n';
import type {DLTheme, ThemesState} from './themeModel';
import {
    THEME_CHANGE_EVENT,
    applyTheme,
    mergeThemes,
    notifyThemeChanged,
    resolveEffectiveTheme,
} from './themeModel';

export type ThemeManager = {
    state: ThemesState;
    themes: DLTheme[];
    activeTheme: DLTheme | undefined;
    userTheme: DLTheme | undefined;
    userAssignment: string | null | undefined;
    loading: boolean;
    refresh: () => Promise<ThemesState>;
    apply: (themeId: string | null) => Promise<void>;
    save: (theme: DLTheme, mode: 'update' | 'create') => Promise<DLTheme | undefined>;
    remove: (themeId: string) => Promise<void>;
    assign: (themeId: string | null) => Promise<void>;
};

export function useThemeManager(texts: ThemeTexts): ThemeManager {
    const [state, setState] = React.useState<ThemesState>(() => getCachedThemeState());
    const [loading, setLoading] = React.useState(true);

    const refresh = React.useCallback(async () => {
        const next = await fetchThemeState();
        setState(next);
        return next;
    }, []);

    React.useEffect(() => {
        let cancelled = false;
        refresh().finally(() => {
            if (!cancelled) {
                setLoading(false);
            }
        });
        const handleChange = () => {
            refresh();
        };
        window.addEventListener(THEME_CHANGE_EVENT, handleChange);
        return () => {
            cancelled = true;
            window.removeEventListener(THEME_CHANGE_EVENT, handleChange);
        };
    }, [refresh]);

    const themes = React.useMemo(
        () => mergeThemes(state.themes, state.hiddenThemes),
        [state.themes, state.hiddenThemes],
    );
    const activeTheme = React.useMemo(
        () => resolveEffectiveTheme(state, DL.USER_ID),
        [state],
    );
    const userAssignment = state.assignments?.[DL.USER_ID];
    const userTheme = React.useMemo(() => {
        if (!userAssignment) {
            return undefined;
        }
        return themes.find((theme) => theme.id === userAssignment);
    }, [themes, userAssignment]);

    const showToast = React.useCallback(
        (title: string, theme: 'success' | 'danger') => {
            toaster.add({
                name: `dl-theme-${Date.now()}`,
                title,
                theme,
                autoHiding: 2500,
            });
        },
        [],
    );

    const apply = React.useCallback(
        async (themeId: string | null) => {
            try {
                await setActiveTheme(themeId);
                const next = await fetchThemeState();
                setState(next);
                const effective =
                    resolveEffectiveTheme(next, DL.USER_ID) ||
                    themes.find((theme) => theme.id === themeId);
                applyTheme(effective);
                notifyThemeChanged(effective);
                showToast(texts.applied_toast, 'success');
            } catch (error) {
                showToast(texts.error, 'danger');
            }
        },
        [showToast, texts, themes],
    );

    const save = React.useCallback(
        async (theme: DLTheme, mode: 'update' | 'create') => {
            try {
                const saved =
                    mode === 'create' ? await createTheme(theme) : await updateTheme(theme);
                const next = await fetchThemeState();
                setState(next);
                showToast(texts.saved, 'success');
                return saved;
            } catch (error) {
                showToast(texts.error, 'danger');
                return undefined;
            }
        },
        [showToast, texts],
    );

    const remove = React.useCallback(
        async (themeId: string) => {
            try {
                await deleteTheme(themeId);
                const next = await fetchThemeState();
                setState(next);
                const effective = resolveEffectiveTheme(next, DL.USER_ID);
                applyTheme(effective);
                notifyThemeChanged(effective);
                showToast(texts.deleted, 'success');
            } catch (error) {
                showToast(texts.error, 'danger');
            }
        },
        [showToast, texts, themes],
    );

    const assign = React.useCallback(
        async (themeId: string | null) => {
            try {
                await assignTheme(DL.USER_ID, themeId);
                const next = await fetchThemeState();
                setState(next);
                const effective =
                    resolveEffectiveTheme(next, DL.USER_ID) ||
                    themes.find((theme) => theme.id === themeId);
                applyTheme(effective);
                notifyThemeChanged(effective);
                showToast(texts.applied_toast, 'success');
            } catch (error) {
                showToast(texts.error, 'danger');
            }
        },
        [showToast, texts, themes],
    );

    return {
        state,
        themes,
        activeTheme,
        userTheme,
        userAssignment,
        loading,
        refresh,
        apply,
        save,
        remove,
        assign,
    };
}
