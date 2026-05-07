// Resolve a folder path that doesn't yet exist on the target branch.
// If `articles/2026-05-07-foo` exists, try `-2`, `-3`, ... up to maxAttempts.

import type { GitHubClient } from './client';

const DEFAULT_MAX = 50;

export async function resolveAvailablePath(
  client: GitHubClient,
  basePath: string,
  branch: string,
  maxAttempts: number = DEFAULT_MAX,
): Promise<string> {
  for (let i = 0; i < maxAttempts; i++) {
    const candidate = i === 0 ? basePath : `${basePath}-${i + 1}`;
    const exists = await client.getContents(candidate, branch);
    if (exists === null) return candidate;
  }
  throw new Error(`Could not find an available folder name after ${maxAttempts} attempts`);
}
