// DataLens theme fork: theme model, colour maths and CSS-variable generation.
// The model is intentionally independent from React so it can also be used by the
// boot-time applier and by the server-side persistence layer.

export type ThemeBase = 'light' | 'dark';

export type ThemeFont =
    | 'inter'
    | 'merriweather'
    | 'titillium'
    | 'manrope'
    | 'system'
    | 'serif'
    | 'mono'
    | 'custom';

export type ThemePalette = {
    base: ThemeBase;
    background: string;
    surface: string;
    elevated: string;
    text: string;
    textSecondary: string;
    brand: string;
    positive: string;
    warning: string;
    danger: string;
    info: string;
    border: string;
    radius: number;
    font: ThemeFont;
    fontSans?: string;
    fontMono?: string;
    icon?: string;
    iconPreset?: string;
    // Full variable map imported from Gravity UI (typography scale, radii, --gil-*, etc.)
    cssVars?: Record<string, string>;
};

export type ThemeVariants = {
    light: ThemePalette;
    dark: ThemePalette;
};

export type DLTheme = {
    id: string;
    name: string;
    description?: string;
    palette: ThemePalette;
    variants?: Partial<ThemeVariants>;
    builtin?: boolean;
    gallery?: boolean;
    original?: boolean;
    author?: string;
    createdAt?: number;
    updatedAt?: number;
};

export type ThemesState = {
    themes: DLTheme[];
    activeId: string | null;
    assignments: Record<string, string | null>;
    hiddenThemes?: string[];
};

export const THEME_CHANGE_EVENT = 'dl-theme-fork-changed';

export const THEME_CACHE_KEY = 'dl-theme-fork-cache-v1';
export const THEME_STATE_KEY = 'dl-theme-fork-state-v1';

export const DEFAULT_THEME_ID = 'builtin-rust-crab';

export const BUILTIN_THEMES: DLTheme[] = [
    {
        id: 'builtin-rust-crab',
        name: 'DataLens',
        description: 'Основная тема: акцент E93F3F, системный шрифт и Феррис',
        builtin: true,
        palette: {
            base: 'dark',
            background: '#221d22',
            surface: '#2d282d',
            elevated: '#383438',
            text: '#f2eef2',
            textSecondary: '#b3abb3',
            brand: '#E93F3F',
            positive: '#32ba76',
            warning: '#ffbe5c',
            danger: '#ff4d6a',
            info: '#4aa1f2',
            border: '#4a434a',
            radius: 8,
            font: 'system',
            iconPreset: 'rust-crab',
        },
    },
    {
        id: 'builtin-datalens-original',
        name: 'DataLens Original',
        description: 'Оригинальная цветовая схема и логотип DataLens',
        builtin: true,
        original: true,
        palette: {
            base: 'dark',
            background: '#221d22',
            surface: '#2d282d',
            elevated: '#383438',
            text: '#f2eef2',
            textSecondary: '#b3abb3',
            brand: '#017BFE',
            positive: '#32ba76',
            warning: '#ffbe5c',
            danger: '#ff4d6a',
            info: '#4aa1f2',
            border: '#4a434a',
            radius: 6,
            font: 'inter',
            iconPreset: 'datalens',
        },
    },
    {
        id: 'builtin-gravity-light',
        name: 'Gravity Light',
        description: 'Базовая светлая схема Gravity UI',
        builtin: true,
        palette: {
            base: 'light',
            background: '#ffffff',
            surface: '#f5f5f6',
            elevated: '#ffffff',
            text: '#1a1a1a',
            textSecondary: '#6b6b6b',
            brand: '#FFDB4D',
            positive: '#32ba76',
            warning: '#e0a020',
            danger: '#e02d4d',
            info: '#2d7ff0',
            border: '#e0e0e2',
            radius: 8,
            font: 'inter',
            iconPreset: 'sun',
        },
    },
];

import {GALLERY_THEMES} from './themeGallery';

export const CUSTOM_THEME_PREFIX = 'theme-';

export function createThemeId(): string {
    return `${CUSTOM_THEME_PREFIX}${Date.now().toString(36)}${Math.random()
        .toString(36)
        .slice(2, 6)}`;
}

export function clonePalette(palette: ThemePalette): ThemePalette {
    return {...palette};
}

export function findTheme(themes: DLTheme[], id: string | null | undefined): DLTheme | undefined {
    if (!id) {
        return undefined;
    }
    return themes.find((theme) => theme.id === id);
}

const ALL_BUILTIN_IDS = [...BUILTIN_THEMES, ...GALLERY_THEMES].map((theme) => theme.id);

