import React from 'react';

import {TrashBin} from '@gravity-ui/icons';
import {
    Button,
    Dialog,
    Icon,
    SegmentedRadioGroup,
    TextInput,
} from '@gravity-ui/uikit';
import block from 'bem-cn-lite';

import {exportThemeCss, exportThemeJson} from './themeExport';
import type {ThemeTexts} from './themeI18n';
import type {DLTheme, ThemeBase, ThemeFont, ThemePalette, ThemeVariants} from './themeModel';
import {
    FONT_STACKS_MAP,
    ensureFontsLoaded,
    getIconPresets,
    countImportedVars,
    getPresetIconDataUrl,
    getThemeIcon,
    getThemeVariants,
    normalizeHex,
    parseColor,
} from './themeModel';
import ThemePreview from './ThemePreview';

import './ThemeEditorDialog.scss';

const b = block('dl-theme-editor');

type EditorTab = 'preview' | 'colors' | 'fonts' | 'corners' | 'misc';

const BRAND_PRESETS = ['#017BFE', '#CBFF5C', '#2E5339', '#6B8FCB', '#FFC56C', '#FF6A6A'];

const SANS_PRESETS: {id: ThemeFont; label: string; stack: string}[] = [
    {id: 'inter', label: 'Inter', stack: FONT_STACKS_MAP.inter},
    {id: 'merriweather', label: 'Merriweather', stack: FONT_STACKS_MAP.merriweather},
    {id: 'titillium', label: 'Titillium Web', stack: FONT_STACKS_MAP.titillium},
    {id: 'manrope', label: 'Manrope', stack: FONT_STACKS_MAP.manrope},
    {id: 'system', label: 'System', stack: FONT_STACKS_MAP.system},
];

const MONO_PRESETS: {id: string; label: string; stack: string}[] = [
    {
        id: 'roboto',
        label: 'Roboto Mono',
        stack: "'Roboto Mono', Monaco, Consolas, 'Liberation Mono', monospace",
    },
    {
        id: 'ubuntu',
        label: 'Ubuntu Mono',
        stack: "'Ubuntu Mono', 'Roboto Mono', Monaco, monospace",
    },
    {
        id: 'ibm',
        label: 'IBM Plex Mono',
        stack: "'IBM Plex Mono', 'Roboto Mono', Monaco, monospace",
    },
    {
        id: 'system',
        label: 'System mono',
        stack: "'SFMono-Regular', Consolas, 'Liberation Mono', monospace",
    },
];

type ColorFieldProps = {
    label: string;
    value: string;
    onChange: (value: string) => void;
};

const ColorField = ({label, value, onChange}: ColorFieldProps) => {
    const [text, setText] = React.useState(value);

    React.useEffect(() => {
        setText(value);
    }, [value]);

    const commit = (next: string) => {
        setText(next);
        if (parseColor(next)) {
            onChange(normalizeHex(next, value));
        }
    };

    return (
        <div className={b('color-field')}>
            <span className={b('color-label')}>{label}</span>
            <div className={b('color-control')}>
                <label className={b('swatch')} style={{background: value}}>
                    <input
                        type="color"
                        value={parseColor(value) ? value : '#000000'}
                        onChange={(event) => commit(event.target.value)}
                    />
                </label>
                <TextInput
                    value={text}
                    onUpdate={commit}
                    onBlur={() => setText(normalizeHex(text, value))}
                    size="s"
                    className={b('color-input')}
                />
            </div>
        </div>
    );
};

const PresetCard = ({
    selected,
    onClick,
    children,
    className,
}: {
    selected: boolean;
    onClick: () => void;
    children: React.ReactNode;
    className?: string;
}) => (
    <button
        type="button"
        className={b('preset-card', {selected}, className)}
        onClick={onClick}
    >
        {children}
        {selected ? <span className={b('preset-check')}>✓</span> : null}
    </button>
);

type ThemeEditorDialogProps = {
    theme: DLTheme;
    isNew: boolean;
    isCopyOfBuiltin?: boolean;
    texts: ThemeTexts;
    onClose: () => void;
    onSave: (theme: DLTheme) => Promise<void> | void;
    onApply: (theme: DLTheme) => Promise<void> | void;
    onDelete?: (theme: DLTheme) => void;
    saving?: boolean;
};

