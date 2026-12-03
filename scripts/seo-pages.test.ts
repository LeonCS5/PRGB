import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SEO_PAGES, renderPage, renderSitemap } from './seo-pages';

const publicPath = (path: string) => fileURLToPath(new URL(`../public/${path}`, import.meta.url));
const files = [
  ...SEO_PAGES.map((page) => ({ path: `${page.path.slice(1)}index.html`, content: renderPage(page) })),
  { path: 'sitemap.xml', content: renderSitemap() },
];

describe('static pages for search engines', () => {
  it.each(files)('public/$path matches the app data', ({ path, content }) => {
    if (process.env.UPDATE_SEO) {
      mkdirSync(dirname(publicPath(path)), { recursive: true });
      writeFileSync(publicPath(path), content);
    }
    expect(readFileSync(publicPath(path), 'utf8').replaceAll('\r\n', '\n')).toBe(content);
  });

  it('run no script and use no inline style, as the CSP requires', () => {
    for (const page of SEO_PAGES) expect(renderPage(page)).not.toMatch(/<script|<style| style=/);
  });

  it('have their own title and a description short enough for a search result', () => {
    expect(new Set(SEO_PAGES.map((page) => page.title)).size).toBe(SEO_PAGES.length);
    for (const page of SEO_PAGES) expect(page.description.length, page.path).toBeLessThanOrEqual(160);
  });

  it('are left to the network by the service worker, never answered with the app shell', () => {
    const worker = readFileSync(publicPath('sw.js'), 'utf8');
    const pattern = new RegExp(/const STATIC_PAGES = \/(.*)\/\r?\n/.exec(worker)![1]);
    for (const page of SEO_PAGES) expect(pattern.test(page.path), page.path).toBe(true);
    expect(pattern.test('/')).toBe(false);
  });
});
