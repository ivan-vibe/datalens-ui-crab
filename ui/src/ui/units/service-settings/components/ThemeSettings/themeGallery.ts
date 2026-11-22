import type {DLTheme} from './themeModel';

// Curated accent variants from the Gravity UI theme gallery.
// All gallery presets share the Gravity Dark neutral base (same grays/black/white),
// only the accent colour differs.
export const GALLERY_THEMES: DLTheme[] = [
    {
        "id": "gallery-coffee",
        "name": "Кофе",
        "description": "Базовый набор · тёплый кофейный акцент.",
        "builtin": true,
        "gallery": true,
        "palette": {
            "base": "dark",
            "background": "#221d22",
            "surface": "#2d282d",
            "elevated": "#383438",
            "text": "#f2eef2",
            "textSecondary": "#b3abb3",
            "brand": "#A74F2A",
            "positive": "#32ba76",
            "warning": "#ffbe5c",
            "danger": "#ff4d6a",
            "info": "#4aa1f2",
            "border": "#4a434a",
            "radius": 8,
            "font": "inter",
            "iconPreset": "coffee",
        }
    },
    {
        "id": "gallery-dust-olive",
        "name": "Оливковый",
        "description": "Базовый набор · приглушённый оливковый акцент.",
        "builtin": true,
        "gallery": true,
        "palette": {
            "base": "dark",
            "background": "#221d22",
            "surface": "#2d282d",
            "elevated": "#383438",
            "text": "#f2eef2",
            "textSecondary": "#b3abb3",
            "brand": "#48615E",
            "positive": "#32ba76",
            "warning": "#ffbe5c",
            "danger": "#ff4d6a",
            "info": "#4aa1f2",
            "border": "#4a434a",
            "radius": 8,
            "font": "inter",
            "iconPreset": "olive",
        }
    },
    {
        "id": "gallery-retro-wave",
        "name": "Неоновый прибой",
        "description": "Базовый набор · неоновый бирюзовый прибой.",
        "builtin": true,
        "gallery": true,
        "palette": {
            "base": "dark",
            "background": "#221d22",
            "surface": "#2d282d",
            "elevated": "#383438",
            "text": "#f2eef2",
            "textSecondary": "#b3abb3",
            "brand": "#36D6F2",
            "positive": "#32ba76",
            "warning": "#ffbe5c",
            "danger": "#ff4d6a",
            "info": "#4aa1f2",
            "border": "#4a434a",
            "radius": 8,
            "font": "inter",
            "iconPreset": "wave",
        }
    }
];
