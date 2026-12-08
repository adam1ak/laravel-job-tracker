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

export function normalizeForMatching(text: string): string {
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

function parseSalaryAmount(
  rawNumber: string | undefined,
  rawMultiplier: string | undefined,
): number | null {
  if (!rawNumber) {
    return null;
  }

  const normalized = rawNumber.replace(/\s+/g, '').replace(',', '.');
  const parsed = Number(normalized);

  if (!Number.isFinite(parsed) || parsed < 0 || normalized === '') {
    return null;
  }

  const multiplier = rawMultiplier ? 1000 : 1;

  return Math.round(parsed * multiplier);
}

export function parseSalaryRangeFromText(text: string): {
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
} {
  const normalized = normalizeText(text).replace(/[\u2013\u2014]/g, '-');

  if (normalized === '') {
    return { salaryMin: null, salaryMax: null, currency: null };
  }

  const currencyToken = '(PLN|EUR|USD|GBP|z\\u0142|zl|\\u20AC|\\$|\\u00A3)';
  const periodToken = '(?:\\s*\\/\\s*(?:yr|year|month|mo|mth\\.?|mies\\.?|rok|h|hr|hour|godz\\.?))?';
  const amountToken = '(\\d+(?:[\\s]\\d{3})*(?:[.,]\\d+)?|\\d{2,})(?:\\s*(k|tys\\.?))?';

  const rangeRegex = new RegExp(
    `${amountToken}(?:\\s*${currencyToken}${periodToken})?\\s*-\\s*${amountToken}(?:\\s*${currencyToken}${periodToken})?`,
    'i',
  );
  const rangeMatch = normalized.match(rangeRegex);

  if (rangeMatch !== null) {
    let salaryMin = parseSalaryAmount(rangeMatch[1], rangeMatch[2]);
    let salaryMax = parseSalaryAmount(rangeMatch[4], rangeMatch[5]);
    const currency = normalizeCurrency(rangeMatch[3] ?? rangeMatch[6]);

    if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
      [salaryMin, salaryMax] = [salaryMax, salaryMin];
    }

    const isPlausibleWithoutCurrency =
      salaryMin !== null && salaryMax !== null && salaryMin >= 1000 && salaryMax >= 1000;

    if (currency !== null || isPlausibleWithoutCurrency) {
      return { salaryMin, salaryMax, currency };
    }
  }

  const singleRegex = new RegExp(`${amountToken}\\s*${currencyToken}`, 'i');
  const singleMatch = normalized.match(singleRegex);

  if (singleMatch !== null) {
    const exact = parseSalaryAmount(singleMatch[1], singleMatch[2]);

    if (exact !== null && exact >= 10) {
      return {
        salaryMin: exact,
        salaryMax: exact,
        currency: normalizeCurrency(singleMatch[3]),
      };
    }
  }

  return { salaryMin: null, salaryMax: null, currency: null };
}
