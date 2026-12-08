import type { ExtractedJobOffer } from '../../shared/types';
import { extractFallback } from './fallback';
import { normalizeForMatching } from './helpers';
import { extractFromJsonLd } from './jsonLd';
import { extractFromSemanticDom, extractPageSignals } from './semanticDom';

export function isJsonLdFreshForDocument(offer: ExtractedJobOffer, doc: Document): boolean {
  const normalizedDocTitle = normalizeForMatching(doc.title);

  if (normalizedDocTitle === '') {
    return true;
  }

  const candidateWords = normalizeForMatching(`${offer.position} ${offer.company}`)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3);

  if (candidateWords.length === 0) {
    return true;
  }

  return candidateWords.some((word) => normalizedDocTitle.includes(word));
}

export function enrichOfferWithPageSignals(
  offer: ExtractedJobOffer,
  doc: Document,
): ExtractedJobOffer {
  const hasSalary = offer.salaryMin !== null || offer.salaryMax !== null;

  if (offer.workMode !== 'unknown' && hasSalary) {
    return offer;
  }

  const signals = extractPageSignals(doc, {
    position: offer.position,
    company: offer.company,
  });

  return {
    ...offer,
    workMode: offer.workMode !== 'unknown' ? offer.workMode : signals.workMode,
    salaryMin: hasSalary ? offer.salaryMin : signals.salaryMin,
    salaryMax: hasSalary ? offer.salaryMax : signals.salaryMax,
    currency: hasSalary ? (offer.currency ?? signals.currency) : signals.currency,
  };
}

export function extractJobOffer(doc: Document, locationUrl: string): ExtractedJobOffer {
  const fromJsonLd = extractFromJsonLd(doc, locationUrl);

  if (fromJsonLd !== null) {
    return enrichOfferWithPageSignals(fromJsonLd, doc);
  }

  const fromSemanticDom = extractFromSemanticDom(doc, locationUrl);

  if (fromSemanticDom !== null) {
    return fromSemanticDom;
  }

  return extractFallback(doc, locationUrl);
}
