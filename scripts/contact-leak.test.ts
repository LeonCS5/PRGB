import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { contactEmail } from '../src/content/contact';

// The needles are derived at run time, so this file does not hold the address either
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SKIPPED = /^(node_modules|dist.*|test-results|playwright-report|blob-report|\.env.*)$/;
const SCANNED_DOT_FOLDERS = ['.well-known', '.github'];

const files = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
  if (SKIPPED.test(entry.name)) return [];
  const path = join(folder, entry.name);
  if (!entry.isDirectory()) return [path];
  return entry.name.startsWith('.') && !SCANNED_DOT_FOLDERS.includes(entry.name) ? [] : files(path);
});

const reverse = (text: string): string => [...text].reverse().join('');
const [user, domain] = contactEmail().split('@');
const provider = `@${domain.split('.')[0]}`;
const NEEDLES = [user, provider].flatMap((needle) => [needle, reverse(needle)]);

describe('contact address in the repository', () => {
  const all = files(ROOT).map((path) => relative(ROOT, path).replaceAll('\\', '/'));

  it('is not written in plain text or reversed, in src/, public/ or any other source folder', () => {
    for (const folder of ['src/', 'public/']) expect(all.some((file) => file.startsWith(folder)), folder).toBe(true);
    expect(all).toContain('public/.well-known/security.txt');
    const leaks = all.filter((file) => {
      const text = readFileSync(join(ROOT, file), 'latin1').toLowerCase();
      return NEEDLES.some((needle) => text.includes(needle));
    });
    expect(leaks).toEqual([]);
  });

  it('is replaced in security.txt by the private report form of the repository', () => {
    const security = readFileSync(join(ROOT, 'public/.well-known/security.txt'), 'utf8');
    expect(security).toMatch(/^Contact: https:\/\/github\.com\/LeonCS5\/PRGB\/security\/advisories\/new\r?$/m);
    expect(security).not.toContain('mailto:');
    expect(security).toMatch(/^Expires: /m);
  });
});