export function mergeThemes(themes: DLTheme[], hiddenThemes: string[] = []): DLTheme[] {
    const hidden = new Set(hiddenThemes);
    const custom = themes.filter((theme) => !ALL_BUILTIN_IDS.includes(theme.id));
    return [
        ...BUILTIN_THEMES.filter((theme) => !hidden.has(theme.id)),
        ...GALLERY_THEMES.filter((theme) => !hidden.has(theme.id)),
        ...custom
            .filter((theme) => !hidden.has(theme.id))
            .map((theme) => ({...theme, builtin: false})),
    ];
}

// ---- colour helpers -------------------------------------------------------

export type RGB = {r: number; g: number; b: number};

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export function parseColor(value: string | undefined | null): RGB | null {
    if (!value) {
        return null;
    }
    const input = String(value).trim();
    const hex = input.match(HEX_RE);
    if (hex) {
        let body = hex[1];
        if (body.length === 3 || body.length === 4) {
            body = body
                .slice(0, 3)
                .split('')
                .map((char) => char + char)
                .join('');
        } else {
            body = body.slice(0, 6);
        }
        const int = parseInt(body, 16);
        return {r: (int >> 16) & 255, g: (int >> 8) & 255, b: int & 255};
    }
    const rgb = input.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (rgb) {
        return {
            r: Math.max(0, Math.min(255, Number(rgb[1]))),
            g: Math.max(0, Math.min(255, Number(rgb[2]))),
            b: Math.max(0, Math.min(255, Number(rgb[3]))),
        };
    }
    return null;
}

export function toHex({r, g, b}: RGB): string {
    const part = (value: number) =>
        Math.round(Math.max(0, Math.min(255, value)))
            .toString(16)
            .padStart(2, '0');
    return `#${part(r)}${part(g)}${part(b)}`;
}

export function normalizeHex(value: string, fallback: string): string {
    const parsed = parseColor(value);
    return parsed ? toHex(parsed).toUpperCase() : fallback;
}

export function mix(colorA: string, colorB: string, amount: number): string {
    const a = parseColor(colorA) || {r: 0, g: 0, b: 0};
    const b = parseColor(colorB) || {r: 0, g: 0, b: 0};
    const t = Math.max(0, Math.min(1, amount));
    return toHex({
        r: a.r + (b.r - a.r) * t,
        g: a.g + (b.g - a.g) * t,
        b: a.b + (b.b - a.b) * t,
    });
}

