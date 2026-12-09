import * as fs from 'fs';
import * as path from 'path';

export type SupportedLocale = 'en' | 'zh-tw' | 'ja' | 'ko';
export type LanguagePreference = 'auto' | SupportedLocale;

let languageOverride: LanguagePreference = 'auto';

export function setLanguageOverride(language: LanguagePreference): void {
  languageOverride = language;
}

export function getLanguageOverride(): LanguagePreference {
  return languageOverride;
}

const BUNDLE_FILES: Record<SupportedLocale, string> = {
  en: 'bundle.l10n.json',
  'zh-tw': 'bundle.l10n.zh-tw.json',
  ja: 'bundle.l10n.ja.json',
  ko: 'bundle.l10n.ko.json',
};

const bundleCache = new Map<SupportedLocale, Record<string, string>>();

function findL10nDir(): string | null {
  const candidates = [
    path.resolve(__dirname, '..', 'l10n'),
    path.resolve(__dirname, '..', '..', 'l10n'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'bundle.l10n.json'))) {
      return dir;
    }
  }
  return null;
}

function loadBundle(locale: SupportedLocale): Record<string, string> {
  const cached = bundleCache.get(locale);
  if (cached) {
    return cached;
  }

  const l10nDir = findL10nDir();
  if (!l10nDir) {
    const empty: Record<string, string> = {};
    bundleCache.set(locale, empty);
    return empty;
  }

  const filePath = path.join(l10nDir, BUNDLE_FILES[locale]);
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    const record =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    bundleCache.set(locale, record);
    return record;
  } catch {
    const empty: Record<string, string> = {};
    bundleCache.set(locale, empty);
    return empty;
  }
}

export function resolveLocale(language: string): SupportedLocale {
  const norm = language.trim().toLowerCase();
  if (norm === 'zh-tw' || norm.startsWith('zh-hant')) {
    return 'zh-tw';
  }
  if (norm === 'ja' || norm.startsWith('ja-')) {
    return 'ja';
  }
  if (norm === 'ko' || norm.startsWith('ko-')) {
    return 'ko';
  }
  return 'en';
}

function getCurrentLanguage(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const vscode = require('vscode') as { env?: { language?: string } };
    return vscode?.env?.language ?? 'en';
  } catch {
    return 'en';
  }
}

export function tForLocale(
  locale: SupportedLocale,
  key: string,
  ...args: Array<string | number>
): string {
  const bundle = loadBundle(locale);
  const enBundle = locale === 'en' ? bundle : loadBundle('en');
  let template = bundle[key] ?? enBundle[key] ?? key;

  for (let i = 0; i < args.length; i++) {
    template = template.replaceAll(`{${i}}`, String(args[i]));
  }

  return template;
}

export function t(key: string, ...args: Array<string | number>): string {
  const locale =
    languageOverride !== 'auto'
      ? languageOverride
      : resolveLocale(getCurrentLanguage());
  return tForLocale(locale, key, ...args);
}
