import { describe, expect, it, vi } from 'vitest';
import { contactEmail, openContactMail } from './contact';

describe('contact address', () => {
  it('is rebuilt as a well-formed address', () => {
    expect(contactEmail()).toMatch(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/);
  });

  it('opens the mail program with that address', () => {
    const open = vi.fn();
    openContactMail(open);
    expect(open).toHaveBeenCalledExactlyOnceWith(`mailto:${contactEmail()}`);
  });
});
