import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHALLENGE_PARAM,
  MAX_ACERVO_SONG_ID,
  buildChallengeUrl,
  challengeShareText,
  decodeChallenge,
  encodeChallenge,
  readChallengeFromSearch,
  type Challenge
} from './challenge';

const challenge = (overrides: Partial<Challenge> = {}): Challenge => ({
  v: 1,
  songId: 123,
  partId: 2,
  title: 'Ação e Reação 🎸',
  artist: 'Björk',
  trackName: 'Guitarra — solo',
  score: 123456,
  accuracy: 92,
  nickname: 'João',
  ...overrides
});

const BASE64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

// Builds a code from raw bytes, to feed the decoder data that encodeChallenge never produces
const codeForBytes = (bytes: Uint8Array): string => {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const codeFor = (json: string): string => codeForBytes(new TextEncoder().encode(json));

const tuple = (overrides: Record<number, unknown> = {}): unknown[] => {
  const values: unknown[] = [1, 123, 2, 'Título', 'Artista', 'Faixa', 1000, 50, 'Leo'];
  for (const [index, value] of Object.entries(overrides)) values[Number(index)] = value;
  return values;
};

describe('encodeChallenge and decodeChallenge', () => {
  it('round-trips accents and emoji in a URL-safe code', () => {
    const code = encodeChallenge(challenge());
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeChallenge(code)).toEqual(challenge());
  });

  it('round-trips the offline demo and a challenge without nickname', () => {
    const demo = challenge({ songId: -1, partId: 0, nickname: null, score: 0, accuracy: 100, trackName: '' });
    expect(decodeChallenge(encodeChallenge(demo))).toEqual(demo);
    expect(decodeChallenge(encodeChallenge(challenge({ score: 10_000_000, accuracy: 0 }))))
      .toEqual(challenge({ score: 10_000_000, accuracy: 0 }));
  });

  it('encodes the documented compact tuple', () => {
    const expected = codeFor(JSON.stringify([1, 123, 2, 'Ação e Reação 🎸', 'Björk', 'Guitarra — solo', 123456, 92, 'João']));
    expect(encodeChallenge(challenge())).toBe(expected);
  });

  it('cleans what it can when encoding: unsafe characters, long text, invalid nickname', () => {
    const decoded = decodeChallenge(encodeChallenge(challenge({
      title: 'x'.repeat(200),
      artist: 'AC\u0000DC‮',
      nickname: 'Puta'
    })));
    expect(decoded?.title).toBe('x'.repeat(120));
    expect(decoded?.artist).toBe('ACDC');
    expect(decoded?.nickname).toBeNull();
    expect(decodeChallenge(encodeChallenge(challenge({ nickname: '  João   Silva ' })))?.nickname).toBe('João Silva');
  });

  it('keeps worst-case multi-byte challenges under the link limit', () => {
    const emoji = '🎸'.repeat(120);
    // Latin-1 letters take 2 bytes in UTF-8, the most a character of a valid nickname can take
    const longestNickname = 'Ç'.repeat(20);
    const huge = challenge({
      songId: MAX_ACERVO_SONG_ID, title: emoji, artist: emoji, trackName: emoji, nickname: longestNickname
    });
    const code = encodeChallenge(huge);
    expect(code.length).toBeLessThanOrEqual(2000);
    const decoded = decodeChallenge(code);
    expect(decoded).toMatchObject({ songId: MAX_ACERVO_SONG_ID, score: 123456, nickname: longestNickname });
    // Shortened to fit, never emptied
    const titleLength = Array.from(decoded?.title ?? '').length;
    expect(titleLength).toBeGreaterThan(0);
    expect(titleLength).toBeLessThan(120);
    expect(emoji.startsWith(decoded?.title ?? 'x')).toBe(true);
  });

  it('throws RangeError when the song text holds a link, a domain or a blocked term', () => {
    for (const text of ['Visite golpe.com', 'https://x.y', 'http://x', 'www.premio', 'pix@golpe', 'PRGB Oficial',
      'Nazi Punks', 'FilhoDaPuta']) {
      for (const field of ['title', 'artist', 'trackName'] as const) {
        expect(() => encodeChallenge(challenge({ [field]: text })), `${field}: ${text}`).toThrow(RangeError);
      }
    }
    // Checked after cleaning: removing an invisible character must not reveal a domain
    expect(() => encodeChallenge(challenge({ title: 'golpe\u200B.com' }))).toThrow(RangeError);
    // Text beyond the 120 characters that go into the link is not checked: it is not in the link
    expect(decodeChallenge(encodeChallenge(challenge({ title: `${'x'.repeat(120)} golpe.com` })))?.title)
      .toBe('x'.repeat(120));
  });

  it('throws RangeError for numbers outside the rules', () => {
    const invalid: Partial<Challenge>[] = [
      { score: -1 }, { score: 10_000_001 }, { score: 1.5 }, { accuracy: 101 }, { accuracy: 92.5 },
      { songId: 0 }, { songId: -2 }, { partId: -1 }, { partId: Number.NaN }
    ];
    for (const overrides of invalid) {
      expect(() => encodeChallenge(challenge(overrides)), JSON.stringify(overrides)).toThrow(RangeError);
    }
  });
});

