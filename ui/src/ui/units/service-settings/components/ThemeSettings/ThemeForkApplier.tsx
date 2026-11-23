import React from 'react';

import {DL} from 'ui/constants';

import {fetchThemeState} from './themeApi';
import type {DLTheme} from './themeModel';
import {
    THEME_CHANGE_EVENT,
    applyCachedTheme,
    applyTheme,
    resolveEffectiveTheme,
} from './themeModel';

// Applies the effective theme (personal assignment or service-wide active theme)
// on boot and keeps it in sync with changes made in Service settings.
export const ThemeForkApplier: React.FC = () => {
    React.useEffect(() => {
        applyCachedTheme();

        let cancelled = false;

        const sync = async () => {
            // Before authentication /api/themes returns 401; the cached theme is
            // already applied above, so skip the pointless request.
            if (!DL.USER_ID) {
                return;
            }
            try {
                const state = await fetchThemeState();
                if (!cancelled) {
                    applyTheme(resolveEffectiveTheme(state, DL.USER_ID));
                }
            } catch (error) {
                // Theme API is optional: the stock UI must keep working without the fork server.
            }
        };

        sync();

        const handleChange = (event: Event) => {
            const customEvent = event as CustomEvent<DLTheme | null>;
            if (customEvent.detail) {
                applyTheme(customEvent.detail);
            } else {
                sync();
            }
        };

        window.addEventListener(THEME_CHANGE_EVENT, handleChange);
        return () => {
            cancelled = true;
            window.removeEventListener(THEME_CHANGE_EVENT, handleChange);
        };
    }, []);

    return null;
};
