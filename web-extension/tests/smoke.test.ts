import { describe, expect, it, vi } from 'vitest';
import { extractCurrentPageOffer } from '../src/content/index';
import type { FetchLike } from '../src/shared/api';

describe('content script entry point', () => {
  it('extracts fallback offer from current jsdom document', async () => {
    document.title = '  Junior PHP Developer - Acme  ';
    document.body.innerHTML = '<h1>Junior PHP Developer</h1>';

    const offer = await extractCurrentPageOffer();

    expect(offer.position).toBe('Junior PHP Developer - Acme');
    expect(offer.method).toBe('fallback');
  });

  it('silently fetches fresh SSR HTML when SPA JSON-LD is stale', async () => {
    const staleDoc = new DOMParser().parseFromString(
      `<!doctype html>
      <html>
        <head>
          <title>Praca w bran\u017Cy IT, Analityk Biznesowy - theprotocol.it</title>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "Senior System Analyst",
              "hiringOrganization": { "name": "Old Corp" }
            }
          </script>
        </head>
        <body><h1>Analityk Biznesowy</h1></body>
      </html>`,
      'text/html',
    );

    const freshHtml = `<!doctype html>
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "Analityk Biznesowy",
              "hiringOrganization": { "name": "Fresh Corp" },
              "baseSalary": {
                "@type": "MonetaryAmount",
                "minValue": 14000,
                "maxValue": 18000,
                "currency": "PLN"
              }
            }
          </script>
        </head>
        <body></body>
      </html>`;

    const fetchMock = vi.fn<FetchLike>().mockResolvedValue(new Response(freshHtml, { status: 200 }));

    const offer = await extractCurrentPageOffer(
      staleDoc,
      'https://theprotocol.it/praca/analityk-biznesowy,oferta,123',
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledWith(
      'https://theprotocol.it/praca/analityk-biznesowy,oferta,123',
      { credentials: 'include' },
    );
    expect(offer.position).toBe('Analityk Biznesowy');
    expect(offer.company).toBe('Fresh Corp');
    expect(offer.salaryMin).toBe(14000);
    expect(offer.salaryMax).toBe(18000);
    expect(offer.method).toBe('json-ld');
  });
});
