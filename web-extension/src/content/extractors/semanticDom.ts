import type { ExtractedJobOffer, WorkMode } from '../../shared/types';
import {
  detectSourceFromUrl,
  detectWorkModeFromText,
  normalizeText,
  parseSalaryRangeFromText,
} from './helpers';

const COMPANY_LINK_SELECTORS = [
  'a[href*="/company/"]',
  'a[href*="/companies/"]',
  'a[href*="/firma/"]',
  'a[href*="/pracodawca/"]',
  'a[href*="/employer/"]',
] as const;

const SALARY_ATTR_SELECTORS = [
  '[data-cy*="salary"]',
  '[data-testid*="salary"]',
  '[aria-label*="salary" i]',
  '[aria-label*="wynagrodzen" i]',
] as const;

const MAX_COMPANY_NAME_LENGTH = 80;
const MAIN_HEADER_CHAR_LIMIT = 2500;
const MIN_SCOPE_TEXT_LENGTH = 80;
const MAX_SCOPE_TEXT_LENGTH = 6000;

export interface PageSignalHints {
  position?: string;
  company?: string;
}

export interface PageSignals {
  workMode: WorkMode;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
}

function extractReadableText(root: Node | null): string {
  if (root === null) {
    return '';
  }

  const ownerDoc = root.ownerDocument ?? (root as Document);
  const walker = ownerDoc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  let node = walker.nextNode();

  while (node !== null) {
    const chunk = normalizeText(node.nodeValue);

    if (chunk !== '') {
      parts.push(chunk);
    }

    node = walker.nextNode();
  }

  return parts.join(' ');
}

function readMetaContent(doc: Document, selector: string): string {
  const meta = doc.querySelector<HTMLMetaElement>(selector);

  return normalizeText(meta?.content);
}

function extractCompanyFromLinks(doc: Document): string {
  for (const selector of COMPANY_LINK_SELECTORS) {
    const links = doc.querySelectorAll<HTMLAnchorElement>(selector);

    for (const link of links) {
      const text = normalizeText(link.textContent);

      if (text !== '' && text.length <= MAX_COMPANY_NAME_LENGTH) {
        return text;
      }
    }
  }

  return '';
}

function splitTitleSegments(title: string): string[] {
  return title
    .split('|')
    .map((part) => normalizeText(part))
    .filter((part) => part !== '');
}

function extractPosition(doc: Document, titleSegments: readonly string[]): string {
  const heading = doc.querySelector('main h1') ?? doc.querySelector('h1');
  const fromHeading = normalizeText(heading?.textContent);

  if (fromHeading !== '') {
    return fromHeading;
  }

  const ogTitle = readMetaContent(doc, 'meta[property="og:title"]');
  const ogSegments = splitTitleSegments(ogTitle);

  if (ogSegments[0]) {
    return ogSegments[0];
  }

  return titleSegments[0] ?? '';
}

function findOfferAnchor(doc: Document, hints: PageSignalHints): Element | null {
  const targetPosition = normalizeText(hints.position).toLowerCase();

  if (targetPosition !== '') {
    const headings = doc.querySelectorAll('h1, h2, h3, [role="heading"]');
    let partialMatch: Element | null = null;

    for (const heading of headings) {
      const text = normalizeText(heading.textContent).toLowerCase();

      if (text === targetPosition) {
        return heading;
      }

      if (
        partialMatch === null &&
        text !== '' &&
        (text.includes(targetPosition) || targetPosition.includes(text))
      ) {
        partialMatch = heading;
      }
    }

    if (partialMatch !== null) {
      return partialMatch;
    }
  }

  const targetCompany = normalizeText(hints.company).toLowerCase();

  if (targetCompany !== '') {
    for (const selector of COMPANY_LINK_SELECTORS) {
      const links = doc.querySelectorAll<HTMLAnchorElement>(selector);

      for (const link of links) {
        const text = normalizeText(link.textContent).toLowerCase();

        if (text === targetCompany) {
          return link;
        }
      }
    }
  }

  return doc.querySelector('h1');
}