export function withAlpha(color: string, alphaValue: number): string {
    const rgb = parseColor(color);
    if (!rgb) {
        return color;
    }
    const alpha = Math.max(0, Math.min(1, alphaValue));
    return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${Number(alpha.toFixed(3))})`;
}

export function luminance(color: string): number {
    const rgb = parseColor(color) || {r: 0, g: 0, b: 0};
    const channel = (value: number) => {
        const v = value / 255;
        return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
}

export function contrastText(background: string): string {
    return luminance(background) > 0.5 ? '#0d0d0d' : '#ffffff';
}

export function ensureContrast(color: string, background: string, ratio = 3): string {
    const bgLum = luminance(background);
    let result = color;
    let candidate = color;
    for (let i = 0; i < 8; i += 1) {
        const fgLum = luminance(candidate);
        const lighter = Math.max(bgLum, fgLum);
        const darker = Math.min(bgLum, fgLum);
        const value = (lighter + 0.05) / (darker + 0.05);
        if (value >= ratio) {
            result = candidate;
            break;
        }
        candidate = mix(candidate, bgLum > 0.5 ? '#000000' : '#ffffff', 0.18);
        result = candidate;
    }
    return result;
}

const RAMP_KEYS = [
    50, 100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 850, 900, 950,
    1000,
];

function buildRamp(color: string, base: ThemeBase): Record<string, string> {
    const vars: Record<string, string> = {};
    RAMP_KEYS.forEach((key) => {
        const solidKey = `--g-color-private-brand-${key}-solid`;
        const alphaKey = `--g-color-private-brand-${key}`;
        if (key === 550) {
            vars[solidKey] = color;
            vars[alphaKey] = color;
            return;
        }
        if (key < 550) {
            const amount = ((550 - key) / 500) * (base === 'light' ? 0.92 : 0.8);
            vars[solidKey] =
                base === 'light'
                    ? mix(color, '#ffffff', amount)
                    : mix(color, '#000000', amount);
            vars[alphaKey] = withAlpha(color, Math.max(0.06, (key / 550) * 0.85));
        } else {
            const amount = ((key - 550) / 450) * (base === 'light' ? 0.78 : 0.88);
            vars[solidKey] =
                base === 'light'
                    ? mix(color, '#000000', amount)
                    : mix(color, '#ffffff', amount);
            vars[alphaKey] = vars[solidKey];
        }
    });
    return vars;
}

const FONT_STACKS: Record<ThemeFont, string> = {
    inter: '"Inter", "Helvetica Neue", "Helvetica", "Arial", sans-serif',
    merriweather: '"Merriweather", Georgia, "Times New Roman", serif',
    titillium: '"Titillium Web", "Helvetica Neue", Helvetica, Arial, sans-serif',
    manrope: '"Manrope", "Inter", "Helvetica Neue", Arial, sans-serif',
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: 'Georgia, "Times New Roman", "PT Serif", serif',
    mono: '"JetBrains Mono", "SFMono-Regular", Consolas, "Liberation Mono", monospace',
    custom: '"Inter", "Helvetica Neue", Arial, sans-serif',
};

export const FONT_STACKS_MAP = FONT_STACKS;

const STATUS_NAMES = ['positive', 'warning', 'danger', 'info'] as const;

export function buildThemeVars(palette: ThemePalette): Record<string, string> {
    const {base, background, surface, elevated, text, brand, border} = palette;
    const secondary = palette.textSecondary;
    const vars: Record<string, string> = {
        ...sanitizeCssVars(palette.cssVars),
        'color-scheme': base,
    };

    Object.assign(vars, buildRamp(brand, base));

    const brandHover = mix(brand, base === 'light' ? '#000000' : '#ffffff', 0.18);
    const brandSelected = mix(brand, base === 'light' ? '#000000' : '#ffffff', 0.28);
    const brandContrast = contrastText(brand);

    // surfaces
    vars['--g-color-base-background'] = background;
    vars['--g-color-base-generic'] = surface;
    vars['--g-color-base-generic-hover'] = mix(surface, text, 0.08);
    vars['--g-color-base-generic-medium'] = mix(surface, text, 0.14);
    vars['--g-color-base-generic-medium-hover'] = mix(surface, text, 0.2);
    vars['--g-color-base-generic-accent'] = mix(surface, brand, 0.14);
    vars['--g-color-base-generic-accent-disabled'] = withAlpha(text, 0.1);
    vars['--g-color-base-generic-ultralight'] = mix(background, surface, 0.5);
    vars['--g-color-base-float'] = elevated;
    vars['--g-color-base-float-hover'] = mix(elevated, text, 0.1);
    vars['--g-color-base-float-accent'] = mix(elevated, brand, 0.16);
    vars['--g-color-base-float-accent-hover'] = mix(elevated, brand, 0.24);
    vars['--g-color-base-float-heavy'] = mix(elevated, text, 0.18);
    vars['--g-color-base-float-medium'] = mix(elevated, surface, 0.55);
    vars['--g-color-base-float-announcement'] = mix(elevated, brand, 0.1);
    vars['--g-color-base-modal'] = elevated;
    vars['--g-color-base-light'] = mix(background, text, 0.06);
    vars['--g-color-base-light-hover'] = mix(background, text, 0.1);
    vars['--g-color-base-light-simple-hover'] = mix(background, text, 0.06);
    vars['--g-color-base-light-disabled'] = mix(background, text, 0.04);
    vars['--g-color-base-light-accent-disabled'] = mix(background, brand, 0.2);
    vars['--g-color-base-simple-hover'] = withAlpha(text, 0.07);
    vars['--g-color-base-simple-hover-solid'] = mix(background, text, 0.07);
    vars['--g-color-base-selection'] = withAlpha(brand, 0.22);
    vars['--g-color-base-selection-hover'] = withAlpha(brand, 0.32);
    vars['--g-color-base-brand'] = brand;
    vars['--g-color-base-brand-hover'] = brandHover;

    // text
    vars['--g-color-text-primary'] = text;
    vars['--g-color-text-complementary'] = mix(text, background, 0.22);
    vars['--g-color-text-secondary'] = mix(text, background, 0.38);
    vars['--g-color-text-hint'] = mix(text, background, 0.55);
    vars['--g-color-text-inverted-primary'] = background;
    vars['--g-color-text-inverted-complementary'] = mix(background, text, 0.22);
    vars['--g-color-text-inverted-secondary'] = mix(background, text, 0.38);
    vars['--g-color-text-inverted-hint'] = mix(background, text, 0.55);
    vars['--g-color-text-brand'] = brand;
    vars['--g-color-text-brand-heavy'] = brandSelected;
    vars['--g-color-text-brand-contrast'] = brandContrast;
    vars['--g-color-text-link'] = brand;
    vars['--g-color-text-link-hover'] = brandHover;
    vars['--g-color-text-link-visited'] = mix(brand, '#8f52cc', 0.4);
    vars['--g-color-text-link-visited-hover'] = mix(brand, '#8f52cc', 0.6);
    vars['--g-color-text-misc'] = secondary;
    vars['--g-color-text-misc-heavy'] = mix(secondary, text, 0.5);

    // lines
    vars['--g-color-line-generic'] = border;
    vars['--g-color-line-generic-hover'] = mix(border, text, 0.25);
    vars['--g-color-line-generic-accent'] = mix(border, text, 0.4);
    vars['--g-color-line-generic-accent-hover'] = mix(border, text, 0.55);
    vars['--g-color-line-generic-active'] = mix(border, text, 0.65);
    vars['--g-color-line-focus'] = brand;
    vars['--g-color-line-brand'] = brand;
    vars['--g-color-line-light'] = withAlpha(text, 0.2);

    STATUS_NAMES.forEach((name) => {
        const color = palette[name];
        const solid = ensureContrast(color, background, 2.4);
        vars[`--g-color-base-${name}-light`] = withAlpha(color, 0.12);
        vars[`--g-color-base-${name}-light-hover`] = withAlpha(color, 0.18);
        vars[`--g-color-base-${name}-medium`] = withAlpha(color, 0.22);
        vars[`--g-color-base-${name}-medium-hover`] = withAlpha(color, 0.3);
        vars[`--g-color-base-${name}-heavy`] = color;
        vars[`--g-color-base-${name}-heavy-hover`] = mix(
            color,
            base === 'light' ? '#000000' : '#ffffff',
            0.15,
        );
        vars[`--g-color-text-${name}`] = solid;
        vars[`--g-color-text-${name}-heavy`] = ensureContrast(color, background, 4.5);
        vars[`--g-color-line-${name}`] = color;
    });
    vars['--g-color-base-utility-light'] = withAlpha(brand, 0.12);
    vars['--g-color-base-utility-medium'] = withAlpha(brand, 0.22);
    vars['--g-color-base-utility-heavy'] = brand;
    vars['--g-color-base-utility-heavy-hover'] = brandHover;
    vars['--g-color-text-utility'] = ensureContrast(brand, background, 2.4);
    vars['--g-color-text-utility-heavy'] = ensureContrast(brand, background, 4.5);
    vars['--g-color-text-positive-heavy'] = ensureContrast(palette.positive, background, 4.5);
    vars['--g-color-base-neutral-light'] = withAlpha(secondary, 0.12);
    vars['--g-color-base-neutral-medium'] = withAlpha(secondary, 0.22);
    vars['--g-color-base-neutral-heavy'] = secondary;
    vars['--g-color-base-neutral-heavy-hover'] = mix(secondary, text, 0.15);
    vars['--g-color-base-misc-light'] = withAlpha(secondary, 0.12);
    vars['--g-color-base-misc-medium'] = withAlpha(secondary, 0.22);
    vars['--g-color-base-misc-heavy'] = secondary;

    // infographics
    vars['--g-color-infographics-axis'] = mix(text, background, 0.6);
    vars['--g-color-infographics-tooltip-bg'] = elevated;
    vars['--g-color-infographics-tooltip-text'] = text;
    vars['--g-color-infographics-tooltip-text-secondary'] = secondary;
    vars['--g-color-infographics-tooltip-line'] = border;

    // radii
    const radius = Math.max(0, Math.min(24, palette.radius));
    if (radius === 0) {
        vars['--g-border-radius-s'] = '0px';
        vars['--g-border-radius-m'] = '0px';
        vars['--g-border-radius-l'] = '0px';
        vars['--g-border-radius-xl'] = '0px';
        vars['--g-border-radius-2xl'] = '0px';
    } else {
        vars['--g-border-radius-s'] = `${Math.max(0, Math.round(radius * 0.5))}px`;
        vars['--g-border-radius-m'] = `${radius}px`;
        vars['--g-border-radius-l'] = `${radius + 2}px`;
        vars['--g-border-radius-xl'] = `${radius + 6}px`;
        vars['--g-border-radius-2xl'] = `${radius + 10}px`;
    }

    // typography
    const sansStack = palette.fontSans || FONT_STACKS[palette.font];
    const monoStack = palette.fontMono || FONT_STACKS.mono;
    vars['--g-font-family-sans'] = sansStack;
    vars['--g-font-family-serif'] = FONT_STACKS.serif;
    vars['--g-font-family-monospace'] = monoStack;
    // Keep the font selector authoritative even when the imported theme ships a full
    // --g-text-*-font-family map.
    vars['--g-text-body-font-family'] = sansStack;
    vars['--g-text-caption-font-family'] = sansStack;
    vars['--g-text-code-font-family'] = monoStack;
    vars['--g-text-display-font-family'] = sansStack;
    vars['--g-text-header-font-family'] = sansStack;
    vars['--g-text-subheader-font-family'] = sansStack;

    // branding icon (used by the applier for the sidebar logo / favicon)
    const icon = getThemeIcon(palette);
    if (icon) {
        vars['--dl-theme-icon'] = `url("${icon}")`;
    }

    // navigation (GN) accents
    vars['--gn-aside-header-item-current-background-color'] = withAlpha(brand, 0.22);
    vars['--gn-aside-header-item-icon-color'] = mix(text, background, 0.15);

    // dashboards: widget cards, controls and chart canvases
    vars['--dl-widget-border-radius'] = `${radius}px`;
    vars['--dl-dk-charts-border-radius'] = `${radius}px`;
    vars['--dl-dk-controls-border-radius'] = `${radius}px`;
    vars['--dashkit-grid-item-border-radius'] = `${radius}px`;

    return vars;
}

export function themeVarsToCss(vars: Record<string, string>, selector = 'html body.g-root'): string {
    const declarations = Object.keys(vars)
        .map((name) => `${name}: ${vars[name]} !important;`)
        .join('\n    ');
    return `${selector} {\n    ${declarations}\n}`;
}

export function themeToCss(theme: DLTheme): string {
    if (theme.original) {
        return '';
    }
    const variants = getThemeVariants(theme);
    const rules: [ThemePalette, string][] = [
        [variants.light, 'light'],
        [variants.dark, 'dark'],
        [deriveHighContrastVariant(variants.light, 'light'), 'light-hc'],
        [deriveHighContrastVariant(variants.dark, 'dark'), 'dark-hc'],
    ];
    const css = rules
        .map(([palette, themeClass]) =>
            themeVarsToCss(
                buildThemeVars(palette),
                `html body.g-root_theme_${themeClass}`,
            ),
        )
        .join('\n\n');
    const hasIcon = Boolean(getThemeIcon(theme.palette));
    if (!hasIcon) {
        return css;
    }
    return `${css}

