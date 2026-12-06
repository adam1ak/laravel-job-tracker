import { describe, expect, it } from 'vitest';
import { getPageSnapshot } from '../src/content/index';

describe('extension test setup', () => {
  it('reads title and url from document in jsdom', () => {
    document.title = '  Junior PHP Developer - Acme  ';

    const snapshot = getPageSnapshot(document, 'https://justjoin.it/job-offer/acme-php');

    expect(snapshot).toEqual({
      title: 'Junior PHP Developer - Acme',
      url: 'https://justjoin.it/job-offer/acme-php',
    });
  });
});
