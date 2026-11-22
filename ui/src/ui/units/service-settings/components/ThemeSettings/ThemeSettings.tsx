import React from 'react';

import {TrashBin} from '@gravity-ui/icons';
import {Button, Dialog, Icon} from '@gravity-ui/uikit';
import block from 'bem-cn-lite';
import {DL} from 'ui/constants';

import {getThemeTexts} from './themeI18n';
import ThemeEditorDialog from './ThemeEditorDialog';
import type {ImportedTheme} from './gravityImport';
import ThemeImportDialog from './ThemeImportDialog';
import ThemePreview from './ThemePreview';
import type {DLTheme} from './themeModel';
import {BUILTIN_THEMES, clonePalette, createThemeId, getThemeIcon, getThemeVariants} from './themeModel';
import {useThemeManager} from './useThemeManager';

import './ThemeSettings.scss';

const b = block('dl-theme-settings');

type ThemeSettingsProps = {
    mode?: 'general' | 'user';
};

export const ThemeSettings = ({mode = 'general'}: ThemeSettingsProps) => {
    const texts = React.useMemo(() => getThemeTexts(DL.USER_LANG), []);
    const manager = useThemeManager(texts);
    const {themes, activeTheme, userTheme, userAssignment} = manager;
    const [currentBase, setCurrentBase] = React.useState<'light' | 'dark'>(() =>
        document.body.classList.contains('g-root_theme_light') ? 'light' : 'dark',
    );

    React.useEffect(() => {
        const observer = new MutationObserver(() => {
            setCurrentBase(
                document.body.classList.contains('g-root_theme_light') ? 'light' : 'dark',
            );
        });
        observer.observe(document.body, {attributes: true, attributeFilter: ['class']});
        return () => observer.disconnect();
    }, []);
    const canManage = !DL.AUTH_ENABLED || Boolean(DL.IS_NATIVE_AUTH_ADMIN);

    const [editing, setEditing] = React.useState<
        {theme: DLTheme; isNew: boolean; copyOfBuiltin?: boolean} | undefined
    >();
    const [deleting, setDeleting] = React.useState<DLTheme | undefined>();
    const [importing, setImporting] = React.useState(false);
    const [saving, setSaving] = React.useState(false);

    const startCreate = React.useCallback(() => {
        const basePalette = (activeTheme || userTheme || BUILTIN_THEMES[0]).palette;
        setEditing({
            theme: {
                id: createThemeId(),
                name: '',
                palette: {
                    ...clonePalette(basePalette),
                    iconPreset: basePalette.iconPreset || 'rust-crab',
                },
            },
            isNew: true,
        });
    }, [activeTheme, userTheme]);

    const startEdit = React.useCallback((theme: DLTheme) => {
        if (theme.builtin) {
            setEditing({
                theme: {
                    ...theme,
                    id: createThemeId(),
                    name: '',
                    palette: clonePalette(theme.palette),
                    builtin: false,
                },
                isNew: true,
                copyOfBuiltin: true,
            });
            return;
        }
        setEditing({theme: {...theme, palette: clonePalette(theme.palette)}, isNew: false});
    }, []);

    const persist = React.useCallback(
        async (theme: DLTheme, isNew: boolean) => {
            setSaving(true);
            try {
                const saved = await manager.save(theme, isNew ? 'create' : 'update');
                return saved;
            } finally {
                setSaving(false);
            }
        },
        [manager],
    );

    const handleSave = React.useCallback(
        async (theme: DLTheme) => {
            if (!editing) {
                return;
            }
            const saved = await persist(theme, editing.isNew);
            if (saved) {
                setEditing(undefined);
            }
        },
        [editing, persist],
    );

    const handleApply = React.useCallback(
        async (theme: DLTheme) => {
            if (!editing) {
                return;
            }
            const changed =
                JSON.stringify(theme.palette) !== JSON.stringify(editing.theme.palette) ||
                theme.name !== editing.theme.name;

            if (editing.isNew || changed) {
                const saved = await persist(theme, editing.isNew);
                if (!saved) {
                    return;
                }
                await manager.apply(saved.id);
            } else {
                await manager.apply(theme.id);
            }
            setEditing(undefined);
        },
        [editing, manager, persist],
    );

    const handleImport = React.useCallback(
        async (imported: ImportedTheme, name: string) => {
            const saved = await manager.save(
                {
                    id: createThemeId(),
                    name,
                    palette: imported.palette,
                    variants: imported.variants,
                },
                'create',
            );
            setImporting(false);
            if (saved) {
                setEditing({theme: saved, isNew: false});
            }
        },
        [manager],
    );

    const handleDelete = React.useCallback(
        async (theme: DLTheme) => {
            await manager.remove(theme.id);
            setDeleting(undefined);
            setEditing(undefined);
        },
        [manager],
    );

    if (mode === 'user') {
        const selectedId = userAssignment || '__service';
        const effective = userTheme || activeTheme;
        return (
            <div className={b({user: true})} data-qa="dl-theme-user-settings">
                <div className={b('user-info')}>
                    <div className={b('title')}>{texts.user_title}</div>
                    <div className={b('description')}>{texts.user_description}</div>
                </div>
                <div className={b('user-controls')}>
                    {effective ? (
                        <ThemePreview
                            compact
                            palette={getThemeVariants(effective)[currentBase]}
                            name={effective.name}
                            texts={texts}
                            className={b('user-thumb')}
                        />
                    ) : null}
                    <div className={b('user-select')}>
                        <select
                            className={b('native-select')}
                            value={selectedId}
                            onChange={(event) => {
                                const value = event.target.value;
                                manager.assign(value === '__service' ? null : value);
                            }}
                        >
                            <option value="__service">{texts.user_follow_service}</option>
                            {themes.map((theme) => (
                                <option key={theme.id} value={theme.id}>
                                    {theme.name}
                                </option>
                            ))}
                        </select>
                        <span className={b('hint')}>
                            {userAssignment ? texts.user_applied : texts.user_follow_service_hint}
                        </span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className={b()} data-qa="dl-theme-settings">
            <div className={b('head')}>
                <div>
                    <div className={b('description')}>{texts.section_description}</div>
                    {activeTheme ? (
                        <div className={b('active')}>
                            {texts.active_theme}: <b>{activeTheme.name}</b>
                            {canManage ? (
                                <button
                                    type="button"
                                    className={b('reset-link')}
                                    onClick={() => manager.apply(null)}
                                >
                                    {texts.reset}
                                </button>
                            ) : null}
                        </div>
                    ) : null}
                </div>
                {canManage ? (
                    <div className={b('head-actions')}>
                        <Button view="normal" size="m" onClick={() => setImporting(true)}>
                            {texts.import_theme}
                        </Button>
                        <Button view="action" size="m" onClick={startCreate}>
                            + {texts.add_theme}
                        </Button>
                    </div>
                ) : (
                    <span className={b('readonly')}>{texts.admin_only}</span>
                )}
            </div>

            <div className={b('list')}>
                {themes.map((theme) => {
                    const isActive = activeTheme?.id === theme.id;
                    const palette = getThemeVariants(theme)[currentBase];
                    const icon = getThemeIcon(palette);
                    const swatches = [
                        palette.brand,
                        palette.positive,
                        palette.warning,
                        palette.danger,
                        palette.info,
                    ];
                    return (
                        <div
                            key={theme.id}
                            className={b('row', {active: isActive, readonly: !canManage})}
                            onClick={() => canManage && startEdit(theme)}
                        >
                            <span className={b('row-icon')}>
                                {icon ? (
                                    <img src={icon} alt="" />
                                ) : (
                                    <span
                                        className={b('row-icon-fill')}
                                        style={{background: palette.brand}}
                                    />
                                )}
                            </span>
                            <span className={b('row-name')}>
                                {theme.name}
                                {theme.gallery ? (
                                    <span className={b('row-meta')}>{texts.base_set}</span>
                                ) : null}
                            </span>
                            <span className={b('row-swatches')}>
                                {swatches.map((color) => (
                                    <span key={color} style={{background: color}} />
                                ))}
                            </span>
                            {isActive ? (
                                <span className={b('badge', {active: true})}>{texts.applied}</span>
                            ) : (
                                <span />
                            )}
                            <span
                                className={b('row-actions')}
                                onClick={(event) => event.stopPropagation()}
                            >
                                {canManage && !isActive ? (
                                    <Button
                                        view="normal"
                                        size="s"
                                        onClick={() => manager.apply(theme.id)}
                                    >
                                        {texts.apply}
                                    </Button>
                                ) : null}
                                {canManage && !theme.builtin ? (
                                    <Button
                                        view="flat-danger"
                                        size="s"
                                        onClick={() => setDeleting(theme)}
                                    >
                                        <Icon data={TrashBin} size={14} />
                                    </Button>
                                ) : null}
                            </span>
                        </div>
                    );
                })}
            </div>

            {importing ? (
                <ThemeImportDialog
                    texts={texts}
                    defaultBase={activeTheme?.palette.base || 'dark'}
                    onClose={() => setImporting(false)}
                    onImport={handleImport}
                />
            ) : null}

            {editing ? (
                <ThemeEditorDialog
                    theme={editing.theme}
                    isNew={editing.isNew}
                    isCopyOfBuiltin={editing.copyOfBuiltin}
                    texts={texts}
                    saving={saving}
                    onClose={() => setEditing(undefined)}
                    onSave={handleSave}
                    onApply={handleApply}
                    onDelete={(theme) => setDeleting(theme)}
                />
            ) : null}

            <Dialog
                open={Boolean(deleting)}
                size="s"
                onClose={() => setDeleting(undefined)}
                onEscapeKeyDown={() => setDeleting(undefined)}
            >
                <Dialog.Header caption={texts.delete_title} />
                <Dialog.Body>
                    <div className={b('delete-text')}>{texts.delete_message}</div>
                </Dialog.Body>
                <Dialog.Footer
                    onClickButtonCancel={() => setDeleting(undefined)}
                    textButtonCancel={texts.cancel}
                    onClickButtonApply={() => deleting && handleDelete(deleting)}
                    textButtonApply={texts.delete_confirm}
                    propsButtonApply={{view: 'action'}}
                />
            </Dialog>
        </div>
    );
};

export default ThemeSettings;