body.dl-theme-has-icon .dl-aside-header__logo-icon {
    opacity: 0 !important;
}

body.dl-theme-has-icon .gn-logo__logo-icon-place {
    background-image: var(--dl-theme-icon) !important;
    background-position: center !important;
    background-repeat: no-repeat !important;
    background-size: 32px 32px !important;
}`;
}

const GOOGLE_FONTS: Record<string, string> = {
    Merriweather: 'Merriweather:wght@400;700',
    'Titillium Web': 'Titillium+Web:wght@400;600;700',
    Manrope: 'Manrope:wght@400;600;700',
    'Roboto Mono': 'Roboto+Mono:wght@400;600',
    'Ubuntu Mono': 'Ubuntu+Mono:wght@400;700',
    'IBM Plex Mono': 'IBM+Plex+Mono:wght@400;600',
};

export function ensureFontsLoaded(palette: ThemePalette): void {
    if (typeof document === 'undefined') {
        return;
    }
    const stacks = [palette.fontSans || FONT_STACKS[palette.font], palette.fontMono || FONT_STACKS.mono];
    stacks.forEach((stack) => {
        if (!stack) {
            return;
        }
        const first = stack.split(',')[0].replace(/["']/g, '').trim();
        const query = GOOGLE_FONTS[first];
        if (!query) {
            return;
        }
        const id = `dl-theme-font-${first.toLowerCase().replace(/\s+/g, '-')}`;
        if (document.getElementById(id)) {
            return;
        }
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${query}&display=swap`;
        document.head.appendChild(link);
    });
}

