import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const publicFile = (path: string) => readFileSync(fileURLToPath(new URL(`../public/${path}`, import.meta.url)));
const page = publicFile('apoie/index.html').toString('utf8');

describe('donation page', () => {
  // This exact image was decoded and checked: the owner's random Pix key and name. A new one needs the same check.
  it('keeps the verified QR code image', () => {
    expect(createHash('sha256').update(publicFile('apoie/pix.png')).digest('hex')).toBe('829ad1b422be21b1ce196868bb9b81095acf29fb6189bd45b828f8b556484a2a');
  });

  it('copies a code with the owner key, the owner name and matching check digits', () => {
    const code = /const code = '([^']+)'/.exec(publicFile('apoie/copiar.js').toString('utf8'))![1];
    // CRC16-CCITT, the check digits at the end of every Pix code
    let crc = 0xffff;
    for (const byte of new TextEncoder().encode(code.slice(0, -4))) {
      crc ^= byte << 8;
      for (let bit = 0; bit < 8; bit += 1) crc = (crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff;
    }
    expect(code.slice(-4)).toBe(crc.toString(16).toUpperCase().padStart(4, '0'));
    expect(code).toContain('0f2a3926-e605-47b7-b398-3a9b2dba6637');
    expect(code).toContain('LEONAM CANDIDO DA SILVA');
  });

  it('names who receives, writes no Pix code, and is never answered with the app shell', () => {
    expect(page).toContain('Leonam Candido da Silva');
    expect(page).not.toMatch(/br.gov.bcb.pix|<script>| style=|<style/);
    expect(publicFile('sw.js').toString('utf8')).toMatch(/const STATIC_PAGES = .*apoie/);
  });
});
