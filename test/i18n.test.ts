import * as fs from 'fs';
import * as path from 'path';
import { describe, expect, it } from 'vitest';
import {
  resolveLocale,
  setLanguageOverride,
  SupportedLocale,
  t,
  tForLocale,
} from '../src/services/i18n';

describe('i18n', () => {
  it('resolveLocale maps IDE language tags to supported locales', () => {
    expect(resolveLocale('en')).toBe('en');
    expect(resolveLocale('en-US')).toBe('en');
    expect(resolveLocale('zh-tw')).toBe('zh-tw');
    expect(resolveLocale('zh-TW')).toBe('zh-tw');
    expect(resolveLocale('zh-Hant')).toBe('zh-tw');
    expect(resolveLocale('ja')).toBe('ja');
    expect(resolveLocale('ja-JP')).toBe('ja');
    expect(resolveLocale('ko')).toBe('ko');
    expect(resolveLocale('ko-KR')).toBe('ko');
    expect(resolveLocale('fr')).toBe('en');
  });

  it('t resolves English strings instead of returning raw keys', () => {
    expect(t('dashboard.refresh')).toBe('Refresh');
    expect(t('history.empty')).not.toBe('history.empty');
    expect(t('dashboard.lastUpdated', '10:30')).toBe('Updated 10:30');
    expect(t('alert.critical', 'Claude', 5)).toBe(
      'Antigravity quota for Claude is critically low (5% remaining)!'
    );
  });

  it('tForLocale resolves localized strings for all 4 locales', () => {
    expect(tForLocale('zh-tw', 'dashboard.refresh')).toBe('重新整理');
    expect(tForLocale('ja', 'dashboard.refresh')).toBe('更新');
    expect(tForLocale('ko', 'dashboard.refresh')).toBe('새로 고침');
  });

  it('setLanguageOverride switches t() output dynamically', () => {
    try {
      setLanguageOverride('zh-tw');
      expect(t('dashboard.refresh')).toBe('重新整理');
      setLanguageOverride('ja');
      expect(t('dashboard.refresh')).toBe('更新');
      setLanguageOverride('ko');
      expect(t('dashboard.refresh')).toBe('새로 고침');
    } finally {
      setLanguageOverride('auto');
    }
  });

  it('every key in bundle.l10n.json resolves to a non-key string in all 4 locales', () => {
    const enPath = path.resolve(__dirname, '..', 'l10n', 'bundle.l10n.json');
    const enBundle = JSON.parse(fs.readFileSync(enPath, 'utf8')) as Record<string, string>;
    const locales: SupportedLocale[] = ['en', 'zh-tw', 'ja', 'ko'];

    for (const locale of locales) {
      for (const key of Object.keys(enBundle)) {
        const value = tForLocale(locale, key);
        expect(value, `Missing or raw key ${key} for ${locale}`).not.toBe(key);
        expect(value.length).toBeGreaterThan(0);
      }
    }
  });
});
