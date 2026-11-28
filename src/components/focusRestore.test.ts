import { describe, expect, it, vi } from 'vitest';
import { captureFocusOrigin, decideFocusRestore, restoreFocus, type ElementLike, type FocusableLike, type FocusDocumentLike, type FocusOrigin, type MainLike } from './focusRestore';

type Fake = FocusableLike & { focus: ReturnType<typeof vi.fn> };
const element = (extra: Partial<ElementLike> = {}): Fake =>
  ({ isConnected: true, tagName: 'BUTTON', textContent: 'Aparência', focus: vi.fn(), getClientRects: () => [{}], ...extra }) as Fake;
const originOf = (fake: Fake, extra: Partial<FocusOrigin> = {}): FocusOrigin => ({ element: fake, tag: 'BUTTON', name: 'Aparência', ...extra });

const BODY = {};
const main = (): MainLike & { focus: ReturnType<typeof vi.fn> } =>
  ({ ...element({ tagName: 'MAIN' }), hasAttribute: () => false, tabIndex: 0 }) as MainLike & { focus: ReturnType<typeof vi.fn> };
const page = (active: ElementLike | null, options: { main?: MainLike | null; all?: ElementLike[] } = {}): FocusDocumentLike =>
  ({ activeElement: active, body: BODY, documentElement: {}, querySelector: () => options.main ?? null, querySelectorAll: () => options.all ?? [] });

describe('decideFocusRestore', () => {
  const base = { hadOrigin: true, originConnected: true, originVisible: true, hasReplacement: false, focusIsFree: true };
  it('gives the focus back to the opener when it is still there', () => {
    expect(decideFocusRestore(base)).toBe('origin');
    expect(decideFocusRestore({ ...base, hasReplacement: true })).toBe('origin');
  });
  it('moves to the twin of an opener that was rebuilt, and to the main area when there is none', () => {
    expect(decideFocusRestore({ ...base, originConnected: false, hasReplacement: true })).toBe('replacement');
    expect(decideFocusRestore({ ...base, originVisible: false, hasReplacement: true })).toBe('replacement');
    expect(decideFocusRestore({ ...base, originConnected: false })).toBe('fallback');
  });
  it('never takes the focus back from where the player put it', () => {
    expect(decideFocusRestore({ ...base, focusIsFree: false })).toBe('leave');
  });
  it('does nothing when nothing had the focus on opening', () => {
    expect(decideFocusRestore({ ...base, hadOrigin: false })).toBe('leave');
    expect(decideFocusRestore({ ...base, hadOrigin: false, originConnected: false })).toBe('leave');
  });
});

describe('captureFocusOrigin', () => {
  it('keeps what has the focus, with its kind and its name', () => {
    const button = element({ getAttribute: (name) => (name === 'aria-label' ? 'Abrir Aparência' : null) });
    expect(captureFocusOrigin(page(button))).toEqual({ element: button, tag: 'BUTTON', name: 'Abrir Aparência' });
  });
  it('names an element by its text when it has no label', () => {
    expect(captureFocusOrigin(page(element({ textContent: '  Reportar \n  problema ' })))).toMatchObject({ name: 'Reportar problema' });
  });
  it('keeps nothing when the focus is on the page itself', () => {
    expect(captureFocusOrigin(page(null))).toBeNull();
    expect(captureFocusOrigin({ ...page(null), activeElement: BODY as unknown as ElementLike })).toBeNull();
  });
  it('never keeps an element of the layer that is opening', () => {
    const inside = element();
    const layer = element({ contains: (other) => other === inside });
    expect(captureFocusOrigin(page(inside), layer)).toBeNull();
    expect(captureFocusOrigin(page(element()), layer)).not.toBeNull();
  });
});

describe('restoreFocus', () => {
  it('focuses the opener when the layer closed and left the focus on the page', () => {
    const opener = element();
    expect(restoreFocus(originOf(opener), page(null))).toBe('origin');
    expect(opener.focus).toHaveBeenCalledTimes(1);
  });
  it('also does it when what had the focus was removed with the layer', () => {
    const opener = element();
    expect(restoreFocus(originOf(opener), page(element({ isConnected: false })))).toBe('origin');
    expect(opener.focus).toHaveBeenCalledTimes(1);
  });
  it('leaves the focus alone when the player already moved it', () => {
    const opener = element();
    expect(restoreFocus(originOf(opener), page(element()))).toBe('leave');
    expect(opener.focus).not.toHaveBeenCalled();
  });
  it('finds the twin of an opener that was removed with the screen and rebuilt after it', () => {
    const oldButton = element({ isConnected: false });
    const twin = element();
    const otherButton = element({ textContent: 'Progresso' });
    const otherKind = element({ tagName: 'A' });
    expect(restoreFocus(originOf(oldButton), page(null, { all: [otherButton, otherKind, twin] }))).toBe('replacement');
    expect(twin.focus).toHaveBeenCalledTimes(1);
    expect(otherButton.focus).not.toHaveBeenCalled();
    expect(oldButton.focus).not.toHaveBeenCalled();
  });
  it('skips a twin that is hidden', () => {
    const hidden = element({ getClientRects: () => [] });
    const visible = element();
    expect(restoreFocus(originOf(element({ isConnected: false })), page(null, { all: [hidden, visible] }))).toBe('replacement');
    expect(hidden.focus).not.toHaveBeenCalled();
    expect(visible.focus).toHaveBeenCalledTimes(1);
  });
  it('uses the main area when the opener was removed and has no twin', () => {
    const area = main();
    const opener = element({ isConnected: false });
    expect(restoreFocus(originOf(opener), page(null, { main: area }))).toBe('fallback');
    expect(area.tabIndex).toBe(-1);
    expect(area.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(opener.focus).not.toHaveBeenCalled();
  });
  it('has no twin to look for when the opener had no name', () => {
    const area = main();
    expect(restoreFocus(originOf(element({ isConnected: false }), { name: null }), page(null, { main: area, all: [element()] }))).toBe('fallback');
  });
  it('does not fall back for a layer that never had an opener', () => {
    const area = main();
    expect(restoreFocus(null, page(null, { main: area }))).toBe('leave');
    expect(area.focus).not.toHaveBeenCalled();
  });
  it('keeps the tabindex a main area already has', () => {
    const area = { ...main(), hasAttribute: () => true, tabIndex: 3 };
    expect(restoreFocus(originOf(element({ isConnected: false })), page(null, { main: area }))).toBe('fallback');
    expect(area.tabIndex).toBe(3);
  });
});