// ---- applying a theme at runtime -----------------------------------------

export function derivePaletteVariant(palette: ThemePalette, target: ThemeBase): ThemePalette {
    if (palette.base === target) {
        return {...palette};
    }
    const isLight = target === 'light';
    const background = isLight ? '#ffffff' : '#221d22';
    const text = isLight ? '#1a1a1a' : '#f2eef2';
    const surface = isLight ? '#f5f5f6' : '#2d282d';
    const elevated = isLight ? '#ffffff' : '#383438';
    return {
        ...palette,
        base: target,
        background,
        surface,
        elevated,
        text,
        textSecondary: isLight ? '#6b6b6b' : '#b3abb3',
        border: isLight ? '#e0e0e2' : '#4a434a',
        positive: ensureContrast(palette.positive, background, 2.4),
        warning: ensureContrast(palette.warning, background, 2.4),
        danger: ensureContrast(palette.danger, background, 2.4),
        info: ensureContrast(palette.info, background, 2.4),
        // Variables imported from Gravity are tied to their original mode.
        cssVars: undefined,
    };
}

export function getThemeVariants(theme: DLTheme): ThemeVariants {
    const explicit = theme.variants || {};
    const primary = theme.palette;
    const primaryBase = primary.base;
    const light =
        explicit.light ||
        (primaryBase === 'light' ? primary : derivePaletteVariant(primary, 'light'));
    const dark =
        explicit.dark ||
        (primaryBase === 'dark' ? primary : derivePaletteVariant(primary, 'dark'));
    return {
        light: {...light, base: 'light'},
        dark: {...dark, base: 'dark'},
    };
}