describe('decodeChallenge strictness', () => {
  it('accepts hand-built tuples in the same format', () => {
    expect(decodeChallenge(codeFor(JSON.stringify(tuple())))).toEqual({
      v: 1, songId: 123, partId: 2, title: 'Título', artist: 'Artista', trackName: 'Faixa', score: 1000, accuracy: 50, nickname: 'Leo'
    });
  });

  it('rejects empty, oversized or non-base64url codes', () => {
    const valid = encodeChallenge(challenge());
    for (const code of ['', 'A'.repeat(2001), `${valid}=`, `${valid}==`, valid.replace(/^./, '+'), `/${valid}`, `${valid} `, 'é']) {
      expect(decodeChallenge(code), code.slice(0, 20)).toBeNull();
    }
    // Valid content, but a code longer than 2000 characters is refused before decoding
    const giant = codeFor(JSON.stringify(tuple({
      1: MAX_ACERVO_SONG_ID, 3: '🎸'.repeat(120), 4: '🎸'.repeat(120), 5: '🎸'.repeat(120), 8: 'Ç'.repeat(20)
    })));
    expect(giant.length).toBeGreaterThan(2000);
    expect(decodeChallenge(giant)).toBeNull();
  });

  it('rejects truncated codes', () => {
    const code = encodeChallenge(challenge());
    for (let cut = 1; cut <= 8; cut++) expect(decodeChallenge(code.slice(0, -cut)), String(cut)).toBeNull();
  });

  it('never throws or returns invalid data for tampered codes', () => {
    const code = encodeChallenge(challenge());
    let rejected = 0;
    for (let index = 0; index < code.length; index++) {
      for (const char of 'Az0-_') {
        if (code[index] === char) continue;
        const result = decodeChallenge(code.slice(0, index) + char + code.slice(index + 1));
        if (result === null) rejected++;
        // Anything accepted must be a fully valid challenge: re-encoding gives it back unchanged
        else expect(decodeChallenge(encodeChallenge(result))).toEqual(result);
      }
    }
    expect(rejected).toBeGreaterThan(0);
  });

  it('rejects non-canonical encodings: stray bits, BOM, whitespace, escapes, number formats', () => {
    // 1 leftover byte: the last character carries 2 data bits and 4 bits that must be zero
    let title = 'T';
    while (new TextEncoder().encode(JSON.stringify(tuple({ 3: title }))).length % 3 !== 1) title += 'x';
    const canonical = codeFor(JSON.stringify(tuple({ 3: title })));
    expect(decodeChallenge(canonical)).not.toBeNull();
    const lastIndex = BASE64URL_ALPHABET.indexOf(canonical.slice(-1));
    expect(lastIndex % 16).toBe(0);
    const strayBits = canonical.slice(0, -1) + BASE64URL_ALPHABET[lastIndex + 1];
    expect(decodeChallenge(strayBits)).toBeNull();

    const json = JSON.stringify(tuple());
    expect(decodeChallenge(codeFor(`﻿${json}`))).toBeNull();
    expect(decodeChallenge(codeFor(JSON.stringify(tuple(), null, 1)))).toBeNull();
    expect(decodeChallenge(codeFor(json.replace('Título', 'T\\u00edtulo')))).toBeNull();
    expect(decodeChallenge(codeFor(json.replace(',1000,', ',1e3,')))).toBeNull();
    expect(decodeChallenge(codeFor(json.replace(',2,', ',-0,')))).toBeNull();
  });

  it('rejects invalid UTF-8 and non-JSON content', () => {
    expect(decodeChallenge(codeForBytes(new Uint8Array([0x5b, 0xff, 0x5d])))).toBeNull();
    expect(decodeChallenge(codeFor('not json'))).toBeNull();
  });

  it('rejects JSON with the wrong shape or types', () => {
    const wrong: unknown[] = [
      { v: 1, songId: 123 },
      tuple().slice(0, 8),
      [...tuple(), 'extra'],
      tuple({ 0: 2 }), tuple({ 0: '1' }),
      tuple({ 1: '123' }), tuple({ 1: 0 }), tuple({ 1: -2 }), tuple({ 1: 1.5 }),
      tuple({ 2: -1 }), tuple({ 2: '0' }),
      tuple({ 3: 5 }), tuple({ 3: null }), tuple({ 4: [] }), tuple({ 5: {} }),
      tuple({ 6: -1 }), tuple({ 6: 10_000_001 }), tuple({ 6: 1.5 }), tuple({ 6: '100' }),
      tuple({ 7: 101 }), tuple({ 7: -1 }), tuple({ 7: 92.5 }),
      tuple({ 8: 42 }), tuple({ 8: true }), tuple({ 8: {} })
    ];
    for (const data of wrong) expect(decodeChallenge(codeFor(JSON.stringify(data))), JSON.stringify(data)).toBeNull();
  });

  it('rejects long text, control characters, bidi overrides and lone surrogates', () => {
    for (const text of ['x'.repeat(121), 'a\u0007b', 'a\nb', 'a‮b', 'a⁦b', '\ud800']) {
      expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 3: text })))), JSON.stringify(text)).toBeNull();
    }
    expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 3: '🎸'.repeat(120) }))))?.title).toBe('🎸'.repeat(120));
  });

  it('rejects invisible characters: zero-width, bidi marks, word joiners, BOM and Hangul fillers', () => {
    const invisible = ['\u200B', '\u200C', '\u200D', '\u200E', '\u200F', '\u061C', '\uFEFF', '\u2060', '\u2061',
      '\u2062', '\u2063', '\u2064', '\u3164', '\uFFA0', '\u115F', '\u1160'];
    for (const char of invisible) {
      const label = `U+${char.codePointAt(0)?.toString(16).toUpperCase()}`;
      for (const index of [3, 4, 5]) {
        expect(decodeChallenge(codeFor(JSON.stringify(tuple({ [index]: `a${char}b` })))), label).toBeNull();
      }
      // The encoder removes them instead
      expect(decodeChallenge(encodeChallenge(challenge({ title: `a${char}b` })))?.title, label).toBe('ab');
    }
  });

  it('rejects the whole challenge when the song text holds a link or a domain', () => {
    for (const text of ['https://golpe.example', 'http://x', 'HTTPS://X', 'www.premio', 'WWW.Premio', 'pix@golpe',
      'Ganhe em golpe.com', 'golpe.net', 'golpe.org', 'golpe.br', 'site.com.br', 'x.io', 'x.app', 'x.xyz', 'x.me',
      'x.link', 'x.gg', 'x.info', 'x.biz', 'x.site', 'x.online', 'x.shop', 'x.store', 'Ação.COM', 'meu-premio.com',
      'ｇｏｌｐｅ．ｃｏｍ']) {
      for (const index of [3, 4, 5]) {
        expect(decodeChallenge(codeFor(JSON.stringify(tuple({ [index]: text })))), `${index}: ${text}`).toBeNull();
      }
    }
  });

  it('rejects the whole challenge when the song text holds a blocked term', () => {
    for (const text of ['Puta', 'FilhoDaPuta', 'PRGB Oficial', 'Admin', 'Nazi Punks']) {
      for (const index of [3, 4, 5]) {
        expect(decodeChallenge(codeFor(JSON.stringify(tuple({ [index]: text })))), `${index}: ${text}`).toBeNull();
      }
    }
  });

  it('keeps song text with dots, abbreviations and words that only look like terms', () => {
    for (const text of ["Sgt. Exemplo", 'Vol. 1', 'St. Exemplo', 'AB/CD', 'Mr. Exemplo', 'Disputa', 'Spice Mix',
      'Bostaph', 'The Com Band', 'Brasil.Rock']) {
      expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 3: text }))))?.title, text).toBe(text);
    }
  });

  it('drops a nickname that is a domain but keeps the challenge', () => {
    for (const nickname of ['golpe.com', 'www.premio', 'pix.com.br']) {
      const decoded = decodeChallenge(codeFor(JSON.stringify(tuple({ 8: nickname }))));
      expect(decoded, nickname).not.toBeNull();
      expect(decoded?.nickname, nickname).toBeNull();
      expect(decodeChallenge(encodeChallenge(challenge({ nickname })))?.nickname, nickname).toBeNull();
    }
    expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 8: 'joao.silva' }))))?.nickname).toBe('joao.silva');
  });

  it('drops an offensive or invalid nickname but keeps the challenge', () => {
    for (const nickname of ['Puta', 'Admin1', 'ab', 'Leo!', 'x'.repeat(21)]) {
      const decoded = decodeChallenge(codeFor(JSON.stringify(tuple({ 8: nickname }))));
      expect(decoded, nickname).not.toBeNull();
      expect(decoded?.nickname, nickname).toBeNull();
    }
    expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 8: ' João ' }))))?.nickname).toBe('João');
    expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 8: null }))))?.nickname).toBeNull();
  });
});

