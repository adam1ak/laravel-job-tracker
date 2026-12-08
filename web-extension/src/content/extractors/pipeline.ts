import type { ExtractedJobOffer } from '../../shared/types';
import { extractFallback } from './fallback';
import { extractFromJsonLd } from './jsonLd';

export function extractJobOffer(doc: Document, locationUrl: string): ExtractedJobOffer {
  const fromJsonLd = extractFromJsonLd(doc, locationUrl);

  if (fromJsonLd !== null) {
    return fromJsonLd;
  }

  return extractFallback(doc, locationUrl);
}
