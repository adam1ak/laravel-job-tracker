import { describe, expect, it } from 'vitest';
import {
  detectSourceFromUrl,
  detectWorkModeFromText,
  normalizeCurrency,
} from '../src/content/extractors/helpers';
import { extractFromJsonLd } from '../src/content/extractors/jsonLd';
import { extractJobOffer } from '../src/content/extractors/pipeline';

function createHtmlDocument(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('extractor helpers', () => {
  it('maps known job board domains to ApplicationSource and unknown ones to other', () => {
    expect(detectSourceFromUrl('https://justjoin.it/job-offer/acme-php')).toBe('justjoin');
    expect(detectSourceFromUrl('https://nofluffjobs.com/pl/job/php-dev')).toBe('nofluff');
    expect(detectSourceFromUrl('https://www.pracuj.pl/praca/php,oferta,123')).toBe('pracuj');
    expect(detectSourceFromUrl('https://www.linkedin.com/jobs/view/123456')).toBe('linkedin');
    expect(detectSourceFromUrl('https://theprotocol.it/szczegoly/praca/php')).toBe('other');
    expect(detectSourceFromUrl('https://evil.com/redirect?from=justjoin.it')).toBe('other');
    expect(detectSourceFromUrl('not-a-valid-url')).toBe('other');
  });

  it('normalizes currency symbols and rejects invalid values', () => {
    expect(normalizeCurrency('pln')).toBe('PLN');
    expect(normalizeCurrency('z\u0142')).toBe('PLN');
    expect(normalizeCurrency('\u20AC')).toBe('EUR');
    expect(normalizeCurrency('US DOLLARS')).toBeNull();
  });

  it('detects work mode with hybrid priority and word boundaries', () => {
    expect(detectWorkModeFromText('TELECOMMUTE')).toBe('remote');
    expect(detectWorkModeFromText('Fully remote')).toBe('remote');
    expect(detectWorkModeFromText('Remote-first')).toBe('remote');
    expect(detectWorkModeFromText('100% remote')).toBe('remote');
    expect(detectWorkModeFromText('WFH')).toBe('remote');
    expect(detectWorkModeFromText('Praca zdalna')).toBe('remote');

    expect(detectWorkModeFromText('Hybrid 2 days/week')).toBe('hybrid');
    expect(detectWorkModeFromText('Praca hybrydowa')).toBe('hybrid');
    expect(detectWorkModeFromText('Remote or hybrid')).toBe('hybrid');
    expect(detectWorkModeFromText('Partially remote')).toBe('hybrid');

    expect(detectWorkModeFromText('Praca stacjonarna')).toBe('office');
    expect(detectWorkModeFromText('Work from office')).toBe('office');
    expect(detectWorkModeFromText('In-office')).toBe('office');
    expect(detectWorkModeFromText('On site')).toBe('office');

    expect(detectWorkModeFromText('awfhx')).toBe('unknown');
    expect(detectWorkModeFromText('Backend Developer')).toBe('unknown');
  });
});

describe('JSON-LD JobPosting extractor', () => {
  it('extracts offer details from a single JobPosting JSON-LD block', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "JobPosting",
              "title": "  Junior PHP / Laravel Developer  ",
              "hiringOrganization": {
                "@type": "Organization",
                "name": "Acme Labs"
              },
              "jobLocationType": "TELECOMMUTE",
              "baseSalary": {
                "@type": "MonetaryAmount",
                "currency": "PLN",
                "value": {
                  "@type": "QuantitativeValue",
                  "minValue": 9000,
                  "maxValue": 12000
                }
              }
            }
          </script>
        </head>
        <body></body>
      </html>
    `);

    const offer = extractFromJsonLd(doc, 'https://justjoin.it/job-offer/acme-laravel');

    expect(offer).toEqual({
      company: 'Acme Labs',
      position: 'Junior PHP / Laravel Developer',
      url: 'https://justjoin.it/job-offer/acme-laravel',
      source: 'justjoin',
      workMode: 'remote',
      salaryMin: 9000,
      salaryMax: 12000,
      currency: 'PLN',
      method: 'json-ld',
    });
  });

  it('extracts JobPosting from @graph and skips malformed JSON-LD scripts', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <script type="application/ld+json">{ invalid json here</script>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@graph": [
                { "@type": "BreadcrumbList" },
                {
                  "@type": "JobPosting",
                  "title": "PHP Developer (Hybrid)",
                  "hiringOrganization": { "name": "Beta Sp. z o.o." },
                  "baseSalary": [
                    {
                      "@type": "MonetaryAmount",
                      "currency": "eur",
                      "value": { "value": "3500" }
                    }
                  ]
                }
              ]
            }
          </script>
        </head>
        <body></body>
      </html>
    `);

    const offer = extractFromJsonLd(doc, 'https://theprotocol.it/szczegoly/praca/beta-php');

    expect(offer).toEqual({
      company: 'Beta Sp. z o.o.',
      position: 'PHP Developer (Hybrid)',
      url: 'https://theprotocol.it/szczegoly/praca/beta-php',
      source: 'other',
      workMode: 'hybrid',
      salaryMin: 3500,
      salaryMax: 3500,
      currency: 'EUR',
      method: 'json-ld',
    });
  });

  it('extracts flat MonetaryAmount baseSalary without nested value object', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "http://schema.org",
              "@type": "JobPosting",
              "title": "Senior PHP Developer",
              "hiringOrganization": { "name": "Acme Labs" },
              "baseSalary": {
                "@context": "http://schema.org",
                "@type": "MonetaryAmount",
                "minValue": 16000,
                "maxValue": 18000,
                "currency": "PLN"
              }
            }
          </script>
        </head>
        <body></body>
      </html>
    `);

    const offer = extractFromJsonLd(doc, 'https://justjoin.it/job-offer/acme-php');

    expect(offer?.salaryMin).toBe(16000);
    expect(offer?.salaryMax).toBe(18000);
    expect(offer?.currency).toBe('PLN');
  });

  it('falls back to document title and url when no JobPosting is present', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>  Senior Laravel Engineer - Remote  </title>
        </head>
        <body><h1>Offer</h1></body>
      </html>
    `);

    const offer = extractJobOffer(doc, 'https://careers.example.com/jobs/laravel');

    expect(offer).toEqual({
      company: '',
      position: 'Senior Laravel Engineer - Remote',
      url: 'https://careers.example.com/jobs/laravel',
      source: 'other',
      workMode: 'remote',
      salaryMin: null,
      salaryMax: null,
      currency: null,
      method: 'fallback',
    });
  });
});