describe('links', () => {
  afterEach(() => { vi.unstubAllEnvs(); });

  it('builds a clean link that reads back to the same challenge', () => {
    const url = buildChallengeUrl('https://prgb.vercel.app/jogar?musica=1&x=2#topo', challenge());
    expect(url).toBe(`https://prgb.vercel.app/jogar?${CHALLENGE_PARAM}=${encodeChallenge(challenge())}`);
    expect(readChallengeFromSearch(new URL(url).search)).toEqual(challenge());
    expect(buildChallengeUrl('/', challenge())).toMatch(/^\/\?desafio=[A-Za-z0-9_-]+$/);
  });

  it('reads the challenge with or without "?" and next to other params', () => {
    const code = encodeChallenge(challenge());
    expect(readChallengeFromSearch(`desafio=${code}`)).toEqual(challenge());
    expect(readChallengeFromSearch(`?utm=zap&desafio=${code}&x=1`)).toEqual(challenge());
  });

  it('drops a challenge of a downloaded song when the external catalog is off, and only that one', () => {
    vi.stubEnv('VITE_ACERVO_ENABLED', 'false');
    const search = (songId: number) => `?desafio=${encodeChallenge(challenge({ songId, partId: 0 }))}`;
    expect(readChallengeFromSearch(search(123))).toBeNull();
    expect(readChallengeFromSearch(search(-1))?.songId).toBe(-1);
    expect(readChallengeFromSearch(search(-200010))?.songId).toBe(-200010);
    expect(readChallengeFromSearch(search(-1000))?.songId).toBe(-1000);
    vi.stubEnv('VITE_ACERVO_ENABLED', 'true');
    expect(readChallengeFromSearch(search(123))?.songId).toBe(123);
  });

  it('refuses a song id that is no real id, so a link cannot send the app to the provider with it', () => {
    for (const songId of [MAX_ACERVO_SONG_ID + 1, 9e15, Number.MAX_SAFE_INTEGER]) {
      expect(() => encodeChallenge(challenge({ songId })), String(songId)).toThrow(RangeError);
      const tuple = [1, songId, 0, 't', 'a', 'n', 1, 1, null];
      const code = btoa(JSON.stringify(tuple)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      expect(readChallengeFromSearch(`?desafio=${code}`), String(songId)).toBeNull();
    }
    expect(encodeChallenge(challenge({ songId: MAX_ACERVO_SONG_ID }))).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('ignores missing, empty, repeated or broken params', () => {
    const code = encodeChallenge(challenge());
    for (const search of ['', '?', '?outro=1', '?desafio=', `?desafio=${code}&desafio=${code}`, '?desafio=%%%',
      `?desafio=${'A'.repeat(5000)}`]) {
      expect(readChallengeFromSearch(search), search.slice(0, 30)).toBeNull();
    }
  });
});

describe('challengeShareText', () => {
  it('writes a pt-BR invitation with score, song, accuracy and link', () => {
    const url = 'https://prgb.vercel.app/?desafio=abc';
    expect(challengeShareText(challenge(), url)).toBe(
      '🎸 Desafio PRGB: fiz 123.456 pontos em “Ação e Reação 🎸” (Björk), com 92% de precisão. '
      + `Consegue me superar? ${url}`
    );
    expect(challengeShareText(challenge({ artist: '' }), url)).toContain('em “Ação e Reação 🎸”, com');
  });
});

describe('exercises', () => {
  it('carries an exercise through a link', () => {
    const sent = challenge({ songId: -1600, partId: 7, title: 'Escala maior em G', artist: 'Exercício original', trackName: 'Sobe e desce' });
    expect(decodeChallenge(encodeChallenge(sent))).toEqual({ ...sent, nickname: 'João' });
  });

  it('still refuses other negative ids', () => {
    expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 1: -2 }))))).toBeNull();
    expect(decodeChallenge(codeFor(JSON.stringify(tuple({ 1: -999 }))))).toBeNull();
  });
});
