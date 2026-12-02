// The contact address is never written as text, in the sources or in the published files, so harvesters that read them
// don't find it. Each number is a character code plus SHIFT; the address only exists after a call, and the UI only
// calls it after a click. This hides it from robots, not from people. scripts/contact-leak.test.ts guards it.
const SHIFT = 11;
const CODES: readonly number[] = [
  116, 121, 127, 112, 125, 121, 127, 128, 113, 108, 123, 123,
  119, 116, 63, 75, 114, 120, 108, 116, 119, 57, 110, 122,
  120
];

export const contactEmail = (): string => CODES.map((code) => String.fromCharCode(code - SHIFT)).join('');

export const openContactMail = (open: (url: string) => void = (url) => window.location.assign(url)): void =>
  open(`mailto:${contactEmail()}`);
