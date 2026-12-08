import type { ApplicationSource, WorkMode } from '../../shared/types';

const HYBRID_PATTERN =
  /\b(hybrid(\s+work)?|partially\s+remote|partly\s+remote|split\s+between\s+home\s+and\s+office|model\s+hybrydowy|hybryd\w*)\b/i;

const REMOTE_PATTERN =
  /\b(telecommute|work\s+from\s+home|wfh|fully\s+remote|100\s*%\s*remote|remote[-\s]?first|remote[-\s]?only|remote|distributed\s+team|distributed\s+work|praca\s+zdalna|zdaln\w*)\b/i;

const OFFICE_PATTERN =
  /\b(fully\s+on[\s-]?site|on[\s-]?site(\s+work)?|in[\s-]?office|office[-\s]?based|office[-\s]?only|work\s+from\s+office|praca\s+w\s+biurze|praca\s+stacjonarna|stacjonarn\w*)\b/i;

export function normalizeText(value: unknown): string {
  if (typeof value !== 'string') {
    return '';
  }

  return value.replace(/\s+/g, ' ').trim();
}

function normalizeForMatching(text: string): string {
  return normalizeText(text)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0142/g, 'l')
    .replace(/[\u2013\u2014]/g, '-');
}

export function detectSourceFromUrl(rawUrl: string): ApplicationSource {
  let hostname = '';

  try {
    hostname = new URL(rawUrl).hostname.toLowerCase();
  } catch {
    return 'other';
  }

  if (hostname === 'justjoin.it' || hostname.endsWith('.justjoin.it')) {
    return 'justjoin';
  }

  if (hostname === 'nofluffjobs.com' || hostname.endsWith('.nofluffjobs.com')) {
    return 'nofluff';
  }

  if (hostname === 'pracuj.pl' || hostname.endsWith('.pracuj.pl')) {
    return 'pracuj';
  }

  if (hostname === 'linkedin.com' || hostname.endsWith('.linkedin.com')) {
    return 'linkedin';
  }

  return 'other';
}

export function normalizeCurrency(value: unknown): string | null {
  const cleaned = normalizeText(value).toUpperCase();

  if (cleaned === '') {
    return null;
  }

  if (cleaned === 'Z\u0141' || cleaned === 'ZL') {
    return 'PLN';
  }

  if (cleaned === '\u20AC') {
    return 'EUR';
  }

  if (cleaned === '$') {
    return 'USD';
  }

  if (cleaned === '\u00A3') {
    return 'GBP';
  }

  return /^[A-Z]{3}$/.test(cleaned) ? cleaned : null;
}

export function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? Math.round(value) : null;
  }

  if (typeof value === 'string') {
    const normalized = value.replace(/\s+/g, '').replace(',', '.');
    const parsed = Number(normalized);

    return Number.isFinite(parsed) && parsed >= 0 && normalized !== '' ? Math.round(parsed) : null;
  }

  return null;
}

export function detectWorkModeFromText(text: string): WorkMode {
  const normalized = normalizeForMatching(text);

  if (normalized === '') {
    return 'unknown';
  }

  if (HYBRID_PATTERN.test(normalized)) {
    return 'hybrid';
  }

  if (REMOTE_PATTERN.test(normalized)) {
    return 'remote';
  }

  if (OFFICE_PATTERN.test(normalized)) {
    return 'office';
  }

  return 'unknown';
}
