import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { openGame } from './helpers';

// The count must look natural: the notes come in whole from the right edge, the first one first. A mask that uncovered
// them from the right (3aa7f1c) showed the later notes before the earlier ones, cut in half and without their numbers.
// The lane canvas is watched directly: every frame, the mask calls and where each fret number is drawn.

interface Frame { clips: number; numbers: number[]; width: number }

const watchLane = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const frames: Frame[] = [];
    (window as unknown as { __frames: Frame[] }).__frames = frames;
    const onLane = (context: CanvasRenderingContext2D) => !!context.canvas.closest?.('main');
    const proto = CanvasRenderingContext2D.prototype;
    const drawImage = proto.drawImage as (...args: unknown[]) => void;
    proto.drawImage = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      // Every frame of the game starts by copying the cached background
      if (onLane(this)) frames.push({ clips: 0, numbers: [], width: this.canvas.clientWidth });
      if (frames.length > 2000) frames.shift();
      drawImage.apply(this, args);
    } as typeof proto.drawImage;
    const clip = proto.clip as (...args: unknown[]) => void;
    proto.clip = function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (onLane(this) && frames.length) frames[frames.length - 1].clips++;
      clip.apply(this, args);
    } as typeof proto.clip;
    const fillText = proto.fillText;
    proto.fillText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number) {
      if (onLane(this) && frames.length && /^\d{1,2}$/.test(text)) {
        const matrix = this.getTransform();
        frames[frames.length - 1].numbers.push((matrix.a * x + matrix.c * y + matrix.e) / window.devicePixelRatio);
      }
      fillText.call(this, text, x, y);
    };
  });
};

const frames = (page: Page): Promise<Frame[]> => page.evaluate(() => (window as unknown as { __frames: Frame[] }).__frames.splice(0));

for (const size of [{ width: 2560, height: 1012 }, { width: 844, height: 390 }]) {
  test(`na contagem as notas entram pela direita, na ordem e sem máscara (${size.width}x${size.height})`, async ({ page }) => {
    await page.setViewportSize(size);
    await watchLane(page);
    await openGame(page);
    await page.waitForTimeout(500);
    // Before playing the lane is empty: whatever is drawn is past the right edge
    const rest = (await frames(page)).at(-1)!;
    expect(rest.numbers.filter((x) => x < rest.width)).toEqual([]);

    await page.getByRole('button', { name: 'Tocar', exact: true }).click();
    await page.waitForTimeout(5600);
    const played = await frames(page);
    expect(played.length).toBeGreaterThan(100);
    expect(played.reduce((total, frame) => total + frame.clips, 0), 'nada de recorte descobrindo notas').toBe(0);

    // The leftmost number on screen is the first note: it appears at the right edge and only moves left
    const leftmost = played.map((frame) => ({ x: Math.min(...frame.numbers.filter((x) => x < frame.width)), width: frame.width })).filter((frame) => Number.isFinite(frame.x));
    expect(leftmost[0].x, 'a primeira nota aparece na borda direita').toBeGreaterThan(leftmost[0].width * 0.85);
    const arrival = leftmost.findIndex((frame) => frame.x < frame.width * 0.32);
    expect(arrival, 'a primeira nota chega à linha').toBeGreaterThan(0);
    for (let index = 1; index < arrival; index++) {
      expect(leftmost[index].x).toBeLessThanOrEqual(leftmost[index - 1].x + 0.5);
    }
  });
}
