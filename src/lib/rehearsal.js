import { fmtClock } from './core.js';

export const REHEARSAL_SECONDS = 120;

export const elapsedSeconds = (startedAt, now) => Math.max(0, Math.floor((now - startedAt) / 1000));

export const rehearsalClock = (elapsed) => fmtClock((REHEARSAL_SECONDS - elapsed) * 1000);

export function rehearsalResult(elapsed) {
  const used = fmtClock(elapsed * 1000).replace(/^0/, '');
  const difference = Math.abs(REHEARSAL_SECONDS - elapsed);
  if (!difference) return `${used}, exactly two minutes`;
  const unit = difference === 1 ? 'second' : 'seconds';
  return `${used}, ${difference} ${unit} ${elapsed < REHEARSAL_SECONDS ? 'under two minutes' : 'over'}`;
}
