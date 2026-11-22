// Local, self-contained strings for the theme fork. Keeping them next to the
// feature avoids touching the generated i18n keyset manifests.
import {DL} from 'ui/constants';

export type ThemeTexts = {
    section_title: string;
    section_description: string;
    add_theme: string;
    reset: string;
    apply: string;
    applied: string;
    edit: string;
    delete: string;
    save: string;
    save_as: string;
    cancel: string;
    close: string;
    name: string;
    name_placeholder: string;
    base: string;
    base_light: string;
    base_dark: string;
    colors: string;
    color_background: string;
    color_surface: string;
    color_elevated: string;
    color_text: string;
    color_text_secondary: string;
    color_brand: string;
    color_positive: string;
    color_warning: string;
    color_danger: string;
    color_info: string;
    color_border: string;
    radius: string;
    font: string;
    font_inter: string;
    font_system: string;
    font_serif: string;
    font_mono: string;
    preview: string;
    tab_preview: string;
    tab_colors: string;
    tab_fonts: string;
    tab_corners: string;
    tab_misc: string;
    mode_basic: string;
    mode_advanced: string;
    brand_presets: string;
    core_colors: string;
    all_colors: string;
    sans_font: string;
    mono_font: string;
    font_custom: string;
    font_custom_hint: string;
    corners_standard: string;
    corners_round: string;
    corners_none: string;
    corners_custom: string;
    icon_title: string;
    icon_description: string;
    icon_upload: string;
    icon_remove: string;
    icon_too_large: string;
    icon_invalid: string;
    icon_presets: string;
    import_theme: string;
    export_title: string;
    export_json: string;
    export_css: string;
    import_title: string;
    import_description: string;
    import_placeholder: string;
    import_file: string;
    import_mode: string;
    import_mode_light: string;
    import_mode_dark: string;
    import_name: string;
    import_button: string;
    import_error: string;
    import_success: string;
    import_gallery_link: string;
    import_warnings: string;
    imported_params: string;
    imported_params_hint: string;
    new_theme: string;
    edit_theme: string;
    active_theme: string;
    builtin: string;
    gallery_badge: string;
    filter_all: string;
    filter_mine: string;
    filter_gallery: string;
    gallery_author: string;
    base_set: string;
    my_theme: string;
    builtin_copy_hint: string;
    original_title: string;
    original_color: string;
    original_icon: string;
    delete_title: string;
    delete_message: string;
    delete_confirm: string;
    saved: string;
    applied_toast: string;
    deleted: string;
    error: string;
    admin_only: string;
    user_title: string;
    user_description: string;
    user_follow_service: string;
    user_follow_service_hint: string;
    user_applied: string;
    theme_parameters: string;
    palettes: string;
    gradient_palettes: string;
    color_palettes: string;
    collections: string;
    service_settings: string;
    general: string;
    users: string;
    add_palette: string;
    default_palette: string;
    chart_title: string;
    chart_subtitle: string;
    table_name: string;
    table_value: string;
    preview_hint: string;
};

