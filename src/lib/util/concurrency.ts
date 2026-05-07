// p-limit style concurrency limiter. ~40 lines, no deps.
// Usage:
//   const limit = pLimit(6);
//   await Promise.all(urls.map(url => limit(() => fetch(url))));

export function pLimit(max: number) {
  if (max <= 0) throw new Error('pLimit: max must be > 0');

  const queue: Array<() => void> = [];
  let running = 0;

  function next(): void {
    if (running >= max) return;
    const task = queue.shift();
    if (!task) return;
    running++;
    task();
  }

  return function run<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const task = () => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            running--;
            next();
          });
      };
      queue.push(task);
      next();
    });
  };
}
