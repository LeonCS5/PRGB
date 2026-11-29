// Only the KIND of input goes into a recording, never the name or the id of the device (a name can identify a person)

import type { DeviceKind } from './format';

const COMPUTER_MIC = /(microfone|microphone|\bmic\b|array|built-?in|integrad|internal|webcam|headset|fone|headphone|realtek|bluetooth)/i;
const INTERFACE = /(usb|interface|focusrite|scarlett|behringer|steinberg|presonus|irig|\bur\d|audient|motu|\brme\b|zoom|line ?6|boss|universal audio|apollo|komplete|babyface|umc|u-?phoria|mixer|codec)/i;

export const classifyInput = (label: string | null | undefined): DeviceKind => {
  const text = (label ?? '').trim();
  if (!text) return 'desconhecido';
  if (INTERFACE.test(text) && !/(webcam|array)/i.test(text)) return 'interface-usb';
  if (COMPUTER_MIC.test(text)) return 'microfone-do-computador';
  return 'outro';
};

// The refresh rate of the screen, from a few animation frames (null when the page is hidden or the browser gives none)
export const measureDisplayHz = (frames = 20, timeoutMs = 1500): Promise<number | null> =>
  new Promise((resolve) => {
    if (typeof requestAnimationFrame !== 'function') { resolve(null); return; }
    const times: number[] = [];
    let done = false;
    const finish = (): void => {
      if (done) return;
      done = true;
      if (times.length < 4) { resolve(null); return; }
      const gaps = times.slice(1).map((time, index) => time - times[index]).sort((a, b) => a - b);
      const median = gaps[Math.floor(gaps.length / 2)];
      resolve(median > 0 ? Math.round(1000 / median) : null);
    };
    const step = (time: number): void => {
      if (done) return;
      times.push(time);
      if (times.length >= frames) finish();
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // Not an audio timer: only a way out when the page is hidden and no frame comes
    setTimeout(finish, timeoutMs);
  });
