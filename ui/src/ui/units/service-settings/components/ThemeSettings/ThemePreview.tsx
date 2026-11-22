import React from 'react';

import block from 'bem-cn-lite';

import type {ThemeTexts} from './themeI18n';
import type {ThemePalette} from './themeModel';
import {buildThemeVars, getThemeIcon} from './themeModel';

import './ThemePreview.scss';

const b = block('dl-theme-preview');

type ThemePreviewProps = {
    palette: ThemePalette;
    name?: string;
    texts: ThemeTexts;
    compact?: boolean;
    className?: string;
};

const GridIcon = () => (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
        <rect x="1.5" y="1.5" width="5" height="5" rx="1" stroke="currentColor" />
        <rect x="9.5" y="1.5" width="5" height="5" rx="1" stroke="currentColor" />
        <rect x="1.5" y="9.5" width="5" height="5" rx="1" stroke="currentColor" />
        <rect x="9.5" y="9.5" width="5" height="5" rx="1" stroke="currentColor" />
    </svg>
);

const SlidersIcon = () => (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none">
        <path d="M2 4h12M2 8h12M2 12h12" stroke="currentColor" strokeLinecap="round" />
        <circle cx="5" cy="4" r="1.6" fill="currentColor" />
        <circle cx="11" cy="8" r="1.6" fill="currentColor" />
        <circle cx="7" cy="12" r="1.6" fill="currentColor" />
    </svg>
);

const SettingsIcon = () => (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
        <circle cx="8" cy="8" r="2.4" stroke="currentColor" />
        <path
            d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"
            stroke="currentColor"
            strokeLinecap="round"
        />
    </svg>
);

const HelpIcon = () => (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
        <circle cx="8" cy="8" r="6.2" stroke="currentColor" />
        <path d="M6.4 6.2a1.7 1.7 0 1 1 2.6 1.4c-.5.4-1 .7-1 1.4" stroke="currentColor" strokeLinecap="round" />
        <circle cx="8" cy="11.2" r="0.8" fill="currentColor" />
    </svg>
);

const paletteColors = (palette: ThemePalette) => [
    palette.brand,
    palette.positive,
    palette.warning,
    palette.danger,
    palette.info,
    palette.textSecondary,
];

const DataViz = ({palette, texts}: {palette: ThemePalette; texts: ThemeTexts}) => {
    const bars = [46, 72, 58, 88, 64, 96];
    return (
        <div className={b('card', {chart: true})}>
            <div className={b('card-head')}>
                <div>
                    <div className={b('card-title')}>{texts.chart_title}</div>
                    <div className={b('card-subtitle')}>{texts.chart_subtitle}</div>
                </div>
                <span className={b('badge', {positive: true})}>+18%</span>
            </div>
            <div className={b('chart')}>
                {bars.map((height, index) => (
                    <div key={index} className={b('bar-track')}>
                        <div
                            className={b('bar')}
                            style={{
                                height: `${height}%`,
                                background:
                                    index === bars.length - 1
                                        ? `linear-gradient(180deg, ${palette.brand}, ${palette.brand}99)`
                                        : `linear-gradient(180deg, ${palette.info}dd, ${palette.info}66)`,
                            }}
                        />
                    </div>
                ))}
            </div>
            <div className={b('chart-legend')}>
                {paletteColors(palette)
                    .slice(0, 3)
                    .map((color, index) => (
                        <span key={index} className={b('legend-item')}>
                            <span className={b('legend-dot')} style={{background: color}} />
                            {texts.table_name}
                        </span>
                    ))}
            </div>
        </div>
    );
};

const Tables = ({texts}: {texts: ThemeTexts}) => (
    <div className={b('card')}>
        <div className={b('card-head')}>
            <div className={b('card-title')}>{texts.section_title}</div>
            <span className={b('badge')}>5</span>
        </div>
        <div className={b('table')}>
            <div className={b('table-row', {head: true})}>
                <span>{texts.table_name}</span>
                <span>{texts.table_value}</span>
            </div>
            {[72, 54, 91, 38].map((value, index) => (
                <div key={index} className={b('table-row')}>
                    <span>{texts.gradient_palettes}</span>
                    <span className={b('table-value')}>
                        <span className={b('mini-bar')} style={{width: `${value}%`}} />
                        {value}%
                    </span>
                </div>
            ))}
        </div>
    </div>
);

