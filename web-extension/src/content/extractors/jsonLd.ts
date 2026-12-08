import type { ExtractedJobOffer, WorkMode } from '../../shared/types';
import {
  detectSourceFromUrl,
  detectWorkModeFromText,
  normalizeCurrency,
  normalizeText,
  parsePositiveInt,
} from './helpers';

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isJobPostingNode(node: JsonRecord): boolean {
  const rawType = node['@type'];

  if (typeof rawType === 'string') {
    return rawType.toLowerCase() === 'jobposting';
  }

  if (Array.isArray(rawType)) {
    return rawType.some((entry) => typeof entry === 'string' && entry.toLowerCase() === 'jobposting');
  }

  return false;
}

function collectNodes(data: unknown): JsonRecord[] {
  if (Array.isArray(data)) {
    return data.flatMap((item) => collectNodes(item));
  }

  if (!isRecord(data)) {
    return [];
  }

  const nodes: JsonRecord[] = [data];

  if (Array.isArray(data['@graph'])) {
    nodes.push(...collectNodes(data['@graph']));
  }

  return nodes;
}

function extractCompanyName(hiringOrganization: unknown): string {
  if (typeof hiringOrganization === 'string') {
    return normalizeText(hiringOrganization);
  }

  if (isRecord(hiringOrganization)) {
    return normalizeText(hiringOrganization.name);
  }

  return '';
}

function extractSalary(baseSalary: unknown): {
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
} {
  const candidates = Array.isArray(baseSalary) ? baseSalary : [baseSalary];

  for (const candidate of candidates) {
    if (!isRecord(candidate)) {
      continue;
    }

    const currency = normalizeCurrency(candidate.currency);
    const valueField = candidate.value;

    let salaryMin: number | null = null;
    let salaryMax: number | null = null;

    if (isRecord(valueField)) {
      salaryMin = parsePositiveInt(valueField.minValue);
      salaryMax = parsePositiveInt(valueField.maxValue);

      if (salaryMin === null && salaryMax === null) {
        const exact = parsePositiveInt(valueField.value);
        salaryMin = exact;
        salaryMax = exact;
      }
    } else if (candidate.minValue !== undefined || candidate.maxValue !== undefined) {
      salaryMin = parsePositiveInt(candidate.minValue);
      salaryMax = parsePositiveInt(candidate.maxValue);
    } else {
      const exact = parsePositiveInt(valueField);
      salaryMin = exact;
      salaryMax = exact;
    }

    if (salaryMin !== null && salaryMax !== null && salaryMin > salaryMax) {
      [salaryMin, salaryMax] = [salaryMax, salaryMin];
    }

    if (salaryMin !== null || salaryMax !== null || currency !== null) {
      return { salaryMin, salaryMax, currency };
    }
  }

  return { salaryMin: null, salaryMax: null, currency: null };
}

function extractWorkMode(node: JsonRecord, position: string): WorkMode {
  const locationType = normalizeText(node.jobLocationType);
  const fromLocationType = detectWorkModeFromText(locationType);

  if (fromLocationType !== 'unknown') {
    return fromLocationType;
  }

  return detectWorkModeFromText(position);
}

export function extractFromJsonLd(doc: Document, locationUrl: string): ExtractedJobOffer | null {
  const scripts = doc.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]');

  for (const script of scripts) {
    const rawContent = script.textContent?.trim();

    if (!rawContent) {
      continue;
    }

    let parsed: unknown;

    try {
      parsed = JSON.parse(rawContent);
    } catch {
      continue;
    }

    const jobPosting = collectNodes(parsed).find(isJobPostingNode);

    if (!jobPosting) {
      continue;
    }

    const position = normalizeText(jobPosting.title);
    const company = extractCompanyName(jobPosting.hiringOrganization);

    if (position === '' && company === '') {
      continue;
    }

    const salary = extractSalary(jobPosting.baseSalary);

    return {
      company,
      position,
      url: locationUrl,
      source: detectSourceFromUrl(locationUrl),
      workMode: extractWorkMode(jobPosting, position),
      salaryMin: salary.salaryMin,
      salaryMax: salary.salaryMax,
      currency: salary.currency,
      method: 'json-ld',
    };
  }

  return null;
}