function findOfferScopeElement(doc: Document, hints: PageSignalHints): Element | null {
  const anchor = findOfferAnchor(doc, hints);

  if (anchor === null) {
    return null;
  }

  let current: Element | null = anchor;
  let bestElement: Element = anchor;

  while (current !== null && current !== doc.body && current !== doc.documentElement) {
    const textLength = extractReadableText(current).length;

    if (textLength > MAX_SCOPE_TEXT_LENGTH) {
      break;
    }

    bestElement = current;

    if (current.parentElement?.tagName === 'MAIN' && textLength >= MIN_SCOPE_TEXT_LENGTH) {
      break;
    }

    current = current.parentElement;
  }

  return bestElement;
}

function extractScopedOfferText(doc: Document, scopeElement: Element | null): string {
  if (scopeElement !== null) {
    const text = extractReadableText(scopeElement);

    if (text.length > 0) {
      return text.slice(0, MAIN_HEADER_CHAR_LIMIT);
    }
  }

  const mainText = extractReadableText(doc.querySelector('main'));

  if (mainText.length >= MIN_SCOPE_TEXT_LENGTH) {
    return mainText.slice(0, MAIN_HEADER_CHAR_LIMIT);
  }

  return extractReadableText(doc.body).slice(0, MAIN_HEADER_CHAR_LIMIT);
}

function extractSalary(
  searchRoot: ParentNode,
  metaDescription: string,
  scopedText: string,
): {
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
} {
  for (const selector of SALARY_ATTR_SELECTORS) {
    const element = searchRoot.querySelector(selector);
    const text = extractReadableText(element);

    if (text !== '') {
      const parsed = parseSalaryRangeFromText(text);

      if (parsed.salaryMin !== null || parsed.salaryMax !== null) {
        return parsed;
      }
    }
  }

  const fromMeta = parseSalaryRangeFromText(metaDescription);

  if (fromMeta.salaryMin !== null || fromMeta.salaryMax !== null) {
    return fromMeta;
  }

  return parseSalaryRangeFromText(scopedText);
}

function extractWorkMode(rawTitle: string, metaDescription: string, scopedText: string): WorkMode {
  for (const sourceText of [rawTitle, metaDescription, scopedText]) {
    const detected = detectWorkModeFromText(sourceText);

    if (detected !== 'unknown') {
      return detected;
    }
  }

  return 'unknown';
}

export function extractPageSignals(doc: Document, hints: PageSignalHints = {}): PageSignals {
  const rawTitle = normalizeText(doc.title);
  const metaDescription =
    readMetaContent(doc, 'meta[property="og:description"]') ||
    readMetaContent(doc, 'meta[name="description"]');
  const scopeElement = findOfferScopeElement(doc, hints);
  const scopedText = extractScopedOfferText(doc, scopeElement);

  const salary = extractSalary(scopeElement ?? doc, metaDescription, scopedText);
  const workMode = extractWorkMode(rawTitle, metaDescription, scopedText);

  return {
    workMode,
    salaryMin: salary.salaryMin,
    salaryMax: salary.salaryMax,
    currency: salary.currency,
  };
}

export function extractFromSemanticDom(doc: Document, locationUrl: string): ExtractedJobOffer | null {
  const rawTitle = normalizeText(doc.title);
  const titleSegments = splitTitleSegments(rawTitle);

  const companyFromLink = extractCompanyFromLinks(doc);
  const company =
    companyFromLink !== ''
      ? companyFromLink
      : titleSegments.length >= 3
        ? (titleSegments[1] ?? '')
        : '';
  const position = extractPosition(doc, titleSegments);

  if (company === '' || position === '') {
    return null;
  }

  const signals = extractPageSignals(doc, { position, company });

  return {
    company,
    position,
    url: locationUrl,
    source: detectSourceFromUrl(locationUrl),
    workMode: signals.workMode,
    salaryMin: signals.salaryMin,
    salaryMax: signals.salaryMax,
    currency: signals.currency,
    method: 'semantic-dom',
  };
}
