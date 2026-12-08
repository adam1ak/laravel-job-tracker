import type { ExtractedJobOffer } from '../../shared/types';
import { detectSourceFromUrl, detectWorkModeFromText, normalizeText } from './helpers';

export function extractFallback(doc: Document, locationUrl: string): ExtractedJobOffer {
  const title = normalizeText(doc.title);

  return {
    company: '',
    position: title,
    url: locationUrl,
    source: detectSourceFromUrl(locationUrl),
    workMode: detectWorkModeFromText(title),
    salaryMin: null,
    salaryMax: null,
    currency: null,
    method: 'fallback',
  };
}