const HC_KEEP_PREFIXES = ['--g-text', '--g-font', '--g-border-radius'];

function pickNonColorVars(cssVars?: Record<string, string>): Record<string, string> | undefined {
    if (!cssVars) {
        return undefined;
    }
    const result: Record<string, string> = {};
    Object.keys(cssVars).forEach((key) => {
        if (HC_KEEP_PREFIXES.some((prefix) => key.startsWith(prefix))) {
            result[key] = cssVars[key];
        }
    });
    return Object.keys(result).length ? result : undefined;
}

export function deriveHighContrastVariant(
    palette: ThemePalette,
    mode: ThemeBase,
): ThemePalette {
    const isLight = mode === 'light';
    const background = isLight ? '#ffffff' : '#000000';
    const elevated = isLight ? '#ffffff' : '#1a1a1a';
    return {
        ...palette,
        base: mode,
        background,
        surface: isLight ? '#f2f2f2' : '#0d0d0d',
        elevated,
        text: isLight ? '#000000' : '#ffffff',
        textSecondary: isLight ? '#262626' : '#d9d9d9',
        border: isLight ? '#000000' : '#ffffff',
        brand: ensureContrast(palette.brand, background, 3),
        positive: ensureContrast(palette.positive, background, 4.5),
        warning: ensureContrast(palette.warning, background, 4.5),
        danger: ensureContrast(palette.danger, background, 4.5),
        info: ensureContrast(palette.info, background, 4.5),
        cssVars: pickNonColorVars(palette.cssVars),
    };
}

const STYLE_ID = 'dl-theme-fork-style';

export function applyTheme(theme: DLTheme | null | undefined): void {
    if (typeof document === 'undefined') {
        return;
    }
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!theme || theme.original) {
        if (style) {
            style.remove();
        }
        document.body?.classList.remove('dl-root_custom-theme');
        document.body?.classList.remove('dl-theme-has-icon');
        document.body?.classList.remove('dl-theme-original');
        document.body?.classList.toggle('dl-theme-original', Boolean(theme?.original));
        applyFavicon(undefined);
        try {
            if (theme?.original) {
                window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(theme));
            } else {
                window.localStorage.removeItem(THEME_CACHE_KEY);
            }
        } catch (error) {
            // localStorage may be unavailable
        }
        return;
    }
    if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        document.head.appendChild(style);
    }
    ensureFontsLoaded(theme.palette);
    style.textContent = themeToCss(theme);
    document.body?.classList.remove('dl-theme-original');
    document.body?.classList.add('dl-root_custom-theme');
    const icon = getThemeIcon(theme.palette);
    document.body?.classList.toggle('dl-theme-has-icon', Boolean(icon));
    applyFavicon(icon);
    try {
        window.localStorage.setItem(THEME_CACHE_KEY, JSON.stringify(theme));
    } catch (error) {
        // ignore
    }
}

export function applyCachedTheme(): DLTheme | null {
    try {
        const raw = window.localStorage.getItem(THEME_CACHE_KEY);
        if (!raw) {
            return null;
        }
        const theme = JSON.parse(raw) as DLTheme;
        if (theme?.palette) {
            applyTheme(theme);
            return theme;
        }
    } catch (error) {
        // ignore
    }
    return null;
}

export function notifyThemeChanged(theme?: DLTheme | null): void {
    if (typeof window === 'undefined') {
        return;
    }
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, {detail: theme || null}));
}


// ---- preset icons ---------------------------------------------------------

export type ThemeIconPreset = {
    id: string;
    label: string;
    glyph: string;
};