const RU: ThemeTexts = {
    section_title: 'Темы',
    section_description: 'Варианты оформления интерфейса. Примените нужный.',
    add_theme: 'Создать тему',
    reset: 'Сбросить оформление',
    apply: 'Применить',
    applied: 'Применена',
    edit: 'Редактировать',
    delete: 'Удалить',
    save: 'Сохранить',
    save_as: 'Сохранить как новую',
    cancel: 'Отмена',
    close: 'Закрыть',
    name: 'Название темы',
    name_placeholder: 'Например, «Ночная смена»',
    base: 'Цветовая схема',
    base_light: 'Светлая',
    base_dark: 'Тёмная',
    colors: 'Цвета',
    color_background: 'Фон приложения',
    color_surface: 'Поверхность',
    color_elevated: 'Карточки и панели',
    color_text: 'Основной текст',
    color_text_secondary: 'Второстепенный текст',
    color_brand: 'Акцент',
    color_positive: 'Положительный',
    color_warning: 'Предупреждение',
    color_danger: 'Опасность',
    color_info: 'Информация',
    color_border: 'Границы',
    radius: 'Скругление',
    font: 'Шрифт',
    font_inter: 'Inter',
    font_system: 'Системный',
    font_serif: 'С засечками',
    font_mono: 'Моноширинный',
    preview: 'Предпросмотр',
    tab_preview: 'Предпросмотр',
    tab_colors: 'Цвета',
    tab_fonts: 'Шрифты',
    tab_corners: 'Скругления',
    tab_misc: 'Разное',
    mode_basic: 'Базовый',
    mode_advanced: 'Продвинутый',
    brand_presets: 'Базовые брендовые цвета',
    core_colors: 'Основные цвета',
    all_colors: 'Все цвета',
    sans_font: 'Sans Font Family',
    mono_font: 'Monospace Font Family',
    font_custom: 'Свой шрифт',
    font_custom_hint: 'CSS font-family, например: "Manrope", sans-serif',
    corners_standard: 'Стандартный',
    corners_round: 'Круглый',
    corners_none: 'Без скругления',
    corners_custom: 'Настроить скругление',
    icon_title: 'Иконка темы',
    icon_description: 'Показывается в сайдбаре вместо логотипа DataLens и в favicon.',
    icon_upload: 'Загрузить иконку',
    icon_remove: 'Убрать иконку',
    icon_too_large: 'Файл больше 200 КБ',
    icon_invalid: 'Неподдерживаемый формат изображения',
    icon_presets: 'Предустановленные иконки',
    import_theme: 'Импортировать',
    export_title: 'Экспорт темы',
    export_json: 'Экспортировать JSON',
    export_css: 'Экспортировать CSS',
    import_title: 'Импорт темы',
    import_description: 'Вставьте CSS или JSON, экспортированный из Темизатора Gravity UI, либо файл темы DataLens.',
    import_placeholder: 'CSS или JSON конфигурация темы…',
    import_file: 'Загрузить файл .json / .css',
    import_mode: 'Взять цветовую схему',
    import_mode_light: 'Светлую',
    import_mode_dark: 'Тёмную',
    import_name: 'Название темы',
    import_button: 'Импортировать тему',
    import_error: 'Не удалось распознать тему. Проверьте CSS/JSON.',
    import_success: 'Тема импортирована',
    import_gallery_link: 'Галерея тем Gravity UI',
    import_warnings: 'Предупреждения',
    imported_params: 'Перенесено параметров',
    imported_params_hint: 'Все переменные темы сохранены и применяются',
    new_theme: 'Новая тема',
    edit_theme: 'Редактирование темы',
    active_theme: 'Активная тема',
    builtin: 'Встроенная',
    gallery_badge: 'Галерея',
    filter_all: 'Все темы',
    filter_mine: 'Мои темы',
    filter_gallery: 'Галерея Gravity',
    gallery_author: 'автор',
    base_set: 'Базовый набор',
    my_theme: 'Моя тема',
    builtin_copy_hint:
        'Встроенную тему нельзя перезаписать. При сохранении будет создана новая тема — введите название.',
    original_title: 'Оригинальное оформление DataLens',
    original_color: 'Цвет DataLens',
    original_icon: 'Иконка DataLens',
    delete_title: 'Удалить тему?',
    delete_message: 'Тема будет удалена без возможности восстановления.',
    delete_confirm: 'Удалить',
    saved: 'Тема сохранена',
    applied_toast: 'Тема применена',
    deleted: 'Тема удалена',
    error: 'Не удалось выполнить действие',
    admin_only: 'Тема применяется ко всем. Менять может только администратор',
    user_title: 'Тема интерфейса',
    user_description: 'Ваша персональная тема. Она применяется только к вашему аккаунту.',
    user_follow_service: 'Как у сервиса',
    user_follow_service_hint: 'Используется тема сервиса',
    user_applied: 'Применена к вашему аккаунту',
    theme_parameters: 'Параметры темы',
    palettes: 'Палитры',
    gradient_palettes: 'Градиентные цветовые палитры',
    color_palettes: 'Цветовые палитры',
    collections: 'Коллекции и воркбуки',
    service_settings: 'Настройки сервиса',
    general: 'Общие',
    users: 'Пользователи',
    add_palette: 'Добавить палитру',
    default_palette: 'Палитра по умолчанию',
    chart_title: 'Продажи по регионам',
    chart_subtitle: 'Динамика за последние 6 месяцев',
    table_name: 'Показатель',
    table_value: 'Значение',
    preview_hint: 'Так интерфейс будет выглядеть с выбранными цветами',
};

