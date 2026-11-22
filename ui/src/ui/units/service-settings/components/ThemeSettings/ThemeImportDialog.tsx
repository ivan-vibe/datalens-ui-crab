import React from 'react';

import {Button, Dialog, SegmentedRadioGroup} from '@gravity-ui/uikit';
import block from 'bem-cn-lite';

import type {ImportedTheme} from './gravityImport';
import {parseGravityTheme, suggestImportedName} from './gravityImport';
import type {ThemeTexts} from './themeI18n';
import type {ThemeBase} from './themeModel';

import './ThemeImportDialog.scss';

const b = block('dl-theme-import');

type ThemeImportDialogProps = {
    texts: ThemeTexts;
    defaultBase: ThemeBase;
    onClose: () => void;
    onImport: (theme: ImportedTheme, name: string) => Promise<void> | void;
};

export const ThemeImportDialog = ({
    texts,
    defaultBase,
    onClose,
    onImport,
}: ThemeImportDialogProps) => {
    const [raw, setRaw] = React.useState('');
    const [name, setName] = React.useState('');
    const [base, setBase] = React.useState<ThemeBase>(defaultBase);
    const [parsed, setParsed] = React.useState<ImportedTheme | null>(null);
    const [error, setError] = React.useState('');
    const [importing, setImporting] = React.useState(false);
    const nameTouched = React.useRef(false);
    const fileRef = React.useRef<HTMLInputElement>(null);

    const parse = React.useCallback(
        (input: string, nextBase: ThemeBase) => {
            const result = parseGravityTheme(input, nextBase);
            setParsed(result);
            setError(input.trim() && !result ? texts.import_error : '');
            if (result) {
                const suggested = suggestImportedName(result);
                if (!nameTouched.current) {
                    setName(suggested);
                }
            }
            return result;
        },
        [texts.import_error],
    );

    const handleRawChange = (value: string) => {
        setRaw(value);
        parse(value, base);
    };

    const handleFile = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }
        const reader = new FileReader();
        reader.onload = () => {
            const content = String(reader.result || '');
            setRaw(content);
            parse(content, base);
        };
        reader.readAsText(file);
        event.target.value = '';
    };

    const handleImport = async () => {
        if (!parsed) {
            return;
        }
        setImporting(true);
        try {
            await onImport(parsed, name.trim() || suggestImportedName(parsed));
        } finally {
            setImporting(false);
        }
    };

    return (
        <Dialog open size="m" onClose={onClose} onEscapeKeyDown={onClose} className={b('dialog')}>
            <Dialog.Header caption={texts.import_title} />
            <Dialog.Body className={b('body')}>
                <div className={b('description')}>
                    {texts.import_description}{' '}
                    <a href="https://gravity-ui.com/ru/themes" target="_blank" rel="noreferrer">
                        {texts.import_gallery_link}
                    </a>
                </div>
                <div className={b('toolbar')}>
                    <Button view="normal" size="m" onClick={() => fileRef.current?.click()}>
                        {texts.import_file}
                    </Button>
                    <input
                        ref={fileRef}
                        className={b('file-input')}
                        type="file"
                        accept=".json,.css,application/json,text/css"
                        onChange={handleFile}
                    />
                    <SegmentedRadioGroup
                        value={base}
                        onUpdate={(value) => {
                            const next = value as ThemeBase;
                            setBase(next);
                            parse(raw, next);
                        }}
                        size="m"
                    >
                        <SegmentedRadioGroup.Option value="light">
                            {texts.import_mode_light}
                        </SegmentedRadioGroup.Option>
                        <SegmentedRadioGroup.Option value="dark">
                            {texts.import_mode_dark}
                        </SegmentedRadioGroup.Option>
                    </SegmentedRadioGroup>
                </div>

                <textarea
                    className={b('textarea')}
                    value={raw}
                    onChange={(event) => handleRawChange(event.target.value)}
                    placeholder={texts.import_placeholder}
                    spellCheck={false}
                />

                {error ? <div className={b('error')}>{error}</div> : null}

                {parsed ? (
                    <div className={b('preview')}>
                        <div className={b('preview-row')}>
                            <span className={b('label')}>{texts.import_name}</span>
                            <input
                                className={b('name-input')}
                                value={name}
                                onChange={(event) => {
                                    nameTouched.current = true;
                                    setName(event.target.value);
                                }}
                                placeholder={texts.name_placeholder}
                            />
                        </div>
                        <div className={b('swatches')}>
                            {[
                                parsed.palette.background,
                                parsed.palette.surface,
                                parsed.palette.brand,
                                parsed.palette.positive,
                                parsed.palette.warning,
                                parsed.palette.danger,
                                parsed.palette.text,
                            ].map((color, index) => (
                                <span key={index} style={{background: color}} />
                            ))}
                        </div>
                        <div className={b('count')}>
                            {texts.imported_params}:{' '}
                            {Object.keys(parsed.palette.cssVars || {}).length}
                        </div>
                        {parsed.warnings.length ? (
                            <div className={b('warnings')}>
                                {texts.import_warnings}: {parsed.warnings.join('; ')}
                            </div>
                        ) : null}
                    </div>
                ) : null}
            </Dialog.Body>
            <Dialog.Footer
                onClickButtonCancel={onClose}
                textButtonCancel={texts.cancel}
                onClickButtonApply={handleImport}
                textButtonApply={texts.import_button}
                propsButtonApply={{disabled: !parsed || !name.trim(), loading: importing}}
            />
        </Dialog>
    );
};

export default ThemeImportDialog;
