import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export type Locale = 'fr' | 'en';

const LOCALE_STORAGE_KEY = 'faceplate_studio_locale_v1';

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (saved === 'fr' || saved === 'en') return saved;
  } catch {
    // ignore storage error
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language.toLowerCase().startsWith('fr') ? 'fr' : 'en';
  }
  return 'fr';
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  toggleLocale: () => void;
  tr: (fr: string, en: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'fr',
  setLocale: () => {},
  toggleLocale: () => {},
  tr: (fr) => fr,
});

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, loc);
    } catch {
      // ignore storage error
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale(locale === 'fr' ? 'en' : 'fr');
  }, [locale, setLocale]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title =
      locale === 'fr'
        ? 'Faceplate Studio 3D — Configurateur Switchology & Impression 3D'
        : 'Faceplate Studio 3D — Switchology & 3D Print Configurator';
  }, [locale]);

  const tr = useCallback(
    (fr: string, en: string) => (locale === 'fr' ? fr : en),
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, toggleLocale, tr }),
    [locale, setLocale, toggleLocale, tr]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

/** Traductions anglaises du catalogue de modules (le français reste dans modules.ts) */
export const MODULE_EN: Record<string, { name: string; shortName: string; description: string }> = {
  'large-toggle': {
    name: 'Large Toggle Switch',
    shortName: 'Large Toggle',
    description: 'Heavy-duty toggle switch (Ø 16 mm nut) — Ø 17.5 mm cutout',
  },
  'dual-toggle': {
    name: 'Small Dual Toggle',
    shortName: 'Dual Toggle',
    description: 'Dual mini toggle switch (17.5 mm pitch) — 2× Ø 11.5 mm cutouts',
  },
  'guarded-toggle': {
    name: 'Guarded Toggle (Cover)',
    shortName: 'Guarded Sw.',
    description: 'Aviation safety guarded toggle — 17.5 × 28.0 mm cutout',
  },
  'key-single': {
    name: 'Large Key ×1 (1 Key)',
    shortName: '1 Key',
    description: '1 large green-backlit Switchology square key — 16.6 × 16.6 mm cutout',
  },
  'small-keys-3': {
    name: 'Large Keys ×3 (3 Keys)',
    shortName: '3 Keys',
    description: '3 large square keys across 2 slots (1×2) — 3× 16.6 × 16.6 mm cutouts',
  },
  'keymatrix-3x3': {
    name: 'Large Keys 3×3 (Keymatrix)',
    shortName: '3×3 Matrix',
    description: '9 large square keys across 4 slots (2×2) — 9× 16.6 × 16.6 mm cutouts',
  },
  'small-keys-1': {
    name: 'Small Keys ×1',
    shortName: 'Small 1×',
    description: '1 small square key (9×9 mm, 17.5 mm grid) — 10.6 × 10.6 mm cutout',
  },
  'small-keys-2': {
    name: 'Small Keys ×2',
    shortName: 'Small 2×',
    description: '2 small square keys (9×9 mm, 17.5 mm pitch) — 2× 10.6 × 10.6 mm cutouts',
  },
  'small-keys-3-compact': {
    name: 'Small Keys ×3',
    shortName: 'Small 3×',
    description: '3 small square keys (9×9 mm, 17.5 mm pitch) in L-shape — 3× 10.6 × 10.6 mm cutouts',
  },
  'small-keys-4': {
    name: 'Small Keys ×4',
    shortName: 'Small 4×',
    description: '4 small square keys (9×9 mm, 17.5 mm pitch) in 2×2 — 4× 10.6 × 10.6 mm cutouts',
  },
  'push-button-16': {
    name: 'Round Push Button ×1',
    shortName: 'Push 1×',
    description: '1 centered red round push button (Ø 10 mm) — Ø 11.6 mm cutout',
  },
  'push-button-dual': {
    name: 'Round Push Buttons ×2',
    shortName: 'Push 2×',
    description: '2 centered red round push buttons (Ø 10 mm, 16.4 mm pitch) — 2× Ø 11.6 mm cutouts',
  },
  'rotary-encoder': {
    name: 'Single Rotary Encoder',
    shortName: 'Encoder',
    description: 'Detented rotary encoder (Ø 15 mm knob) — Ø 16.5 mm cutout',
  },
  'dual-encoder': {
    name: 'Dual Rotary Encoder',
    shortName: 'Dual Enc.',
    description: 'Dual concentric encoder (Ø 18 mm knob, finger clearance) — Ø 30.0 mm cutout',
  },
  'rotary-selector': {
    name: 'Rotary Selector (12 pos.)',
    shortName: 'Selector',
    description: 'Multi-position rotary selector (Ø 18.5 mm knob) — Ø 21.0 mm cutout',
  },
  'rotary-analog': {
    name: 'Analog Rotary (Potentiometer)',
    shortName: 'Analog Rot.',
    description: 'Analog rotary potentiometer (Ø 16 mm knob) — Ø 17.5 mm cutout',
  },
  'mini-joystick': {
    name: 'Analog Joystick (2-Axis)',
    shortName: 'Joystick',
    description: 'Proportional 2-axis mini joystick — Ø 24.8 mm cutout (free travel)',
  },
  'lever-module': {
    name: 'Lever Module',
    shortName: 'Lever',
    description: 'Switchology lever module across 2 slots (1×2) — 10.0 × 37.0 mm cutout',
  },
  'slider-vertical': {
    name: 'Analog Slider (Linear Axis)',
    shortName: 'Slider',
    description: 'Long-travel linear potentiometer across 3 slots (1×3) — 5.5 × 77 mm slot',
  },
  'dummy-blank': {
    name: 'Dummy / Blank Module',
    shortName: 'Blank',
    description: 'Solid matte black blank cover with no cutout for unused slots',
  },
  'custom-cutout': {
    name: 'Custom Cutout',
    shortName: 'Custom',
    description: 'Circle, rounded rectangle or slot with freely adjustable dimensions',
  },
};

