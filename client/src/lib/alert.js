// New-order alert for the shop screen. Browsers allow sound only after a tap, so unlock() runs on a button.
let ctx = null;

export function unlockSound() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = ctx ?? new AC();
  ctx.resume?.();
  return true;
}

export const soundReady = () => Boolean(ctx && ctx.state === 'running');

/** Three short beeps and a vibration (no audio file to download). */
export function newOrderAlert() {
  navigator.vibrate?.([300, 150, 300, 150, 300]);
  if (!soundReady()) return;
  const now = ctx.currentTime;
  for (let i = 0; i < 3; i += 1) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.setValueAtTime(0.0001, now + i * 0.35);
    gain.gain.exponentialRampToValueAtTime(0.6, now + i * 0.35 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.35 + 0.25);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now + i * 0.35);
    osc.stop(now + i * 0.35 + 0.3);
  }
}
