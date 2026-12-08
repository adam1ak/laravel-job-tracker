import { describe, expect, it } from 'vitest';
import { parseSalaryRangeFromText } from '../src/content/extractors/helpers';
import { extractJobOffer } from '../src/content/extractors/pipeline';
import { extractFromSemanticDom } from '../src/content/extractors/semanticDom';

function createHtmlDocument(html: string): Document {
  return new DOMParser().parseFromString(html, 'text/html');
}

describe('parseSalaryRangeFromText', () => {
  it('parses salary ranges and single amounts with currency', () => {
    expect(parseSalaryRangeFromText('14 000 \u2013 18 000 PLN')).toEqual({
      salaryMin: 14000,
      salaryMax: 18000,
      currency: 'PLN',
    });

    expect(parseSalaryRangeFromText('4 500 - 6 000 \u20AC')).toEqual({
      salaryMin: 4500,
      salaryMax: 6000,
      currency: 'EUR',
    });

    expect(parseSalaryRangeFromText('12 000 z\u0142')).toEqual({
      salaryMin: 12000,
      salaryMax: 12000,
      currency: 'PLN',
    });

    expect(parseSalaryRangeFromText('100K USD / yr - 150K USD / yr')).toEqual({
      salaryMin: 100000,
      salaryMax: 150000,
      currency: 'USD',
    });

    expect(parseSalaryRangeFromText('17K z\u0142 / month - 43,3K z\u0142 / month')).toEqual({
      salaryMin: 17000,
      salaryMax: 43300,
      currency: 'PLN',
    });

    expect(parseSalaryRangeFromText('50 USD / hr - 80 USD / hr')).toEqual({
      salaryMin: 50,
      salaryMax: 80,
      currency: 'USD',
    });

    expect(parseSalaryRangeFromText('8 000 z\u0142 / yr - 13K z\u0142 / yr')).toEqual({
      salaryMin: 8000,
      salaryMax: 13000,
      currency: 'PLN',
    });

    expect(parseSalaryRangeFromText('10 - 15 days')).toEqual({
      salaryMin: null,
      salaryMax: null,
      currency: null,
    });

    expect(parseSalaryRangeFromText('2 - 3 years of experience')).toEqual({
      salaryMin: null,
      salaryMax: null,
      currency: null,
    });
  });
});

