// Import themes exported from https://gravity-ui.com/ru/themes (JSON or CSS)
// and native DataLens theme JSON files.

import type {ThemeBase, ThemeFont, ThemePalette} from './themeModel';
import {
    FONT_STACKS_MAP,
    contrastText,
    luminance,
    mix,
    normalizeHex,
    parseColor,
    sanitizeCssVars,
} from './themeModel';

export type ImportedTheme = {
    palette: ThemePalette;
    variants?: {light?: ThemePalette; dark?: ThemePalette};
    name?: string;
    base: ThemeBase;
    source: 'gravity-json' | 'gravity-css' | 'datalens-json';
    warnings: string[];
};

type FlatVars = Record<string, string>;

const FALLBACK = {
    brand: '#017bfe',
    positive: '#32ba76',
    warning: '#ffbe5c',
    danger: '#ff4d6a',
    info: '#4aa1f2',
};

const DEFAULT_DARK: ThemePalette = {
    base: 'dark',
    background: '#221d22',
    surface: '#2d282d',
    elevated: '#383438',
    text: '#f2eef2',
    textSecondary: '#b3abb3',
    brand: '#017bfe',
    positive: '#32ba76',
    warning: '#ffbe5c',
    danger: '#ff4d6a',
    info: '#4aa1f2',
    border: '#4a434a',
    radius: 6,
    font: 'inter',
};

type Rgba = {r: number; g: number; b: number; a: number};

