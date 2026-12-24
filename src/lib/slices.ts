// Long work in short pieces, so the page never waits for it.

/** Lets the page draw a frame. */
export const breathe = () => new Promise<void>((done) => setTimeout(done));

/** Call between steps: it lets the page go on once this many ms have gone. */
export const makeBreaks = (ms = 4) => {
  let from = performance.now();
  return async () => {
    if (performance.now() - from < ms) return;
    await breathe();
    from = performance.now();
  };
};

/** Once the browser has nothing else to do, or this many ms at the latest. */
export const whenIdle = (timeout = 2000) => new Promise<void>((done) => ("requestIdleCallback" in window ? requestIdleCallback(() => done(), { timeout }) : setTimeout(done, 200)));