const ICON_PRESETS: ThemeIconPreset[] = [
    {
        id: 'datalens',
        label: 'DataLens',
        glyph: '',
    },
    {
        id: 'rust-crab',
        label: 'Rust crab',
        glyph: '',
    },
    {
        id: 'sparkles',
        label: 'Sparkles',
        glyph: 'M32 8l4.6 14.4L51 27l-14.4 4.6L32 46l-4.6-14.4L13 27l14.4-4.6L32 8zm14 26l2.4 7.6L56 44l-7.6 2.4L46 54l-2.4-7.6L36 44l7.6-2.4L46 34z',
    },
    {
        id: 'bolt',
        label: 'Bolt',
        glyph: 'M35 5L13 36h14l-3 23 24-33H33l2-21z',
    },
    {
        id: 'chart',
        label: 'Chart',
        glyph: 'M10 50V30h10v20H10zm16 0V18h10v32H26zm16 0V26h10v24H42z',
    },
    {
        id: 'pulse',
        label: 'Pulse',
        glyph: 'M6 34h12l6-16 10 28 6-12h18v6H44l-9 18-10-27-2 5H6v-2z',
    },
    {
        id: 'cube',
        label: 'Cube',
        glyph: 'M32 6l22 12v24L32 54 10 42V18L32 6zm0 7L18 20l14 8 14-8-14-7zm-16 13v14l12 7V33l-12-7zm20 21l12-7V26l-12 7v14z',
    },
    {
        id: 'orbit',
        label: 'Orbit',
        glyph: 'M32 18a14 14 0 110 28 14 14 0 010-28zm0 6a8 8 0 100 16 8 8 0 000-16zM8 28c0-5 10-9 24-9s24 4 24 9-10 9-24 9-24-4-24-9zm8 0c2 2 8 4 16 4s14-2 16-4c-2-2-8-4-16-4s-14 2-16 4z',
    },
    {
        id: 'coffee',
        label: 'Coffee cup',
        glyph: 'M12 24h30v14c0 8-7 14-15 14S12 46 12 38V24zm30 4h6a8 8 0 010 16h-6v-6h6a2 2 0 000-4h-6v-6zM19 10h5v10h-5V10zm10-2h5v14h-5V8z',
    },
    {
        id: 'olive',
        label: 'Olive branch',
        glyph: 'M52 10C28 10 12 22 12 40c0 4 1 8 3 11l-7 7 4 4 7-7c3 2 7 3 11 3 18 0 30-16 30-40l-2-8h-6zM18 46c6-12 16-20 28-24-4 12-12 22-28 24zM36 30a7 7 0 1014 0 7 7 0 00-14 0z',
    },
    {
        id: 'wave',
        label: 'Neon wave',
        glyph: 'M4 26c10-12 18-12 28 0s18 12 28 0v8c-10 12-18 12-28 0S14 22 4 34v-8zm0 18c10-12 18-12 28 0s18 12 28 0v8c-10 12-18 12-28 0S14 40 4 52v-8z',
    },
    {
        id: 'flame',
        label: 'Flame',
        glyph: 'M32 5c3 10 14 14 14 27a14 14 0 11-28 0c0-7 4-11 7-16 1 5 3 8 6 10 2-6 1-14 1-21z',
    },
    {
        id: 'leaf',
        label: 'Leaf',
        glyph: 'M52 10C28 10 12 22 12 40c0 4 1 8 3 11l-7 7 4 4 7-7c3 2 7 3 11 3 18 0 30-16 30-40l-2-8h-6zM18 46c6-12 16-20 28-24-4 12-12 22-28 24z',
    },
    {
        id: 'moon',
        label: 'Moon',
        glyph: 'M36 6a26 26 0 1022 38A24 24 0 0136 6z',
    },
    {
        id: 'sun',
        label: 'Sun',
        glyph: 'M32 16a16 16 0 110 32 16 16 0 010-32zm0-14h0v8m0 44v8M4 32h8m40 0h8M12 12l6 6m28 28l6 6M52 12l-6 6M18 46l-6 6',
    },
    {
        id: 'grid',
        label: 'Grid',
        glyph: 'M9 9h19v19H9V9zm25 0h19v19H34V9zM9 34h19v19H9V34zm25 0h19v19H34V34z',
    },
    {
        id: 'diamond',
        label: 'Diamond',
        glyph: 'M32 6l22 26-22 26L10 32 32 6zm0 11L19 32l13 15 13-15-13-15z',
    },
];

export function getIconPresets(): ThemeIconPreset[] {
    return ICON_PRESETS;
}

export function getPresetIconDataUrl(presetId: string | undefined, brand: string): string | undefined {
    if (!presetId) {
        return undefined;
    }
    const preset = ICON_PRESETS.find((item) => item.id === presetId);
    if (!preset) {
        return undefined;
    }
    if (preset.id === 'rust-crab') {
        return getRustCrabIcon();
    }
    if (preset.id === 'datalens') {
        return getDatalensIcon();
    }
    const foreground = contrastText(brand);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${brand}"/><path d="${preset.glyph}" fill="${foreground}"/></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getThemeIcon(palette: ThemePalette): string | undefined {
    if (palette.icon) {
        return palette.icon;
    }
    return getPresetIconDataUrl(palette.iconPreset, palette.brand);
}

