// Render an unknown error into a single string that includes message + stack
// when available. Used at all message-passing boundaries so popup can show it.

export function describeError(err: unknown): string {
  if (err instanceof Error) {
    return err.stack ? `${err.message}\n\n${err.stack}` : err.message;
  }
  if (typeof err === 'string') return err;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}