export const ICON_EN: Record<string, string> = {
  power: 'Power',
  warning: 'Warning / Master Caution',
  crosshair: 'Target / Radar',
  lightning: 'Electrical / Battery',
  light: 'Lighting',
  gear: 'Landing Gear',
  'arrow-up': 'Up Arrow',
  lock: 'Lock / Safe',
  radio: 'Radio / Comm',
  shield: 'Shield / Defense',
};

export const PRESET_EN: Record<string, string> = {
  'switchology-3x5': 'Switchology Base 3×5',
  'switchology-3x6': 'Switchology Extended 3×6',
  'compact-2x4': 'Compact 2×4',
  'diy-custom': 'DIY Custom Enclosure',
};

export const TEMPLATE_EN: Record<string, string> = {
  fa18: 'DCS F/A-18C (Switchology 3×5)',
  starcitizen: 'Star Citizen Command (3×5)',
  empty: 'Blank Switchology 3×5',
};

export const FONT_EN: Record<string, string> = {
  barlow: 'Barlow Condensed (Aviation)',
  chakra: 'Chakra Petch (Sci-Fi / Switchology)',
  sharetech: 'Share Tech Mono (Technical)',
};

export function getModuleText(
  id: string,
  fallback: { name: string; shortName: string; description: string },
  locale: Locale
) {
  if (locale === 'en' && MODULE_EN[id]) return MODULE_EN[id];
  return fallback;
}

export function getIconLabel(id: string, fallback: string, locale: Locale): string {
  return locale === 'en' && ICON_EN[id] ? ICON_EN[id] : fallback;
}

export function getPresetLabel(id: string, fallback: string, locale: Locale): string {
  return locale === 'en' && PRESET_EN[id] ? PRESET_EN[id] : fallback;
}

export function getTemplateLabel(id: string, fallback: string, locale: Locale): string {
  return locale === 'en' && TEMPLATE_EN[id] ? TEMPLATE_EN[id] : fallback;
}

export function getFontLabel(id: string, fallback: string, locale: Locale): string {
  return locale === 'en' && FONT_EN[id] ? FONT_EN[id] : fallback;
}

/** Traduit les messages de diagnostic aimants générés par geometry2d.ts */
export function translateMagnetDiagnosticMessage(msg: string, locale: Locale): string {
  if (locale === 'fr') return msg;
  const rules: Array<[RegExp, string]> = [
    [/^Traverse la plaque ! \(paroi restante (.+) mm\)$/, 'Goes through the plate! (remaining wall $1 mm)'],
    [/^Paroi fine au-dessus de l'aimant \((.+) mm < 0\.6 mm\)$/, 'Thin wall above magnet ($1 mm < 0.6 mm)'],
    [/^Risque de percement sous gravure \((.+) mm\)$/, 'Breakthrough risk under engraving ($1 mm)'],
    [/^Sort du bord de la plaque \(marge (.+) mm\)$/, 'Overlaps plate edge (margin $1 mm)'],
    [/^Très proche du bord \((.+) mm\)$/, 'Very close to plate edge ($1 mm)'],
    [/^Collision avec une découpe de module$/, 'Collision with a module cutout'],
    [/^Paroi fine vers une découpe \((.+) mm\)$/, 'Thin wall next to cutout ($1 mm)'],
  ];
  for (const [re, repl] of rules) {
    if (re.test(msg)) return msg.replace(re, repl);
  }
  return msg;
}