describe('semantic DOM extractor', () => {
  it('extracts LinkedIn offer without h1 using title and /company/ link', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>Frontend Developer | Seargin | LinkedIn</title>
        </head>
        <body>
          <main class="k3ifvv k3ikin">
            <a href="/company/seargin/"></a>
            <a href="/company/seargin/">Seargin</a>
            <div>Hybrid</div>
          </main>
        </body>
      </html>
    `);

    const offer = extractFromSemanticDom(doc, 'https://www.linkedin.com/jobs/view/123456/');

    expect(offer).toEqual({
      company: 'Seargin',
      position: 'Frontend Developer',
      url: 'https://www.linkedin.com/jobs/view/123456/',
      source: 'linkedin',
      workMode: 'hybrid',
      salaryMin: null,
      salaryMax: null,
      currency: null,
      method: 'semantic-dom',
    });
  });

  it('extracts NoFluffJobs offer using h1, /company/ link, title work mode and salary attribute', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>Praca Junior QA Specialist | Testing | MasterBorn | Zdalnie | No Fluff Jobs.</title>
        </head>
        <body>
          <main>
            <h1>Junior QA Specialist</h1>
            <a href="/company/masterborn">MasterBorn</a>
            <div data-cy="salary-info">10 000 - 14 000 PLN</div>
          </main>
        </body>
      </html>
    `);

    const offer = extractFromSemanticDom(doc, 'https://nofluffjobs.com/pl/job/junior-qa-masterborn');

    expect(offer).toEqual({
      company: 'MasterBorn',
      position: 'Junior QA Specialist',
      url: 'https://nofluffjobs.com/pl/job/junior-qa-masterborn',
      source: 'nofluff',
      workMode: 'remote',
      salaryMin: 10000,
      salaryMax: 14000,
      currency: 'PLN',
      method: 'semantic-dom',
    });
  });

  it('reads salary and work mode from OpenGraph meta description', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>PHP Developer | Acme | Jobs</title>
          <meta property="og:description" content="Fully remote, 12 000 - 16 000 PLN net" />
        </head>
        <body>
          <main><h1>PHP Developer</h1></main>
        </body>
      </html>
    `);

    const offer = extractFromSemanticDom(doc, 'https://careers.example.com/offer/1');

    expect(offer).toEqual({
      company: 'Acme',
      position: 'PHP Developer',
      url: 'https://careers.example.com/offer/1',
      source: 'other',
      workMode: 'remote',
      salaryMin: 12000,
      salaryMax: 16000,
      currency: 'PLN',
      method: 'semantic-dom',
    });
  });

  it('returns null for generic pages without company signal', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head><title>How to learn Laravel</title></head>
        <body><main><h1>How to learn Laravel</h1></main></body>
      </html>
    `);

    expect(extractFromSemanticDom(doc, 'https://blog.example.com/laravel')).toBeNull();
  });

  it('prefers JSON-LD over semantic DOM extractor in pipeline', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>DOM Title | DOM Corp | LinkedIn</title>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "JSON-LD Title",
              "hiringOrganization": { "name": "JSON-LD Corp" }
            }
          </script>
        </head>
        <body>
          <main>
            <h1>DOM Title</h1>
            <a href="/company/dom">DOM Corp</a>
          </main>
        </body>
      </html>
    `);

    const offer = extractJobOffer(doc, 'https://www.linkedin.com/jobs/view/123');

    expect(offer.method).toBe('json-ld');
    expect(offer.position).toBe('JSON-LD Title');
    expect(offer.company).toBe('JSON-LD Corp');
  });

  it('enriches JSON-LD offer with missing work mode and salary from DOM signals', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>Junior PHP Developer - Pracuj.pl</title>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "Junior PHP Developer",
              "hiringOrganization": { "name": "Acme Sp. z o.o." }
            }
          </script>
        </head>
        <body>
          <main>
            <h1>Junior PHP Developer</h1>
            <div>Praca hybrydowa</div>
            <div>11 000 - 14 000 PLN</div>
          </main>
        </body>
      </html>
    `);

    const offer = extractJobOffer(doc, 'https://www.pracuj.pl/praca/php,oferta,123');

    expect(offer).toEqual({
      company: 'Acme Sp. z o.o.',
      position: 'Junior PHP Developer',
      url: 'https://www.pracuj.pl/praca/php,oferta,123',
      source: 'pracuj',
      workMode: 'hybrid',
      salaryMin: 11000,
      salaryMax: 14000,
      currency: 'PLN',
      method: 'json-ld',
    });
  });

  it('ignores unrelated small <main> widget and reads work mode from offer heading scope', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>PHP Developer (m/k) - Pracuj.pl</title>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "PHP Developer (m/k)",
              "hiringOrganization": { "name": "UNITY-T GROUP" }
            }
          </script>
        </head>
        <body>
          <main>Jak korzysta Ci sie z naszego serwisu? Niedobrze Dobrze</main>
          <section>
            <h1>PHP Developer (m/k)</h1>
            <p>UNITY-T GROUP sp. z o.o. sp.k. Pulkownika Ryszarda Kuklinskiego 17, Krakow</p>
            <p>umowa o prace, umowa zlecenie, kontrakt b2b, pelny etat, praca hybrydowa, rekrutacja zdalna</p>
          </section>
        </body>
      </html>
    `);

    const offer = extractJobOffer(doc, 'https://www.pracuj.pl/praca/php-developer,oferta,123');

    expect(offer.workMode).toBe('hybrid');
    expect(offer.method).toBe('json-ld');
  });

  it('scopes LinkedIn split-pane extraction to the selected job panel rather than left results list', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>Software Engineer (Full-stack) | kapa.ai | LinkedIn</title>
        </head>
        <body>
          <main>
            <section>
              <p>Programista front-end, on-site or hybrid or remote</p>
              <article>
                <a href="/jobs/1">Junior Fullstack Developer</a>
                <span>Telemedi</span>
                <span>8 000 z\u0142 / yr - 13K z\u0142 / yr</span>
              </article>
            </section>
            <section>
              <a href="/company/kapa-ai/">kapa.ai</a>
              <div>Software Engineer (Full-stack)</div>
              <div>Polska - 100K USD / yr - 150K USD / yr - Fully remote</div>
              <p>Kapa makes technical knowledge instantly accessible through AI assistants for engineering teams worldwide.</p>
            </section>
          </main>
        </body>
      </html>
    `);

    const offer = extractJobOffer(
      doc,
      'https://www.linkedin.com/jobs/search-results/?currentJobId=4231621523',
    );

    expect(offer).toEqual({
      company: 'kapa.ai',
      position: 'Software Engineer (Full-stack)',
      url: 'https://www.linkedin.com/jobs/search-results/?currentJobId=4231621523',
      source: 'linkedin',
      workMode: 'remote',
      salaryMin: 100000,
      salaryMax: 150000,
      currency: 'USD',
      method: 'semantic-dom',
    });
  });

  it('inserts spaces between adjacent elements so glued DOM text still matches work mode', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>Frontend Engineer | SearchApi | LinkedIn</title>
        </head>
        <body>
          <div>
            <div><a href="/company/searchapi/">SearchApi</a></div>
            <div>Frontend Engineer</div>
            <div>Odpowiedzi zarzadzane poza LinkedIn</div>
            <div>Praca zdalna</div>
          </div>
        </body>
      </html>
    `);

    const offer = extractJobOffer(doc, 'https://www.linkedin.com/jobs/view/999/');

    expect(offer.company).toBe('SearchApi');
    expect(offer.workMode).toBe('remote');
  });

  it('prefers exact heading match over partial list heading in split-pane pages', () => {
    const doc = createHtmlDocument(`
      <!doctype html>
      <html>
        <head>
          <title>Praca w IT, High Touch Engineer</title>
          <script type="application/ld+json">
            {
              "@type": "JobPosting",
              "title": "High Touch Engineer",
              "hiringOrganization": { "name": "ESTARTA POLAND" }
            }
          </script>
        </head>
        <body>
          <div>
            <h1>Praca w IT, High Touch Engineer</h1>
            <div>${'Other offer '.repeat(600)}</div>
          </div>
          <section>
            <h2>High Touch Engineer</h2>
            <div>Company: ESTARTA POLAND</div>
            <div>working mode: hybrid</div>
          </section>
        </body>
      </html>
    `);

    const offer = extractJobOffer(doc, 'https://theprotocol.it/szczegoly/praca/high-touch');

    expect(offer.workMode).toBe('hybrid');
    expect(offer.method).toBe('json-ld');
  });
});
