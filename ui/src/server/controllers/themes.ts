import fs from 'fs';
import path from 'path';

import type {Request, Response} from '@gravity-ui/expresskit';
import {Parser} from 'htmlparser2';

// File-backed storage for the theme fork. The path is fixed by deployment
// configuration and confined to a dedicated data directory, so API input can
// never choose or traverse to another file.
// Shape:
//   {themes: DLTheme[], activeId: string|null, assignments: Record<string, string|null>}

type ThemePalette = Record<string, unknown>;

type StoredTheme = {
    id: string;
    name: string;
    description?: string;
    palette: ThemePalette;
    variants?: {light?: ThemePalette; dark?: ThemePalette};
    createdAt?: number;
    updatedAt?: number;
};

type ThemesState = {
    themes: StoredTheme[];
    activeId: string | null;
    assignments: Record<string, string | null>;
    hiddenThemes: string[];
};

const THEME_COLOR_KEYS = [
    'background',
    'surface',
    'elevated',
    'text',
    'textSecondary',
    'brand',
    'positive',
    'warning',
    'danger',
    'info',
    'border',
];

const BUILTIN_THEME_IDS = [
    'builtin-datalens-original',
    'builtin-rust-crab',
    'builtin-gravity-light',
    'builtin-datalens',
    'builtin-datalens-dark',
    'builtin-datalens-light',
    'builtin-nord',
    'builtin-solar-light',
    'gallery-baseline',
    'gallery-coffee',
    'gallery-dust-olive',
    'gallery-orange',
    'gallery-retro-wave',
];

const GALLERY_THEME_IDS = [
    'gallery-baseline',
    'gallery-coffee',
    'gallery-dust-olive',
    'gallery-orange',
    'gallery-retro-wave',
];

const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*[\d.]+)?\s*\))$/i;
const SAFE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
const MAX_THEMES = 100;
const MAX_STATE_BYTES = 8 * 1024 * 1024;
const MAX_ASSIGNMENTS = 5000;
const STORAGE_FILE_NAME = 'themes.json';

class ThemeRequestError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

function getDataDir(): string {
    return path.resolve(process.env.THEMES_DATA_DIR || path.join(process.cwd(), 'theme-data'));
}

function getDataPath(): string {
    const dataDir = getDataDir();
    const configuredPath = process.env.THEMES_DATA_PATH;
    const dataPath = path.resolve(configuredPath || path.join(dataDir, STORAGE_FILE_NAME));

    // The only file this controller may ever write is <THEMES_DATA_DIR>/themes.json.
    // This blocks path traversal and accidental overwrites of application files
    // even if the env variable is misconfigured.
    if (path.dirname(dataPath) !== dataDir || path.basename(dataPath) !== STORAGE_FILE_NAME) {
        throw new Error(
            `THEMES_DATA_PATH must be exactly ${path.join(dataDir, STORAGE_FILE_NAME)}`,
        );
    }
    return dataPath;
}

function assertSafeStorageFile(dataPath: string): void {
    let stat: fs.Stats;
    try {
        stat = fs.lstatSync(dataPath);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return;
        }
        throw error;
    }
    if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Error('Theme storage path must be a regular file');
    }
}

function emptyState(): ThemesState {
    return {themes: [], activeId: null, assignments: {}, hiddenThemes: []};
}

function readState(): ThemesState {
    const dataPath = getDataPath();
    assertSafeStorageFile(dataPath);

    let raw: string;
    try {
        raw = fs.readFileSync(dataPath, 'utf8');
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
            return emptyState();
        }
        throw error;
    }

    if (Buffer.byteLength(raw, 'utf8') > MAX_STATE_BYTES) {
        throw new Error('Theme storage is too large');
    }

    let parsed: Partial<ThemesState>;
    try {
        parsed = JSON.parse(raw) as Partial<ThemesState>;
    } catch (error) {
        // Never treat a corrupted file as empty: the next mutation would
        // overwrite all themes with an empty state.
        throw new Error('Theme storage is corrupted');
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.themes)) {
        throw new Error('Theme storage has an invalid shape');
    }

    return {
        themes: parsed.themes as StoredTheme[],
        activeId:
            typeof parsed.activeId === 'string' && parsed.activeId.length <= 64
                ? parsed.activeId
                : null,
        assignments:
            parsed.assignments && typeof parsed.assignments === 'object'
                ? (parsed.assignments as Record<string, string | null>)
                : {},
        hiddenThemes: Array.isArray(parsed.hiddenThemes)
            ? parsed.hiddenThemes
                  .filter((id): id is string => typeof id === 'string')
                  .slice(0, MAX_THEMES)
            : [],
    };
}