function applyFavicon(icon: string | undefined): void {
    if (typeof document === 'undefined') {
        return;
    }
    const links = document.querySelectorAll<HTMLLinkElement>("link[rel~='icon']");
    if (!links.length) {
        return;
    }
    links.forEach((link) => {
        if (icon) {
            if (!link.dataset.dlOriginalIcon) {
                link.dataset.dlOriginalIcon = link.href;
            }
            link.href = icon;
        } else if (link.dataset.dlOriginalIcon) {
            link.href = link.dataset.dlOriginalIcon;
            delete link.dataset.dlOriginalIcon;
        }
    });
}


// Ferris-inspired Rust crab. Used as the fork's default icon.
function getDatalensIcon(): string {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none"><g clip-path="url(#prefix__a)"><path fill="#027bfe" d="M16 0C7.173 0 0 7.173 0 16s7.173 16 16 16 16-7.173 16-16S24.827 0 16 0M8.613 3.947c6.827.08 12.187 3.146 14.214 7.76C20 9.947 15.04 9.013 8.347 9.013c-1.654 0-3.254.054-4.72.187a14.1 14.1 0 014.986-5.253m-5.893 7.2c1.707-.187 3.6-.267 5.627-.267 9.013 0 15.386 1.893 15.386 5.12s-6.346 5.12-15.386 5.12a60.38 60.38 0 01-5.627-.267A14 14 0 011.867 16c0-1.707.293-3.333.853-4.853M3.627 22.8c.186 0 3.12.187 4.72.187 6.693 0 11.653-.96 14.48-2.694-2.027 4.614-7.387 7.68-14.214 7.76A14.1 14.1 0 013.627 22.8M16 30.133a13.71 13.71 0 01-3.813-.533C20.213 28.293 25.6 22.907 25.6 16S20.213 3.707 12.187 2.4A14 14 0 0116 1.867c7.787 0 14.133 6.346 14.133 14.133S23.787 30.133 16 30.133"/></g></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function getRustCrabIcon(): string {
    const orange = '#F74C00';
    const dark = '#1C1B1F';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
<g fill="${orange}">
  <path d="M8 21c-2-4 0-8 4-9 4-1 8 2 8 6 0 2-1 4-3 5l-3-4-2 4c-1 0-3-1-4-2z"/>
  <path d="M56 21c2-4 0-8-4-9-4-1-8 2-8 6 0 2 1 4 3 5l3-4 2 4c1 0 3-1 4-2z"/>
  <ellipse cx="32" cy="38" rx="17" ry="13"/>
  <path d="M17 43l-7 5 3 2 6-4M47 43l7 5-3 2-6-4M20 49l-5 6 3 1 4-5M44 49l5 6-3 1-4-5"/>
</g>
<g fill="#ffffff">
  <circle cx="25" cy="33" r="5"/>
  <circle cx="39" cy="33" r="5"/>
</g>
<g fill="${dark}">
  <circle cx="26" cy="34" r="2.4"/>
  <circle cx="40" cy="34" r="2.4"/>
  <path d="M27 44c2 2 8 2 10 0" stroke="${dark}" stroke-width="2" fill="none" stroke-linecap="round"/>
</g>
<g stroke="${dark}" stroke-width="2" fill="none" stroke-linecap="round">
  <path d="M30 20l-2-3M34 20l2-3"/>
</g>
</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const CSS_VAR_KEY_RE = /^--(g|gil)-[a-z0-9-]+$/;
const CSS_VAR_VALUE_RE = /^[^;{}<>\n\r]+$/;

export function sanitizeCssVars(
    input: Record<string, string> | undefined,
): Record<string, string> {
    if (!input) {
        return {};
    }
    const result: Record<string, string> = {};
    Object.keys(input).forEach((key) => {
        const value = input[key];
        if (
            CSS_VAR_KEY_RE.test(key) &&
            typeof value === 'string' &&
            value.length <= 400 &&
            CSS_VAR_VALUE_RE.test(value)
        ) {
            result[key] = value;
        }
    });
    return result;
}

export function countImportedVars(palette: ThemePalette): number {
    return Object.keys(palette.cssVars || {}).length;
}

export function resolveEffectiveTheme(
    state: ThemesState,
    userId: string | undefined,
): DLTheme | undefined {
    const all = mergeThemes(state.themes, state.hiddenThemes);
    const assigned = userId ? state.assignments?.[userId] : undefined;
    if (assigned) {
        const assignedTheme = all.find((theme) => theme.id === assigned);
        if (assignedTheme) {
            return assignedTheme;
        }
    }
    if (!state.activeId) {
        return all.find((theme) => theme.id === DEFAULT_THEME_ID);
    }
    return all.find((theme) => theme.id === state.activeId) || all.find((theme) => theme.id === DEFAULT_THEME_ID);
}