export const ThemePreview = ({palette, name, texts, compact, className}: ThemePreviewProps) => {
    const style = buildThemeVars(palette) as React.CSSProperties;
    const fontStack = style['--g-font-family-sans' as keyof React.CSSProperties];
    const rootStyle = {...style, fontFamily: fontStack} as React.CSSProperties;
    const icon = getThemeIcon(palette);

    if (compact) {
        return (
            <div className={b({compact: true}, className)} style={rootStyle}>
                <div className={b('thumb')}>
                    <div className={b('thumb-sidebar')}>
                        {icon ? (
                            <img className={b('thumb-icon')} src={icon} alt="" />
                        ) : (
                            <div className={b('thumb-dot')} style={{background: palette.brand}} />
                        )}
                        <div className={b('thumb-line')} />
                        <div className={b('thumb-line', {short: true})} />
                    </div>
                    <div className={b('thumb-main')}>
                        <div className={b('thumb-title')} style={{background: palette.text}} />
                        <div className={b('thumb-tabs')}>
                            <div className={b('thumb-tab', {active: true})} />
                            <div className={b('thumb-tab')} />
                        </div>
                        <div className={b('thumb-cards')}>
                            <div className={b('thumb-card')}>
                                <div className={b('thumb-line')} />
                                <div className={b('thumb-line', {short: true})} />
                                <div className={b('thumb-swatches')}>
                                    {paletteColors(palette).map((color, index) => (
                                        <span key={index} style={{background: color}} />
                                    ))}
                                </div>
                            </div>
                            <div className={b('thumb-chart')}>
                                {[38, 62, 48, 78, 58].map((height, index) => (
                                    <span
                                        key={index}
                                        style={{
                                            height: `${height}%`,
                                            background: index === 3 ? palette.brand : palette.info,
                                        }}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
                {name && <div className={b('thumb-caption')}>{name}</div>}
            </div>
        );
    }

    return (
        <div className={b(null, className)} style={rootStyle}>
            <div className={b('window')}>
                <div className={b('tabsbar')}>
                    <span className={b('traffic')} style={{background: '#ff5f57'}} />
                    <span className={b('traffic')} style={{background: '#febc2e'}} />
                    <span className={b('traffic')} style={{background: '#28c840'}} />
                    <div className={b('browser-tab', {active: true})}>
                        Настройки сервиса — DataLens
                    </div>
                    <div className={b('browser-tab')}>Gravity UI — Темы</div>
                </div>
                <div className={b('address')}>
                    <span className={b('address-dot')} />
                    <span className={b('address-text')}>127.0.0.1:8094/settings/general</span>
                </div>
                <div className={b('layout')}>
                    <aside className={b('sidebar')}>
                        <div className={b('logo')}>
                            <span className={b('logo-mark')}>
                                {icon ? (
                                    <img className={b('logo-icon')} src={icon} alt="" />
                                ) : (
                                    <>
                                        <span />
                                        <span />
                                    </>
                                )}
                            </span>
                            <span>
                                <span className={b('logo-name')}>Yandex DataLens</span>
                                <span className={b('logo-sub')}>OPEN SOURCE</span>
                            </span>
                        </div>
                        <div className={b('divider')} />
                        <div className={b('nav-item')}>
                            <GridIcon />
                            {texts.collections}
                        </div>
                        <div className={b('nav-item', {active: true})}>
                            <SlidersIcon />
                            {texts.service_settings}
                        </div>
                        <div className={b('sidebar-spacer')} />
                        <div className={b('nav-item')}>
                            <SettingsIcon />
                            Настройки
                        </div>
                        <div className={b('nav-item')}>
                            <HelpIcon />
                            Помощь
                        </div>
                        <div className={b('user')}>
                            <span className={b('avatar')} />
                            Аккаунт
                        </div>
                    </aside>
                    <main className={b('main')}>
                        <div className={b('main-head')}>
                            <span className={b('crumb')}>DataLens / {texts.service_settings}</span>
                            <span className={b('head-actions')}>
                                <span className={b('pill')}>RU</span>
                                <span className={b('avatar')} />
                            </span>
                        </div>
                        <div className={b('content')}>
                            <h3 className={b('title')}>{texts.service_settings}</h3>
                            <div className={b('tabs')}>
                                <span className={b('tab', {active: true})}>{texts.general}</span>
                                <span className={b('tab')}>{texts.users}</span>
                            </div>
                            <div className={b('section')}>
                                <div className={b('section-title')}>{texts.palettes}</div>
                                <div className={b('grid')}>
                                    <div className={b('card')}>
                                        <div className={b('card-title')}>
                                            {texts.gradient_palettes}
                                        </div>
                                        <div className={b('card-subtitle')}>
                                            Используются с числовыми показателями
                                        </div>
                                        <div className={b('gradient')}>
                                            {[0, 1, 2].map((index) => (
                                                <span
                                                    key={index}
                                                    style={{
                                                        background: `linear-gradient(90deg, ${
                                                            paletteColors(palette)[index]
                                                        }, ${paletteColors(palette)[index + 2]})`,
                                                    }}
                                                />
                                            ))}
                                        </div>
                                        <span className={b('button')}>+ {texts.add_palette}</span>
                                    </div>
                                    <div className={b('card')}>
                                        <div className={b('card-title')}>
                                            {texts.color_palettes}
                                        </div>
                                        <div className={b('card-subtitle')}>
                                            {texts.default_palette}
                                        </div>
                                        <div className={b('swatches')}>
                                            {Array.from({length: 20}).map((_, index) => (
                                                <span
                                                    key={index}
                                                    style={{
                                                        background:
                                                            paletteColors(palette)[index % 6],
                                                    }}
                                                />
                                            ))}
                                        </div>
                                        <span className={b('button')}>+ {texts.add_palette}</span>
                                    </div>
                                </div>
                                <div className={b('theme-cell')}>
                                    <div>
                                        <div className={b('card-title')}>
                                            {texts.section_title}
                                        </div>
                                        <div className={b('card-subtitle')}>
                                            {texts.section_description}
                                        </div>
                                    </div>
                                    <span className={b('theme-name')}>
                                        {name || texts.new_theme}
                                    </span>
                                    <span className={b('button', {accent: true})}>
                                        {texts.apply}
                                    </span>
                                </div>
                                <div className={b('grid')}>
                                    <DataViz palette={palette} texts={texts} />
                                    <Tables texts={texts} />
                                </div>
                            </div>
                        </div>
                    </main>
                </div>
            </div>
            <div className={b('hint')}>{texts.preview_hint}</div>
        </div>
    );
};

export default ThemePreview;