function writeState(state: ThemesState): void {
    if (state.themes.length > MAX_THEMES) {
        throw new ThemeRequestError(400, `At most ${MAX_THEMES} themes are allowed`);
    }

    const serialized = JSON.stringify(state, null, 2);
    if (Buffer.byteLength(serialized, 'utf8') > MAX_STATE_BYTES) {
        throw new ThemeRequestError(400, 'Theme storage limit exceeded');
    }

    const dataPath = getDataPath();
    const dataDir = path.dirname(dataPath);
    fs.mkdirSync(dataDir, {recursive: true, mode: 0o700});
    assertSafeStorageFile(dataPath);

    const tmpPath = path.join(
        dataDir,
        `.${STORAGE_FILE_NAME}.${process.pid}.${Date.now()}.${Math.random()
            .toString(36)
            .slice(2)}.tmp`,
    );

    let fd: number | undefined;
    try {
        fd = fs.openSync(tmpPath, 'wx', 0o600);
        fs.writeFileSync(fd, serialized, 'utf8');
        fs.fsyncSync(fd);
        fs.closeSync(fd);
        fd = undefined;
        fs.renameSync(tmpPath, dataPath);
    } catch (error) {
        if (fd !== undefined) {
            try {
                fs.closeSync(fd);
            } catch (closeError) {
                // ignore cleanup errors
            }
        }
        try {
            fs.unlinkSync(tmpPath);
        } catch (cleanupError) {
            // ignore cleanup errors
        }
        throw error;
    }
}

// All mutations are serialized in this process: read -> mutate -> atomic write.
// This prevents two requests from losing each other's updates.
let mutationQueue: Promise<unknown> = Promise.resolve();

function mutateState<T>(mutator: (state: ThemesState) => T): Promise<T> {
    const run = mutationQueue.then(() => {
        const state = readState();
        const result = mutator(state);
        writeState(state);
        return result;
    });
    mutationQueue = run.catch(() => undefined);
    return run;
}

const MAX_REQUEST_BYTES = 2 * 1024 * 1024;

function rejectOversizedRequest(req: Request, res: Response): boolean {
    const contentLength = Number(req.headers['content-length'] || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) {
        sendError(res, 413, 'Request body is too large');
        return true;
    }
    return false;
}

function storageError(res: Response, error: unknown): void {
    if (error instanceof ThemeRequestError) {
        sendError(res, error.status, error.message);
        return;
    }
    // Do not leak filesystem paths or raw errors to the client.
    console.error('Theme storage error:', error);
    sendError(res, 500, 'Theme storage error');
}