function parseRgba(value: string | undefined): Rgba | null {
    if (!value) {
        return null;
    }
    const input = String(value).trim();
    const rgb = input.match(/^rgba?\(\s*([^)]+)\)/i);
    if (rgb) {
        const parts = rgb[1].split(/[,\s/]+/).filter(Boolean);
        if (parts.length >= 3) {
            return {
                r: Number(parts[0]),
                g: Number(parts[1]),
                b: Number(parts[2]),
                a: parts[3] !== undefined ? Number(parts[3]) : 1,
            };
        }
    }
    const hex8 = input.match(/^#([0-9a-f]{8})$/i);
    if (hex8) {
        const body = hex8[1];
        const alpha = parseInt(body.slice(6, 8), 16) / 255;
        return {
            ...(parseColor(`#${body.slice(0, 6)}`) || {r: 0, g: 0, b: 0}),
            a: alpha,
        };
    }
    const hex4 = input.match(/^#([0-9a-f]{4})$/i);
    if (hex4) {
        const body = hex4[1];
        const alpha = parseInt(body[3] + body[3], 16) / 255;
        return {
            ...(parseColor(`#${body.slice(0, 3)}`) || {r: 0, g: 0, b: 0}),
            a: alpha,
        };
    }
    const hex = parseColor(input);
    if (hex) {
        return {...hex, a: 1};
    }
    return null;
}

function blendOver(value: string | undefined, background: string): string | undefined {
    const rgba = parseRgba(value);
    if (!rgba) {
        return undefined;
    }
    if (rgba.a >= 0.999) {
        return normalizeHex(`rgb(${rgba.r},${rgba.g},${rgba.b})`, background);
    }
    const bg = parseColor(background) || {r: 0, g: 0, b: 0};
    const blended = {
        r: rgba.r * rgba.a + bg.r * (1 - rgba.a),
        g: rgba.g * rgba.a + bg.g * (1 - rgba.a),
        b: rgba.b * rgba.a + bg.b * (1 - rgba.a),
    };
    return normalizeHex(`rgb(${blended.r},${blended.g},${blended.b})`, background);
}

function normalizeVarRef(raw: string | undefined): string | undefined {
    if (!raw) {
        return undefined;
    }
    let value = String(raw).trim();
    const varMatch = value.match(/^var\(\s*(--[a-z0-9-]+)/i);
    if (varMatch) {
        value = varMatch[1];
    }
    if (value.startsWith('--')) {
        return value;
    }
    if (value.startsWith('private.')) {
        return `--g-color-${value.replace('private.', 'private-')}`;
    }
    if (value.startsWith('g-color-')) {
        return `--${value}`;
    }
    return undefined;
}

function collectGravityJsonVars(data: Record<string, unknown>, mode: ThemeBase): FlatVars {
    const raw: Record<string, string> = {};
    Object.keys(data).forEach((key) => {
        if (!key.startsWith('--')) {
            return;
        }
        const entry = data[key] as Record<string, unknown> | string | undefined;
        if (!entry) {
            return;
        }
        if (typeof entry === 'string') {
            raw[key] = entry;
            return;
        }
        const scoped = (entry[mode] || entry['dark'] || entry['light']) as
            | Record<string, unknown>
            | undefined;
        const source = scoped || entry;
        const value = source?.value;
        if (typeof value === 'string') {
            raw[key] = value;
        }
    });

    const resolved: FlatVars = {};
    const resolving = new Set<string>();

    const resolve = (key: string): string | undefined => {
        if (resolved[key]) {
            return resolved[key];
        }
        if (resolving.has(key)) {
            return undefined;
        }
        resolving.add(key);
        const entry = data[key] as Record<string, unknown> | undefined;
        let value = raw[key];
        const ref =
            typeof entry?.ref === 'string' ? entry.ref : normalizeVarRef(value);
        if (ref && data[ref]) {
            value = resolve(ref) || value;
        } else {
            const normalized = normalizeVarRef(value);
            if (normalized && data[normalized]) {
                value = resolve(normalized) || value;
            }
        }
        resolving.delete(key);
        if (value) {
            resolved[key] = value;
        }
        return value;
    };

    Object.keys(raw).forEach((key) => resolve(key));
    return resolved;
}

function parseCssBlocks(css: string): Record<ThemeBase | 'common', FlatVars> {
    const result: Record<ThemeBase | 'common', FlatVars> = {light: {}, dark: {}, common: {}};
    const blockRe = /([^{}]+)\{([^{}]*)\}/g;
    let match: RegExpExecArray | null;
    while ((match = blockRe.exec(css))) {
        const selector = match[1];
        const body = match[2];
        const target: 'light' | 'dark' | 'common' = /theme_light/.test(selector)
            ? 'light'
            : /theme_dark/.test(selector)
              ? 'dark'
              : 'common';
        const declRe = /(--[a-z0-9-]+)\s*:\s*([^;]+);?/gi;
        let decl: RegExpExecArray | null;
        while ((decl = declRe.exec(body))) {
            result[target][decl[1]] = decl[2].replace(/!important/i, '').trim();
        }
    }
    return result;
}

function collectCssVars(css: string, mode: ThemeBase): FlatVars {
    const blocks = parseCssBlocks(css);
    const merged = {...blocks.common, ...blocks[mode]};
    const resolved: FlatVars = {};
    Object.keys(merged).forEach((key) => {
        let value = merged[key];
        const ref = normalizeVarRef(value);
        if (ref && merged[ref]) {
            value = merged[ref];
        }
        resolved[key] = value;
    });
    return resolved;
}

function firstFont(stack: string | undefined): string {
    if (!stack) {
        return '';
    }
    return stack.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
}

function fontFromStack(stack: string | undefined): {font: ThemeFont; fontSans?: string} {
    const first = firstFont(stack);
    if (!first) {
        return {font: 'inter'};
    }
    if (first === 'inter') {
        return {font: 'inter'};
    }
    if (first === 'merriweather') {
        return {font: 'merriweather'};
    }
    if (first === 'titillium web') {
        return {font: 'titillium'};
    }
    if (first === 'manrope') {
        return {font: 'manrope'};
    }
    if (first.includes('mono')) {
        return {font: 'mono'};
    }
    if (first.includes('georgia') || first.includes('times')) {
        return {font: 'serif'};
    }
    return {font: 'custom', fontSans: stack};
}

function buildPalette(vars: FlatVars, mode: ThemeBase, warnings: string[]): ThemePalette {
    const background =
        blendOver(vars['--g-color-base-background'], '#000000') ||
        (mode === 'dark' ? DEFAULT_DARK.background : '#ffffff');

    const brandRaw =
        vars['--g-color-private-brand-550-solid'] ||
        vars['--g-color-base-brand'] ||
        vars['--g-color-private-brand-550'];
    const brand = blendOver(brandRaw, background) || FALLBACK.brand;

    const text =
        blendOver(vars['--g-color-text-primary'], background) ||
        (luminance(background) > 0.5 ? '#000000' : '#ffffff');
    const textSecondary =
        blendOver(vars['--g-color-text-secondary'], background) ||
        mix(text, background, 0.38);
    const surface =
        blendOver(vars['--g-color-base-generic'], background) ||
        blendOver(vars['--g-color-base-float'], background) ||
        mix(background, text, 0.06);
    const elevated =
        blendOver(vars['--g-color-base-float'], background) ||
        blendOver(vars['--g-color-base-modal'], background) ||
        mix(background, text, 0.09);
    const border =
        blendOver(vars['--g-color-line-generic'], background) ||
        mix(text, background, 0.8);

    const status = (name: string, fallback: string) => {
        const raw =
            vars[`--g-color-base-${name}-heavy`] ||
            vars[`--g-color-private-${name}-550-solid`] ||
            vars[`--g-color-text-${name}`];
        return blendOver(raw, background) || fallback;
    };

    const radiusRaw = vars['--g-border-radius-m'] || vars['--g-border-radius-l'];
    const radiusParsed = radiusRaw?.match(/(\d+(?:\.\d+)?)px/);
    const radius = radiusParsed ? Math.round(Number(radiusParsed[1])) : 6;

    const fontSans = vars['--g-font-family-sans'];
    const fontMono = vars['--g-font-family-monospace'];
    const {font, fontSans: customSans} = fontFromStack(fontSans);

    if (!brandRaw) {
        warnings.push('Не найден брендовый цвет — использую цвет DataLens.');
    }
    if (!fontSans) {
        warnings.push('Не найден шрифт — использую Inter.');
    }

    return {
        base: mode,
        background,
        surface,
        elevated,
        text,
        textSecondary,
        brand,
        positive: status('positive', FALLBACK.positive),
        warning: status('warning', FALLBACK.warning),
        danger: status('danger', FALLBACK.danger),
        info: status('info', FALLBACK.info),
        border,
        radius: Math.max(0, Math.min(24, radius)),
        font,
        fontSans: customSans,
        fontMono,
        cssVars: sanitizeCssVars(vars),
        // The fork's default branding: a Rust crab for themes that don't bring their own icon.
        iconPreset: 'rust-crab',
    };
}

function normalizeDatalensPalette(input: unknown): ThemePalette | null {
    if (!input || typeof input !== 'object') {
        return null;
    }
    const palette = input as Record<string, unknown>;
    const required = ['background', 'brand', 'text'];
    if (!required.every((key) => typeof palette[key] === 'string')) {
        return null;
    }
    const background = String(palette.background);
    return {
        base: palette.base === 'light' ? 'light' : 'dark',
        background,
        surface: typeof palette.surface === 'string' ? palette.surface : mix(background, '#ffffff', 0.06),
        elevated: typeof palette.elevated === 'string' ? palette.elevated : background,
        text: String(palette.text),
        textSecondary:
            typeof palette.textSecondary === 'string'
                ? palette.textSecondary
                : mix(String(palette.text), background, 0.38),
        brand: String(palette.brand),
        positive: typeof palette.positive === 'string' ? palette.positive : FALLBACK.positive,
        warning: typeof palette.warning === 'string' ? palette.warning : FALLBACK.warning,
        danger: typeof palette.danger === 'string' ? palette.danger : FALLBACK.danger,
        info: typeof palette.info === 'string' ? palette.info : FALLBACK.info,
        border: typeof palette.border === 'string' ? palette.border : mix(String(palette.text), background, 0.8),
        radius: Number(palette.radius) || 6,
        font: (typeof palette.font === 'string' ? palette.font : 'inter') as ThemeFont,
        fontSans: typeof palette.fontSans === 'string' ? palette.fontSans : undefined,
        fontMono: typeof palette.fontMono === 'string' ? palette.fontMono : undefined,
        icon: typeof palette.icon === 'string' ? palette.icon : undefined,
        iconPreset: typeof palette.iconPreset === 'string' ? palette.iconPreset : undefined,
        cssVars:
            palette.cssVars && typeof palette.cssVars === 'object'
                ? sanitizeCssVars(palette.cssVars as Record<string, string>)
                : undefined,
    };
}

export function parseGravityTheme(
    input: string,
    preferredMode: ThemeBase = 'dark',
): ImportedTheme | null {
    const source = input.trim();
    if (!source) {
        return null;
    }
    const warnings: string[] = [];

    if (source.startsWith('{')) {
        let data: Record<string, unknown>;
        try {
            data = JSON.parse(source);
        } catch (error) {
            return null;
        }

        if (data.format === 'datalens-theme' || data.palette) {
            const palette = normalizeDatalensPalette(data.palette);
            if (palette) {
                const variantsInput = data.variants as Record<string, unknown> | undefined;
                const light = normalizeDatalensPalette(variantsInput?.light);
                const dark = normalizeDatalensPalette(variantsInput?.dark);
                return {
                    palette,
                    variants: {
                        light: light || undefined,
                        dark: dark || undefined,
                    },
                    name: typeof data.name === 'string' ? data.name : undefined,
                    base: palette.base,
                    source: 'datalens-json',
                    warnings,
                };
            }
        }

        const hasScopes = Object.values(data).some(
            (value) =>
                value &&
                typeof value === 'object' &&
                ('light' in (value as Record<string, unknown>) ||
                    'dark' in (value as Record<string, unknown>)),
        );
        const vars = collectGravityJsonVars(data, preferredMode);
        if (!Object.keys(vars).length) {
            return null;
        }
        const base: ThemeBase = hasScopes
            ? preferredMode
            : luminance(vars['--g-color-base-background'] || '#000000') > 0.5
              ? 'light'
              : 'dark';
        const palette = buildPalette(vars, base, warnings);
        let variants: {light?: ThemePalette; dark?: ThemePalette} | undefined;
        if (hasScopes) {
            const lightVars = collectGravityJsonVars(data, 'light');
            const darkVars = collectGravityJsonVars(data, 'dark');
            variants = {
                light: buildPalette(lightVars, 'light', warnings),
                dark: buildPalette(darkVars, 'dark', warnings),
            };
        }
        return {
            palette,
            variants,
            name:
                typeof data.name === 'string'
                    ? data.name
                    : typeof data.themeName === 'string'
                      ? data.themeName
                      : undefined,
            base,
            source: 'gravity-json',
            warnings,
        };
    }

    if (source.includes('{') && source.includes('--g-')) {
        const vars = collectCssVars(source, preferredMode);
        if (!Object.keys(vars).length) {
            return null;
        }
        const blocks = parseCssBlocks(source);
        const hasBoth = Object.keys(blocks.light).length > 0 && Object.keys(blocks.dark).length > 0;
        const palette = buildPalette(vars, preferredMode, warnings);
        const variants = hasBoth
            ? {
                  light: buildPalette(collectCssVars(source, 'light'), 'light', warnings),
                  dark: buildPalette(collectCssVars(source, 'dark'), 'dark', warnings),
              }
            : undefined;
        return {
            palette,
            variants,
            base: preferredMode,
            source: 'gravity-css',
            warnings,
        };
    }

    return null;
}

export function suggestImportedName(theme: ImportedTheme): string {
    if (theme.name) {
        return theme.name;
    }
    return theme.source === 'gravity-css' ? 'Gravity CSS theme' : 'Gravity theme';
}

export function fontStackFor(font: ThemeFont): string {
    return FONT_STACKS_MAP[font];
}

export {contrastText};
