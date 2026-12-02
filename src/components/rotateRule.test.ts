import { describe, expect, it } from 'vitest';
import { PORTRAIT_PHONE_QUERY, rotateNoticeKind, type RotateNoticeFacts } from './rotateRule';

const phone: RotateNoticeFacts = { portraitPhone: true, dismissed: false, online: false, finished: false };

describe('the notice that asks to turn the phone', () => {
  it('holds the song on a phone held upright', () => {
    expect(rotateNoticeKind(phone)).toBe('block');
  });

  it('never shows anywhere else', () => {
    expect(rotateNoticeKind({ ...phone, portraitPhone: false })).toBe('none');
    expect(rotateNoticeKind({ ...phone, portraitPhone: false, online: true })).toBe('none');
  });

  it('goes away with "Tocar assim mesmo" and over a finished run', () => {
    expect(rotateNoticeKind({ ...phone, dismissed: true })).toBe('none');
    expect(rotateNoticeKind({ ...phone, finished: true })).toBe('none');
  });

  it('only hints in an online duo, whose clock is shared', () => {
    expect(rotateNoticeKind({ ...phone, online: true })).toBe('hint');
    expect(rotateNoticeKind({ ...phone, online: true, dismissed: true })).toBe('none');
  });

  it('asks for portrait, a width under 600 px and a finger: tablets and desktops fail one of them', () => {
    expect(PORTRAIT_PHONE_QUERY).toBe('(orientation: portrait) and (max-width: 599.98px) and (pointer: coarse)');
  });
});
