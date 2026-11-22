import type {DLTheme} from './themeModel';
import {buildThemeVars, getThemeIcon} from './themeModel';

const DOWNLOAD_VALUE_LIMIT = 20 * 1024 * 1024;

export function themeToDatalensJson(theme: DLTheme): string {
    return JSON.stringify(
        {
            format: 'datalens-theme',
            version: 1,
            name: theme.name,
            description: theme.description,
            palette: theme.palette,
        },
        null,
        2,
    );
}

export function themeToGravityCss(theme: DLTheme): string {
    const vars = buildThemeVars(theme.palette);
    const lines = Object.keys(vars)
        .filter(
            (key) =>
                key.startsWith('--g-color') ||
                key.startsWith('--g-border-radius') ||
                key.startsWith('--g-font-family'),
        )
        .map((key) => `    ${key}: ${vars[key]};`)
        .join('\n');
    const scheme = theme.palette.base;
    return `/* ${theme.name} — exported from DataLens Theme Studio */\n\n.g-root_theme_${scheme} {\n${lines}\n}\n`;
}

function safeFileName(name: string): string {
    return (
        name
            .trim()
            .replace(/[^\w\u0400-\u04ff.-]+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-|-$/g, '')
            .slice(0, 60) || 'datalens-theme'
    );
}

export function downloadTextFile(fileName: string, content: string, mime: string): void {
    const blob = new Blob([content], {type: mime});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportThemeJson(theme: DLTheme): void {
    const json = themeToDatalensJson(theme);
    if (json.length > DOWNLOAD_VALUE_LIMIT) {
        return;
    }
    downloadTextFile(`${safeFileName(theme.name)}.json`, json, 'application/json');
}

export function exportThemeCss(theme: DLTheme): void {
    downloadTextFile(
        `${safeFileName(theme.name)}.css`,
        themeToGravityCss(theme),
        'text/css',
    );
}

export function hasThemeIcon(theme: DLTheme): boolean {
    return Boolean(getThemeIcon(theme.palette));
}