export const ThemeEditorDialog = ({
    theme,
    isNew,
    isCopyOfBuiltin,
    texts,
    onClose,
    onSave,
    onApply,
    onDelete,
    saving,
}: ThemeEditorDialogProps) => {
    const [name, setName] = React.useState(theme.name);
    const [variants, setVariants] = React.useState<ThemeVariants>(() => getThemeVariants(theme));
    const [base, setBase] = React.useState<ThemeBase>(theme.palette.base);
    const [tab, setTab] = React.useState<EditorTab>('colors');
    const [mode, setMode] = React.useState<'basic' | 'advanced'>('basic');
    const [iconError, setIconError] = React.useState('');
    const fileRef = React.useRef<HTMLInputElement>(null);

    React.useEffect(() => {
        setName(theme.name);
        setVariants(getThemeVariants(theme));
        setBase(theme.palette.base);
    }, [theme]);

    const palette = variants[base];

    React.useEffect(() => {
        ensureFontsLoaded(palette);
    }, [palette.font, palette.fontSans, palette.fontMono]);

    const brandingKeys: (keyof ThemePalette)[] = [
        'brand',
        'radius',
        'font',
        'fontSans',
        'fontMono',
        'icon',
        'iconPreset',
    ];

    const update = <K extends keyof ThemePalette>(key: K, value: ThemePalette[K]) => {
        setVariants((current) => {
            if (brandingKeys.includes(key)) {
                return {
                    light: {...current.light, [key]: value},
                    dark: {...current.dark, [key]: value},
                };
            }
            return {
                ...current,
                [base]: {...current[base], [key]: value, base},
            };
        });
    };

    const currentTheme: DLTheme = React.useMemo(
        () => ({
            ...theme,
            name: name.trim() || theme.name,
            palette: variants[base],
            variants,
        }),
        [theme, name, variants, base],
    );

    const isValid = name.trim().length > 0;
    const icon = getThemeIcon(palette);
    const importedCount = countImportedVars(palette);
    const activeMonoStack = palette.fontMono || FONT_STACKS_MAP.mono;
    const isCustomFont = palette.font === 'custom';

    const handleIconUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        setIconError('');
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }
        if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) {
            setIconError(texts.icon_invalid);
            return;
        }
        if (file.size > 200 * 1024) {
            setIconError(texts.icon_too_large);
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const result = String(reader.result || '');
            if (!result.startsWith('data:image/')) {
                setIconError(texts.icon_invalid);
                return;
            }
            setVariants((current) => ({
                light: {...current.light, icon: result, iconPreset: undefined},
                dark: {...current.dark, icon: result, iconPreset: undefined},
            }));
        };
        reader.readAsDataURL(file);
        event.target.value = '';
    };

    const renderColors = () => (
        <div className={b('tab-content')}>
            <div className={b('colors-head')}>
                <div className={b('section-title')}>{texts.colors}</div>
                <SegmentedRadioGroup
                    value={mode}
                    onUpdate={(value) => setMode(value as 'basic' | 'advanced')}
                    size="s"
                >
                    <SegmentedRadioGroup.Option value="basic">
                        {texts.mode_basic}
                    </SegmentedRadioGroup.Option>
                    <SegmentedRadioGroup.Option value="advanced">
                        {texts.mode_advanced}
                    </SegmentedRadioGroup.Option>
                </SegmentedRadioGroup>
            </div>
            {mode === 'basic' ? (
                <React.Fragment>
                    <div className={b('section-title')}>{texts.brand_presets}</div>
                    <div className={b('brand-presets')}>
                        {BRAND_PRESETS.map((color) => (
                            <button
                                key={color}
                                type="button"
                                className={b('brand-swatch', {
                                    selected: palette.brand.toUpperCase() === color.toUpperCase(),
                                })}
                                style={{background: color}}
                                title={color === '#017BFE' ? 'DataLens' : color}
                                onClick={() => update('brand', color)}
                            />
                        ))}
                        <ColorField
                            label=""
                            value={palette.brand}
                            onChange={(value) => update('brand', value)}
                        />
                    </div>
                </React.Fragment>
            ) : null}

            <div className={b('colors')}>
                <ColorField
                    label={texts.color_background}
                    value={palette.background}
                    onChange={(value) => update('background', value)}
                />
                <ColorField
                    label={texts.color_brand}
                    value={palette.brand}
                    onChange={(value) => update('brand', value)}
                />
                <ColorField
                    label={texts.color_text}
                    value={palette.text}
                    onChange={(value) => update('text', value)}
                />
                {mode === 'advanced' ? (
                    <React.Fragment>
                        <ColorField
                            label={texts.color_surface}
                            value={palette.surface}
                            onChange={(value) => update('surface', value)}
                        />
                        <ColorField
                            label={texts.color_elevated}
                            value={palette.elevated}
                            onChange={(value) => update('elevated', value)}
                        />
                        <ColorField
                            label={texts.color_text_secondary}
                            value={palette.textSecondary}
                            onChange={(value) => update('textSecondary', value)}
                        />
                        <ColorField
                            label={texts.color_border}
                            value={palette.border}
                            onChange={(value) => update('border', value)}
                        />
                        <ColorField
                            label={texts.color_positive}
                            value={palette.positive}
                            onChange={(value) => update('positive', value)}
                        />
                        <ColorField
                            label={texts.color_warning}
                            value={palette.warning}
                            onChange={(value) => update('warning', value)}
                        />
                        <ColorField
                            label={texts.color_danger}
                            value={palette.danger}
                            onChange={(value) => update('danger', value)}
                        />
                        <ColorField
                            label={texts.color_info}
                            value={palette.info}
                            onChange={(value) => update('info', value)}
                        />
                    </React.Fragment>
                ) : (
                    <React.Fragment>
                        <ColorField
                            label={texts.color_surface}
                            value={palette.surface}
                            onChange={(value) => update('surface', value)}
                        />
                        <ColorField
                            label={texts.color_text_secondary}
                            value={palette.textSecondary}
                            onChange={(value) => update('textSecondary', value)}
                        />
                        <ColorField
                            label={texts.color_border}
                            value={palette.border}
                            onChange={(value) => update('border', value)}
                        />
                    </React.Fragment>
                )}
            </div>
        </div>
    );

    const renderFonts = () => (
        <div className={b('tab-content')}>
            <div className={b('section-title')}>{texts.sans_font}</div>
            <div className={b('preset-grid')}>
                {SANS_PRESETS.map((preset) => (
                    <PresetCard
                        key={preset.id}
                        selected={palette.font === preset.id}
                        onClick={() => {
                            update('font', preset.id);
                            update('fontSans', undefined);
                        }}
                        className={b('font-card')}
                    >
                        <span style={{fontFamily: preset.stack}}>{preset.label}</span>
                    </PresetCard>
                ))}
                <PresetCard
                    selected={isCustomFont}
                    onClick={() => update('font', 'custom')}
                    className={b('font-card')}
                >
                    <span>{texts.font_custom}</span>
                </PresetCard>
            </div>
            {isCustomFont ? (
                <div className={b('field')}>
                    <span className={b('label')}>{texts.font_custom_hint}</span>
                    <TextInput
                        value={palette.fontSans || ''}
                        onUpdate={(value) => update('fontSans', value)}
                        placeholder='"Manrope", sans-serif'
                    />
                </div>
            ) : null}

            <div className={b('section-title')}>{texts.mono_font}</div>
            <div className={b('preset-grid')}>
                {MONO_PRESETS.map((preset) => (
                    <PresetCard
                        key={preset.id}
                        selected={activeMonoStack === preset.stack}
                        onClick={() => update('fontMono', preset.stack)}
                        className={b('font-card', {mono: true})}
                    >
                        <span style={{fontFamily: preset.stack}}>{preset.label}</span>
                    </PresetCard>
                ))}
            </div>
            <div className={b('field')}>
                <span className={b('label')}>{texts.font_custom_hint}</span>
                <TextInput
                    value={palette.fontMono || ''}
                    onUpdate={(value) => update('fontMono', value)}
                    placeholder="'Roboto Mono', monospace"
                />
            </div>
        </div>
    );

    const radiusPreset = palette.radius === 6 ? 'standard' : palette.radius === 12 ? 'round' : palette.radius === 0 ? 'none' : 'custom';

    const renderCorners = () => (
        <div className={b('tab-content')}>
            <div className={b('section-title')}>{texts.radius}</div>
            <div className={b('preset-grid', {corners: true})}>
                <PresetCard
                    selected={radiusPreset === 'standard'}
                    onClick={() => update('radius', 6)}
                    className={b('corner-card')}
                >
                    <span className={b('corner-demo')} style={{borderRadius: 6}}>
                        {texts.corners_standard}
                    </span>
                </PresetCard>
                <PresetCard
                    selected={radiusPreset === 'round'}
                    onClick={() => update('radius', 12)}
                    className={b('corner-card')}
                >
                    <span className={b('corner-demo')} style={{borderRadius: 12}}>
                        {texts.corners_round}
                    </span>
                </PresetCard>
                <PresetCard
                    selected={radiusPreset === 'none'}
                    onClick={() => update('radius', 0)}
                    className={b('corner-card')}
                >
                    <span className={b('corner-demo')} style={{borderRadius: 0}}>
                        {texts.corners_none}
                    </span>
                </PresetCard>
                <PresetCard
                    selected={radiusPreset === 'custom'}
                    onClick={() =>
                        update('radius', radiusPreset === 'custom' ? palette.radius : 10)
                    }
                    className={b('corner-card')}
                >
                    <span className={b('corner-demo')} style={{borderRadius: Math.min(18, palette.radius)}}>
                        {texts.corners_custom}
                    </span>
                </PresetCard>
            </div>
            <div className={b('field', {radius: true})}>
                <span className={b('label')}>
                    {texts.radius}: {palette.radius}px
                </span>
                <input
                    className={b('range')}
                    type="range"
                    min={0}
                    max={18}
                    step={1}
                    value={palette.radius}
                    onChange={(event) => update('radius', Number(event.target.value))}
                />
            </div>
        </div>
    );

    const renderMisc = () => (
        <div className={b('tab-content')}>
            <div className={b('section-title')}>{texts.icon_title}</div>
            <div className={b('description')}>{texts.icon_description}</div>
            <div className={b('icon-current')}>
                <span className={b('icon-preview')}>
                    {icon ? <img src={icon} alt="" /> : <span className={b('icon-empty')}>—</span>}
                </span>
                <div className={b('icon-actions')}>
                    <Button
                        view="normal"
                        size="m"
                        onClick={() => fileRef.current?.click()}
                    >
                        {texts.icon_upload}
                    </Button>
                    <Button
                        view="flat-danger"
                        size="m"
                        disabled={!icon}
                        onClick={() => {
                            update('icon', undefined);
                            update('iconPreset', undefined);
                        }}
                    >
                        {texts.icon_remove}
                    </Button>
                </div>
                <input
                    ref={fileRef}
                    className={b('file-input')}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                    onChange={handleIconUpload}
                />
            </div>
            {iconError ? <div className={b('error')}>{iconError}</div> : null}

            <div className={b('label')}>{texts.icon_presets}</div>
            <div className={b('icon-grid')}>
                {getIconPresets().map((preset) => (
                    <button
                        key={preset.id}
                        type="button"
                        className={b('icon-preset', {
                            selected: palette.iconPreset === preset.id && !palette.icon,
                        })}
                        title={preset.label}
                        onClick={() => {
                            update('iconPreset', preset.id);
                            update('icon', undefined);
                        }}
                    >
                        <img src={getPresetIconDataUrl(preset.id, palette.brand)} alt="" />
                    </button>
                ))}
            </div>

            <div className={b('section-title')}>{texts.original_title}</div>
            <div className={b('export-row')}>
                <Button view="normal" size="m" onClick={() => update('brand', '#017BFE')}>
                    {texts.original_color}
                </Button>
                <Button
                    view="normal"
                    size="m"
                    onClick={() => {
                        update('iconPreset', 'datalens');
                        update('icon', undefined);
                    }}
                >
                    {texts.original_icon}
                </Button>
            </div>

            <div className={b('section-title')}>{texts.export_title}</div>
            <div className={b('export-row')}>
                <Button view="normal" size="m" onClick={() => exportThemeJson(currentTheme)}>
                    {texts.export_json}
                </Button>
                <Button view="normal" size="m" onClick={() => exportThemeCss(currentTheme)}>
                    {texts.export_css}
                </Button>
            </div>

            {importedCount ? (
                <details className={b('vars')}>
                    <summary className={b('vars-summary')}>
                        {texts.imported_params}: {importedCount}
                    </summary>
                    <div className={b('vars-list')}>
                        {Object.entries(palette.cssVars || {}).map(([key, value]) => (
                            <div key={key} className={b('vars-row')}>
                                <code>{key}</code>
                                <span>{value}</span>
                            </div>
                        ))}
                    </div>
                </details>
            ) : null}
        </div>
    );

    const tabContent =
        tab === 'preview'
            ? null
            : tab === 'colors'
              ? renderColors()
              : tab === 'fonts'
                ? renderFonts()
                : tab === 'corners'
                  ? renderCorners()
                  : renderMisc();

    return (
        <Dialog
            open
            size="l"
            onClose={onClose}
            className={b('dialog')}
            onEscapeKeyDown={onClose}
        >
            <Dialog.Header caption={isNew ? texts.new_theme : texts.edit_theme} />
            <Dialog.Body className={b('body')}>
                {isCopyOfBuiltin ? (
                    <div className={b('copy-note')}>{texts.builtin_copy_hint}</div>
                ) : null}
                <div className={b('topbar')}>
                    <TextInput
                        className={b('name-input')}
                        autoFocus
                        value={name}
                        onUpdate={setName}
                        placeholder={texts.name_placeholder}
                        size="m"
                    />
                    <SegmentedRadioGroup
                        value={base}
                        onUpdate={(value) => setBase(value as ThemeBase)}
                        size="m"
                    >
                        <SegmentedRadioGroup.Option value="light">
                            {texts.base_light}
                        </SegmentedRadioGroup.Option>
                        <SegmentedRadioGroup.Option value="dark">
                            {texts.base_dark}
                        </SegmentedRadioGroup.Option>
                    </SegmentedRadioGroup>
                </div>

                <div className={b('tabs')}>
                    {(
                        [
                            ['preview', texts.tab_preview],
                            ['colors', texts.tab_colors],
                            ['fonts', texts.tab_fonts],
                            ['corners', texts.tab_corners],
                            ['misc', texts.tab_misc],
                        ] as [EditorTab, string][]
                    ).map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            className={b('tab', {active: tab === id})}
                            onClick={() => setTab(id)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className={b('content', {preview: tab === 'preview'})}>
                    {tab === 'preview' ? (
                        <ThemePreview palette={palette} name={currentTheme.name} texts={texts} />
                    ) : (
                        <React.Fragment>
                            <div className={b('panel')}>{tabContent}</div>
                            <div className={b('preview')}>
                                <div className={b('preview-title')}>{texts.preview}</div>
                                <ThemePreview
                                    palette={palette}
                                    name={currentTheme.name}
                                    texts={texts}
                                />
                            </div>
                        </React.Fragment>
                    )}
                </div>
            </Dialog.Body>
            <Dialog.Footer>
                <div className={b('footer')}>
                    {!isNew && onDelete ? (
                        <Button
                            view="outlined-danger"
                            size="l"
                            onClick={() => onDelete(currentTheme)}
                        >
                            <Icon data={TrashBin} size={16} />
                            {texts.delete}
                        </Button>
                    ) : (
                        <span />
                    )}
                    <div className={b('footer-actions')}>
                        <Button view="normal" size="l" onClick={onClose}>
                            {texts.cancel}
                        </Button>
                        <Button
                            view="action"
                            size="l"
                            onClick={() => onSave(currentTheme)}
                            disabled={!isValid || saving}
                            loading={saving}
                        >
                            {isNew ? texts.save_as : texts.save}
                        </Button>
                        <Button
                            view="action"
                            size="l"
                            onClick={() => onApply(currentTheme)}
                            disabled={!isValid || saving}
                            loading={saving}
                        >
                            {texts.apply}
                        </Button>
                    </div>
                </div>
            </Dialog.Footer>
        </Dialog>
    );
};

export default ThemeEditorDialog;
