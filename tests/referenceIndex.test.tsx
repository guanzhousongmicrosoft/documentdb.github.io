import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const pathname = vi.hoisted(() => ({ value: '' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

import Index from '../app/components/Index';

const operators = '/docs/reference/operators';
const types = [{
  title: 'Operators',
  href: operators,
  categories: [
    { title: 'Accumulators', href: `${operators}/accumulators`, items: [['$avg', '$avg'], ['$bucketAuto', '$bucketauto']] as [string, string][] },
    { title: 'Bitwise', href: `${operators}/bitwise`, items: [['$bitAnd', '$bitand']] as [string, string][] },
  ],
}];

function render(path: string) {
  pathname.value = path;
  return renderToStaticMarkup(createElement(Index, { types }));
}

const currentLinks = (path: string) =>
  [...render(path).matchAll(/<a[^>]*aria-current="page"[^>]*>([^<]*)<\/a>/g)].map((match) => match[1]);

describe('Reference sidebar current page', () => {
  // trailingSlash: true serves every page at "/x/"; the static render sees "%24", the browser "$"
  it('marks exactly the current entry', () => {
    expect(currentLinks('/docs/reference/operators/accumulators/%24avg/')).toEqual(['$avg']);
    expect(currentLinks('/docs/reference/operators/accumulators/$avg/')).toEqual(['$avg']);
    expect(currentLinks('/docs/reference/operators/accumulators/')).toEqual(['Accumulators']);
    expect(currentLinks('/docs/reference/operators/')).toEqual(['Operators']);
    expect(currentLinks('/docs/reference/')).toEqual(['Query language']);
  });

  it('puts only the open category into the page, with links to the files behind the names', () => {
    const html = render('/docs/reference/operators/accumulators/$avg/');
    expect(html).toMatch(/<a[^>]*href="\/docs\/reference\/operators\/accumulators\/\$bucketauto"[^>]*>\$bucketAuto<\/a>/);
    expect(html).not.toContain('$bitAnd');
    expect(html.match(/aria-expanded="true" aria-label="Accumulators, 2 pages"/g)).toHaveLength(1);
    expect(html.match(/aria-expanded="false" aria-label="Bitwise, 1 page"/g)).toHaveLength(1);
  });
});
