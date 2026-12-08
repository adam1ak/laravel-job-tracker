import type { FetchLike } from '../shared/api';
import type { ExtractedJobOffer } from '../shared/types';
import { extractFromJsonLd } from './extractors/jsonLd';
import {
  enrichOfferWithPageSignals,
  extractJobOffer,
  isJsonLdFreshForDocument,
} from './extractors/pipeline';

export async function extractCurrentPageOffer(
  doc: Document = document,
  locationUrl: string = window.location.href,
  fetchFn: FetchLike = fetch,
): Promise<ExtractedJobOffer> {
  const fromJsonLd = extractFromJsonLd(doc, locationUrl);

  if (fromJsonLd !== null && !isJsonLdFreshForDocument(fromJsonLd, doc)) {
    try {
      const response = await fetchFn(locationUrl, { credentials: 'include' });

      if (response.ok) {
        const html = await response.text();
        const freshDoc = new DOMParser().parseFromString(html, 'text/html');
        const freshOffer = extractFromJsonLd(freshDoc, locationUrl);

        if (freshOffer !== null) {
          return enrichOfferWithPageSignals(freshOffer, doc);
        }
      }
    } catch {
      // Fall through to standard DOM extraction if background fetch fails
    }
  }

  return extractJobOffer(doc, locationUrl);
}