function makeId(): string {
    return `theme-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const MAX_ICON_BYTES = 256 * 1024;
const MAX_ICON_SIDE = 2048;
const IMAGE_DATA_URL_RE =
    /^data:image\/(png|jpeg|webp|svg\+xml);base64,([a-z0-9+/=\s]+)$/i;

function getPngSize(buffer: Buffer): {width: number; height: number} | null {
    if (buffer.length < 24) {
        return null;
    }
    if (
        buffer[0] !== 0x89 ||
        buffer.toString('ascii', 1, 4) !== 'PNG' ||
        buffer.toString('ascii', 12, 16) !== 'IHDR'
    ) {
        return null;
    }
    return {width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20)};
}

function getJpegSize(buffer: Buffer): {width: number; height: number} | null {
    if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
        return null;
    }
    let offset = 2;
    while (offset + 4 <= buffer.length) {
        if (buffer[offset] !== 0xff) {
            offset += 1;
            continue;
        }
        const marker = buffer[offset + 1];
        offset += 2;
        if (marker === 0xd8 || marker === 0xd9) {
            continue;
        }
        if (offset + 2 > buffer.length) {
            return null;
        }
        const segmentLength = buffer.readUInt16BE(offset);
        if (segmentLength < 2 || offset + segmentLength > buffer.length) {
            return null;
        }
        const isStartOfFrame =
            (marker >= 0xc0 && marker <= 0xc3) ||
            (marker >= 0xc5 && marker <= 0xc7) ||
            (marker >= 0xc9 && marker <= 0xcb) ||
            (marker >= 0xcd && marker <= 0xcf);
        if (isStartOfFrame) {
            if (offset + 7 > buffer.length) {
                return null;
            }
            return {
                height: buffer.readUInt16BE(offset + 3),
                width: buffer.readUInt16BE(offset + 5),
            };
        }
        offset += segmentLength;
    }
    return null;
}

function getWebpSize(buffer: Buffer): {width: number; height: number} | null {
    if (
        buffer.length < 30 ||
        buffer.toString('ascii', 0, 4) !== 'RIFF' ||
        buffer.toString('ascii', 8, 12) !== 'WEBP'
    ) {
        return null;
    }
    let offset = 12;
    while (offset + 8 <= buffer.length) {
        const type = buffer.toString('ascii', offset, offset + 4);
        const size = buffer.readUInt32LE(offset + 4);
        const dataOffset = offset + 8;
        if (dataOffset + size > buffer.length) {
            return null;
        }
        if (type === 'VP8X' && size >= 10) {
            return {
                width: 1 + buffer.readUIntLE(dataOffset + 4, 3),
                height: 1 + buffer.readUIntLE(dataOffset + 7, 3),
            };
        }
        if (
            type === 'VP8 ' &&
            size >= 10 &&
            buffer[dataOffset + 3] === 0x9d &&
            buffer[dataOffset + 4] === 0x01 &&
            buffer[dataOffset + 5] === 0x2a
        ) {
            return {
                width: buffer.readUInt16LE(dataOffset + 6) & 0x3fff,
                height: buffer.readUInt16LE(dataOffset + 8) & 0x3fff,
            };
        }
        if (type === 'VP8L' && size >= 5 && buffer[dataOffset] === 0x2f) {
            const bits = buffer.readUInt32LE(dataOffset + 1);
            return {
                width: (bits & 0x3fff) + 1,
                height: ((bits >> 14) & 0x3fff) + 1,
            };
        }
        offset = dataOffset + size + (size % 2);
    }
    return null;
}

type SvgTagNode = {
    type: 'tag';
    name: string;
    attribs: Record<string, string>;
    children: SvgNode[];
};
type SvgTextNode = {type: 'text'; value: string};
type SvgNode = SvgTagNode | SvgTextNode;

const SVG_ELEMENT_CANONICAL: Record<string, string> = {
    svg: 'svg',
    g: 'g',
    path: 'path',
    rect: 'rect',
    circle: 'circle',
    ellipse: 'ellipse',
    line: 'line',
    polyline: 'polyline',
    polygon: 'polygon',
    text: 'text',
    tspan: 'tspan',
    defs: 'defs',
    lineargradient: 'linearGradient',
    radialgradient: 'radialGradient',
    stop: 'stop',
    clippath: 'clipPath',
    mask: 'mask',
    title: 'title',
    desc: 'desc',
};

const SVG_ELEMENTS = new Set(Object.keys(SVG_ELEMENT_CANONICAL));

const SVG_ATTRIBUTE_CANONICAL: Record<string, string> = {
    viewbox: 'viewBox',
    gradientunits: 'gradientUnits',
    gradienttransform: 'gradientTransform',
    preserveaspectratio: 'preserveAspectRatio',
};

const SVG_ATTRIBUTES = new Set([
    'xmlns',
    'viewbox',
    'width',
    'height',
    'x',
    'y',
    'x1',
    'y1',
    'x2',
    'y2',
    'cx',
    'cy',
    'r',
    'rx',
    'ry',
    'd',
    'points',
    'fill',
    'fill-opacity',
    'fill-rule',
    'stroke',
    'stroke-width',
    'stroke-opacity',
    'stroke-linecap',
    'stroke-linejoin',
    'stroke-dasharray',
    'stroke-dashoffset',
    'opacity',
    'transform',
    'clip-path',
    'clip-rule',
    'mask',
    'offset',
    'stop-color',
    'stop-opacity',
    'gradientunits',
    'gradienttransform',
    'id',
    'preserveaspectratio',
    'font-size',
    'font-family',
    'font-weight',
    'text-anchor',
    'dominant-baseline',
    'letter-spacing',
]);

const SVG_MAX_NODES = 2000;
const SVG_MAX_DEPTH = 32;
const SVG_MAX_SOURCE_BYTES = 200 * 1024;
const SVG_ID_RE = /^[A-Za-z_][A-Za-z0-9_.:-]{0,63}$/;
const SVG_LOCAL_URL_RE = /^url\(\s*#[A-Za-z_][A-Za-z0-9_.:-]{0,63}\s*\)$/;
const SVG_COLOR_RE =
    /^(?:none|currentColor|transparent|#[0-9a-f]{3,8}|[a-z]+|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/i;
const SVG_NUMBER_RE = /^-?(?:\d+|\d*\.\d+)(?:[a-z%]{0,4})?$/i;

function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

function isSvgColor(value: string): boolean {
    return SVG_COLOR_RE.test(value) || SVG_LOCAL_URL_RE.test(value);
}

function sanitizeSvgAttributes(
    tagName: string,
    attributes: Record<string, string>,
    isRoot: boolean,
): Record<string, string> | null {
    const result: Record<string, string> = {};
    for (const [rawName, rawValue] of Object.entries(attributes)) {
        const name = rawName.toLowerCase();
        const value = String(rawValue);
        if (!SVG_ATTRIBUTES.has(name) || name.startsWith('on') || value.length > 500) {
            return null;
        }
        if (/[<>\u0000-\u001f]/.test(value)) {
            return null;
        }
        if (name === 'xmlns') {
            if (!isRoot || value !== 'http://www.w3.org/2000/svg') {
                return null;
            }
        } else if (name === 'id') {
            if (!SVG_ID_RE.test(value)) {
                return null;
            }
        } else if (name === 'fill' || name === 'stroke' || name === 'stop-color') {
            if (!isSvgColor(value)) {
                return null;
            }
        } else if (name === 'clip-path' || name === 'mask') {
            if (!SVG_LOCAL_URL_RE.test(value)) {
                return null;
            }
        } else if (name === 'd') {
            if (value.length > 20000 || !/^[MmZzLlHhVvCcSsQqTtAa0-9\s,.\-+eE]+$/.test(value)) {
                return null;
            }
        } else if (name === 'path' || name === 'points') {
            if (/\b(?:url|javascript|data)\b/i.test(value)) {
                return null;
            }
        } else if (name === 'transform' || name === 'gradienttransform') {
            if (
                value.length > 500 ||
                !/^[a-zA-Z0-9\s,().\-+]+$/.test(value) ||
                /url|javascript/i.test(value)
            ) {
                return null;
            }
        } else if (name === 'viewbox') {
            if (!/^-?[\d.]+[\s,]+-?[\d.]+[\s,]+[\d.]+[\s,]+[\d.]+$/.test(value)) {
                return null;
            }
        } else if (name === 'font-family') {
            if (!/^[a-zA-Z0-9\s,'"\-_.]+$/.test(value)) {
                return null;
            }
        } else if (name === 'preserveaspectratio') {
            if (!/^[a-zA-Z\s]+$/.test(value)) {
                return null;
            }
        } else if (
            [
                'width',
                'height',
                'x',
                'y',
                'x1',
                'y1',
                'x2',
                'y2',
                'cx',
                'cy',
                'r',
                'rx',
                'ry',
                'stroke-width',
                'stroke-dashoffset',
                'font-size',
                'letter-spacing',
            ].includes(name)
        ) {
            if (!SVG_NUMBER_RE.test(value)) {
                return null;
            }
        }
        result[SVG_ATTRIBUTE_CANONICAL[name] || name] = value;
    }

    // Only these tags need to expose their tag name, but the parameter keeps
    // the validator ready for future element-specific checks.
    void tagName;
    return result;
}

function serializeSvgNode(node: SvgNode): string {
    if (node.type === 'text') {
        return escapeXml(node.value);
    }
    const attributes = Object.entries(node.attribs)
        .map(([name, value]) => ` ${name}="${escapeXml(value)}"`)
        .join('');
    return `<${node.name}${attributes}>${node.children.map(serializeSvgNode).join('')}</${node.name}>`;
}

function sanitizeSvg(source: string): string | null {
    if (Buffer.byteLength(source, 'utf8') > SVG_MAX_SOURCE_BYTES) {
        return null;
    }

    const normalizedSource = source.replace(/^\s*<\?xml[\s\S]*?\?>/i, '');
    // Do not let the parser see DTD/entity declarations or other processing
    // instructions: they are not needed for icons and are a common attack vector.
    if (/<!DOCTYPE|<!ENTITY|<\?/i.test(normalizedSource)) {
        return null;
    }

    let invalid = false;
    let nodeCount = 0;
    const root: SvgTagNode = {type: 'tag', name: '#root', attribs: {}, children: []};
    const stack: SvgTagNode[] = [root];

    const parser = new Parser(
        {
            onopentag(name, attributes) {
                if (invalid) {
                    return;
                }
                const canonicalName = SVG_ELEMENT_CANONICAL[name.toLowerCase()];
                if (
                    stack.length > SVG_MAX_DEPTH ||
                    !canonicalName ||
                    !SVG_ELEMENTS.has(name.toLowerCase())
                ) {
                    invalid = true;
                    return;
                }
                nodeCount += 1;
                if (nodeCount > SVG_MAX_NODES) {
                    invalid = true;
                    return;
                }
                const isRoot = stack.length === 1;
                if (isRoot && canonicalName !== 'svg') {
                    invalid = true;
                    return;
                }
                const attribs = sanitizeSvgAttributes(canonicalName, attributes, isRoot);
                if (!attribs) {
                    invalid = true;
                    return;
                }
                const parent = stack[stack.length - 1];
                const node: SvgTagNode = {
                    type: 'tag',
                    name: canonicalName,
                    attribs,
                    children: [],
                };
                parent.children.push(node);
                stack.push(node);
            },
            ontext(text) {
                if (invalid || !text) {
                    return;
                }
                const parent = stack[stack.length - 1];
                const parentName = parent.type === 'tag' ? parent.name : '';
                if (!text.trim()) {
                    return;
                }
                if (!['text', 'tspan', 'title', 'desc'].includes(parentName)) {
                    invalid = true;
                    return;
                }
                parent.children.push({type: 'text', value: text});
            },
            onclosetag() {
                if (!invalid && stack.length > 1) {
                    stack.pop();
                }
            },
            oncomment() {
                // Comments are intentionally dropped.
            },
            onprocessinginstruction() {
                invalid = true;
            },
        },
        {
            xmlMode: true,
            decodeEntities: true,
            lowerCaseTags: false,
            lowerCaseAttributeNames: false,
            recognizeSelfClosing: true,
        },
    );

    try {
        parser.write(normalizedSource);
        parser.end();
    } catch (error) {
        return null;
    }

    if (invalid || stack.length !== 1) {
        return null;
    }

    const rootTags = root.children.filter(
        (node): node is Extract<SvgNode, {type: 'tag'}> => node.type === 'tag',
    );
    if (rootTags.length !== 1 || rootTags[0].name !== 'svg') {
        return null;
    }

    const svg = rootTags[0];
    if (!svg.attribs.xmlns) {
        svg.attribs.xmlns = 'http://www.w3.org/2000/svg';
    }

    const width = Number.parseFloat(svg.attribs.width || '');
    const height = Number.parseFloat(svg.attribs.height || '');
    const viewBox = (svg.attribs.viewBox || '').split(/\s+/).map(Number);
    const boxWidth = Number.isFinite(viewBox[2]) ? viewBox[2] : 0;
    const boxHeight = Number.isFinite(viewBox[3]) ? viewBox[3] : 0;
    if (
        (Number.isFinite(width) && (width < 1 || width > MAX_ICON_SIDE)) ||
        (Number.isFinite(height) && (height < 1 || height > MAX_ICON_SIDE)) ||
        (boxWidth > MAX_ICON_SIDE || boxHeight > MAX_ICON_SIDE)
    ) {
        return null;
    }

    const result = serializeSvgNode(svg);
    return Buffer.byteLength(result, 'utf8') > MAX_ICON_BYTES ? null : result;
}

function sanitizeIconDataUrl(value: unknown): string | null {
    if (typeof value !== 'string' || value.length > 600000) {
        return null;
    }
    const match = IMAGE_DATA_URL_RE.exec(value);
    if (!match) {
        return null;
    }
    const mime = match[1].toLowerCase();
    const base64 = match[2].replace(/\s+/g, '');
    if (!base64 || base64.length % 4 !== 0 || !/^[a-z0-9+/]+={0,2}$/i.test(base64)) {
        return null;
    }

    let buffer: Buffer;
    try {
        buffer = Buffer.from(base64, 'base64');
    } catch (error) {
        return null;
    }
    if (!buffer.length || buffer.length > MAX_ICON_BYTES) {
        return null;
    }

    if (mime === 'svg+xml') {
        const sanitizedSvg = sanitizeSvg(buffer.toString('utf8'));
        if (!sanitizedSvg) {
            return null;
        }
        return `data:image/svg+xml;base64,${Buffer.from(sanitizedSvg).toString('base64')}`;
    }

    let dimensions: {width: number; height: number} | null = null;
    if (mime === 'png') {
        dimensions = getPngSize(buffer);
    } else if (mime === 'jpeg') {
        dimensions = getJpegSize(buffer);
    } else if (mime === 'webp') {
        dimensions = getWebpSize(buffer);
    }

    if (
        !dimensions ||
        dimensions.width < 1 ||
        dimensions.height < 1 ||
        dimensions.width > MAX_ICON_SIDE ||
        dimensions.height > MAX_ICON_SIDE
    ) {
        return null;
    }

    return `data:image/${mime};base64,${buffer.toString('base64')}`;
}

function sanitizePalette(
    paletteInput: unknown,
    forcedBase?: 'light' | 'dark',
): ThemePalette | null {
    if (!paletteInput || typeof paletteInput !== 'object') {
        return null;
    }
    const palette = paletteInput as Record<string, unknown>;
    const sanitizedPalette: ThemePalette = {};
    THEME_COLOR_KEYS.forEach((key) => {
        const value = palette[key];
        sanitizedPalette[key] = typeof value === 'string' && COLOR_RE.test(value) ? value : '#000000';
    });
    sanitizedPalette.base =
        forcedBase || (palette.base === 'light' ? 'light' : 'dark');
    sanitizedPalette.radius = Math.max(0, Math.min(24, Number(palette.radius) || 0));
    sanitizedPalette.font = [
        'inter',
        'merriweather',
        'titillium',
        'manrope',
        'system',
        'serif',
        'mono',
        'custom',
    ].includes(String(palette.font))
        ? String(palette.font)
        : 'inter';

    const fontStack = (value: unknown) =>
        typeof value === 'string' && value.length <= 300 && /^[a-zA-Z0-9\s,'"\-_.()]*$/.test(value)
            ? value
            : undefined;
    sanitizedPalette.fontSans = fontStack(palette.fontSans);
    sanitizedPalette.fontMono = fontStack(palette.fontMono);

    if (palette.icon !== undefined && palette.icon !== null) {
        const icon = sanitizeIconDataUrl(palette.icon);
        if (!icon) {
            return null;
        }
        sanitizedPalette.icon = icon;
    }
    if (
        typeof palette.iconPreset === 'string' &&
        /^[a-z0-9-]{1,32}$/.test(palette.iconPreset)
    ) {
        sanitizedPalette.iconPreset = palette.iconPreset;
    }

    if (palette.cssVars && typeof palette.cssVars === 'object') {
        const source = palette.cssVars as Record<string, unknown>;
        const vars: Record<string, string> = {};
        let totalLength = 0;
        Object.keys(source)
            .slice(0, 900)
            .forEach((key) => {
                const value = source[key];
                if (
                    /^--(g|gil)-[a-z0-9-]+$/.test(key) &&
                    typeof value === 'string' &&
                    value.length <= 400 &&
                    !/[;{}<>\n\r\\]/.test(value) &&
                    !/(?:url|expression|javascript|@import|<\/?style)/i.test(value)
                ) {
                    totalLength += key.length + value.length;
                    if (totalLength <= 250000) {
                        vars[key] = value;
                    }
                }
            });
        if (Object.keys(vars).length) {
            sanitizedPalette.cssVars = vars;
        }
    }

    return sanitizedPalette;
}

function sanitizeTheme(input: unknown): StoredTheme | null {
    if (!input || typeof input !== 'object') {
        return null;
    }
    const theme = input as Record<string, unknown>;
    const name = typeof theme.name === 'string' ? theme.name.trim().slice(0, 120) : '';
    if (!name) {
        return null;
    }
    const palette = sanitizePalette(theme.palette);
    if (!palette) {
        return null;
    }

    let variants: StoredTheme['variants'];
    if (theme.variants && typeof theme.variants === 'object') {
        const source = theme.variants as Record<string, unknown>;
        const light = sanitizePalette(source.light, 'light');
        const dark = sanitizePalette(source.dark, 'dark');
        if (light || dark) {
            variants = {};
            if (light) {
                variants.light = light;
            }
            if (dark) {
                variants.dark = dark;
            }
        }
    }

    const requestedId = typeof theme.id === 'string' ? theme.id : '';
    return {
        id: SAFE_ID_RE.test(requestedId) ? requestedId : makeId(),
        name,
        description:
            typeof theme.description === 'string' ? theme.description.slice(0, 240) : undefined,
        palette,
        variants,
        createdAt: typeof theme.createdAt === 'number' ? theme.createdAt : Date.now(),
        updatedAt: Date.now(),
    };
}

function sendError(res: Response, status: number, message: string) {
    res.status(status).send({error: message});
}

type AuthUser = {userId?: string; roles?: string[]};

function getAuthUser(req: Request): AuthUser | undefined {
    try {
        const context = req.originalContext as unknown as {get: (key: string) => unknown};
        return context.get('user') as AuthUser | undefined;
    } catch (error) {
        return undefined;
    }
}

function isAuthEnabled(): boolean {
    return process.env.AUTH_ENABLED !== 'false';
}

function isAdmin(req: Request): boolean {
    const user = getAuthUser(req);
    return Boolean(user?.roles?.includes('datalens.admin'));
}

function requireAdmin(req: Request, res: Response): boolean {
    if (!isAuthEnabled() || isAdmin(req)) {
        return true;
    }
    sendError(res, 403, 'Admin role is required');
    return false;
}

export const themesController = {
    get: async (_req: Request, res: Response) => {
        try {
            res.status(200).send(readState());
        } catch (error) {
            storageError(res, error);
        }
    },

    create: async (req: Request, res: Response) => {
        if (!requireAdmin(req, res)) {
            return;
        }
        if (rejectOversizedRequest(req, res)) {
            return;
        }
        const theme = sanitizeTheme(req.body?.theme);
        if (!theme) {
            sendError(res, 400, 'Invalid theme');
            return;
        }
        if (BUILTIN_THEME_IDS.includes(theme.id)) {
            sendError(res, 400, 'Built-in theme IDs are reserved');
            return;
        }
        try {
            const saved = await mutateState((state) => {
                const existingIndex = state.themes.findIndex((item) => item.id === theme.id);
                if (existingIndex >= 0) {
                    state.themes[existingIndex] = {
                        ...theme,
                        createdAt: state.themes[existingIndex].createdAt || theme.createdAt,
                    };
                } else {
                    if (state.themes.length >= MAX_THEMES) {
                        throw new ThemeRequestError(
                            400,
                            `At most ${MAX_THEMES} themes are allowed`,
                        );
                    }
                    state.themes.push(theme);
                }
                return theme;
            });
            res.status(200).send(saved);
        } catch (error) {
            storageError(res, error);
        }
    },

    update: async (req: Request, res: Response) => {
        if (!requireAdmin(req, res)) {
            return;
        }
        if (rejectOversizedRequest(req, res)) {
            return;
        }
        const id = req.params.id;
        if (!SAFE_ID_RE.test(id)) {
            sendError(res, 400, 'Invalid theme id');
            return;
        }
        const theme = sanitizeTheme({...req.body?.theme, id});
        if (!theme) {
            sendError(res, 400, 'Invalid theme');
            return;
        }
        if (theme.id !== id) {
            sendError(res, 400, 'Invalid theme id');
            return;
        }
        try {
            const saved = await mutateState((state) => {
                const index = state.themes.findIndex((item) => item.id === id);
                if (index < 0) {
                    throw new ThemeRequestError(404, 'Theme not found');
                }
                theme.createdAt = state.themes[index].createdAt;
                state.themes[index] = theme;
                return theme;
            });
            res.status(200).send(saved);
        } catch (error) {
            storageError(res, error);
        }
    },

    remove: async (req: Request, res: Response) => {
        if (!requireAdmin(req, res)) {
            return;
        }
        const id = req.params.id;
        if (!SAFE_ID_RE.test(id)) {
            sendError(res, 400, 'Invalid theme id');
            return;
        }
        try {
            const state = await mutateState((nextState) => {
                if (GALLERY_THEME_IDS.includes(id)) {
                    throw new ThemeRequestError(403, 'Base themes cannot be deleted');
                }
                const before = nextState.themes.length;
                nextState.themes = nextState.themes.filter((item) => item.id !== id);
                if (nextState.themes.length === before) {
                    throw new ThemeRequestError(
                        404,
                        'Theme not found or cannot be deleted',
                    );
                }
                if (nextState.activeId === id) {
                    nextState.activeId = null;
                }
                Object.keys(nextState.assignments).forEach((userId) => {
                    if (nextState.assignments[userId] === id) {
                        nextState.assignments[userId] = null;
                    }
                });
                return nextState;
            });
            res.status(200).send(state);
        } catch (error) {
            storageError(res, error);
        }
    },

    setActive: async (req: Request, res: Response) => {
        if (!requireAdmin(req, res)) {
            return;
        }
        if (rejectOversizedRequest(req, res)) {
            return;
        }
        const id = req.body?.id;
        if (id !== null && id !== undefined) {
            if (typeof id !== 'string' || !SAFE_ID_RE.test(id)) {
                sendError(res, 400, 'Unknown theme');
                return;
            }
        }
        try {
            const state = await mutateState((nextState) => {
                if (id !== null && id !== undefined) {
                    const isBuiltin = BUILTIN_THEME_IDS.includes(id);
                    if (
                        !isBuiltin &&
                        !nextState.themes.some((theme) => theme.id === id)
                    ) {
                        throw new ThemeRequestError(400, 'Unknown theme');
                    }
                    nextState.activeId = id;
                } else {
                    nextState.activeId = null;
                }
                return nextState;
            });
            res.status(200).send(state);
        } catch (error) {
            storageError(res, error);
        }
    },

    assign: async (req: Request, res: Response) => {
        if (!requireAdmin(req, res)) {
            return;
        }
        if (rejectOversizedRequest(req, res)) {
            return;
        }
        const userId = req.body?.userId;
        const themeId = req.body?.themeId ?? null;
        if (
            typeof userId !== 'string' ||
            !userId ||
            userId.length > 128 ||
            /\s/.test(userId) ||
            ['__proto__', 'prototype', 'constructor'].includes(userId)
        ) {
            sendError(res, 400, 'userId is required');
            return;
        }
        if (
            themeId !== null &&
            (typeof themeId !== 'string' || !SAFE_ID_RE.test(themeId))
        ) {
            sendError(res, 400, 'themeId must be a valid theme id or null');
            return;
        }
        try {
            const state = await mutateState((nextState) => {
                if (
                    themeId !== null &&
                    !BUILTIN_THEME_IDS.includes(themeId) &&
                    !nextState.themes.some((theme) => theme.id === themeId)
                ) {
                    throw new ThemeRequestError(400, 'Unknown theme');
                }
                const isNewAssignment = !(userId in nextState.assignments);
                if (
                    isNewAssignment &&
                    Object.keys(nextState.assignments).length >= MAX_ASSIGNMENTS
                ) {
                    throw new ThemeRequestError(400, 'Too many theme assignments');
                }
                nextState.assignments[userId] = themeId;
                return nextState;
            });
            res.status(200).send(state);
        } catch (error) {
            storageError(res, error);
        }
    },
};
