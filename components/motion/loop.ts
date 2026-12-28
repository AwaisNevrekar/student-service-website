export type Loop = { start: () => void; stop: () => void };

/**
 * A frame loop that stops itself. `step` gets the seconds since the last frame and returns true
 * while there is still something to move, so nothing asks for frames when the page is still.
 */
export function createLoop(step: (seconds: number) => boolean): Loop {
  let frame = 0;
  let last = 0;
  const tick = (now: number) => {
    const seconds = Math.min((now - last) / 1000, 1 / 10);
    last = now;
    frame = step(seconds) ? requestAnimationFrame(tick) : 0;
  };
  return {
    start() {
      if (frame !== 0) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
  };
}

/** Moves a value toward its target at the same speed on any refresh rate. */
export function ease(value: number, target: number, seconds: number, rate = 7): number {
  return value + (target - value) * (1 - Math.exp(-rate * seconds));
}