const EN: ThemeTexts = {
    section_title: 'Themes',
    section_description: 'Interface appearance variants. Apply the one you need.',
    add_theme: 'Create theme',
    reset: 'Reset appearance',
    apply: 'Apply',
    applied: 'Applied',
    edit: 'Edit',
    delete: 'Delete',
    save: 'Save',
    save_as: 'Save as new',
    cancel: 'Cancel',
    close: 'Close',
    name: 'Theme name',
    name_placeholder: 'For example, "Night shift"',
    base: 'Color scheme',
    base_light: 'Light',
    base_dark: 'Dark',
    colors: 'Colors',
    color_background: 'App background',
    color_surface: 'Surface',
    color_elevated: 'Cards and panels',
    color_text: 'Primary text',
    color_text_secondary: 'Secondary text',
    color_brand: 'Accent',
    color_positive: 'Positive',
    color_warning: 'Warning',
    color_danger: 'Danger',
    color_info: 'Info',
    color_border: 'Borders',
    radius: 'Corner radius',
    font: 'Font',
    font_inter: 'Inter',
    font_system: 'System',
    font_serif: 'Serif',
    font_mono: 'Monospace',
    preview: 'Preview',
    tab_preview: 'Preview',
    tab_colors: 'Colors',
    tab_fonts: 'Fonts',
    tab_corners: 'Corners',
    tab_misc: 'Misc',
    mode_basic: 'Basic',
    mode_advanced: 'Advanced',
    brand_presets: 'Base brand colors',
    core_colors: 'Core colors',
    all_colors: 'All colors',
    sans_font: 'Sans Font Family',
    mono_font: 'Monospace Font Family',
    font_custom: 'Custom font',
    font_custom_hint: 'CSS font-family, e.g. "Manrope", sans-serif',
    corners_standard: 'Standard',
    corners_round: 'Round',
    corners_none: 'No rounding',
    corners_custom: 'Custom rounding',
    icon_title: 'Theme icon',
    icon_description: 'Shown in the sidebar instead of the DataLens logo and in the favicon.',
    icon_upload: 'Upload icon',
    icon_remove: 'Remove icon',
    icon_too_large: 'File exceeds 200 KB',
    icon_invalid: 'Unsupported image format',
    icon_presets: 'Preset icons',
    import_theme: 'Import',
    export_title: 'Export theme',
    export_json: 'Export JSON',
    export_css: 'Export CSS',
    import_title: 'Import theme',
    import_description: 'Paste CSS or JSON exported from the Gravity UI Themer, or a DataLens theme file.',
    import_placeholder: 'CSS or JSON theme configuration…',
    import_file: 'Upload .json / .css',
    import_mode: 'Color scheme to take',
    import_mode_light: 'Light',
    import_mode_dark: 'Dark',
    import_name: 'Theme name',
    import_button: 'Import theme',
    import_error: 'Could not recognise the theme. Check the CSS/JSON.',
    import_success: 'Theme imported',
    import_gallery_link: 'Gravity UI theme gallery',
    import_warnings: 'Warnings',
    imported_params: 'Imported parameters',
    imported_params_hint: 'All theme variables are preserved and applied',
    new_theme: 'New theme',
    edit_theme: 'Edit theme',
    active_theme: 'Active theme',
    builtin: 'Built-in',
    gallery_badge: 'Gallery',
    filter_all: 'All themes',
    filter_mine: 'My themes',
    filter_gallery: 'Gravity gallery',
    gallery_author: 'by',
    base_set: 'Base set',
    my_theme: 'My theme',
    builtin_copy_hint:
        'Built-in themes cannot be overwritten. Saving creates a new theme — enter a name.',
    original_title: 'Original DataLens appearance',
    original_color: 'DataLens color',
    original_icon: 'DataLens icon',
    delete_title: 'Delete theme?',
    delete_message: 'The theme will be deleted permanently.',
    delete_confirm: 'Delete',
    saved: 'Theme saved',
    applied_toast: 'Theme applied',
    deleted: 'Theme deleted',
    error: 'Action failed',
    admin_only: 'Applied to everyone. Only an administrator can change it',
    user_title: 'Interface theme',
    user_description: 'Your personal theme. It only applies to your account.',
    user_follow_service: 'Follow service',
    user_follow_service_hint: 'Using the service theme',
    user_applied: 'Applied to your account',
    theme_parameters: 'Theme parameters',
    palettes: 'Palettes',
    gradient_palettes: 'Gradient color palettes',
    color_palettes: 'Color palettes',
    collections: 'Collections and workbooks',
    service_settings: 'Service settings',
    general: 'General',
    users: 'Users',
    add_palette: 'Add palette',
    default_palette: 'Default palette',
    chart_title: 'Sales by region',
    chart_subtitle: 'Last 6 months dynamics',
    table_name: 'Measure',
    table_value: 'Value',
    preview_hint: 'This is how the interface will look with the selected colors',
};

export function getThemeTexts(lang?: string): ThemeTexts {
    const language = lang || (typeof DL !== 'undefined' ? DL.USER_LANG : 'en');
    return String(language).toLowerCase().startsWith('ru') ? RU : EN;
}
