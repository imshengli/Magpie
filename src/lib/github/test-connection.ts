// High-level "Test connection" check used by the options page.
// Verifies token, repo access, and target branch existence.

import type { Settings } from '../../types/settings';
import { GitHubClient, GitHubError, describeGitHubError } from './client';

export interface ConnectionResult {
  ok: boolean;
  user?: string;
  repoFullName?: string;
  defaultBranch?: string;
  configuredBranch?: string;
  branchExists?: boolean;
  canPush?: boolean;
  isPrivate?: boolean;
  error?: string;
}

export async function testConnection(settings: Settings): Promise<ConnectionResult> {
  const client = new GitHubClient(settings);
  try {
    const [user, repo] = await Promise.all([client.getMe(), client.getRepo()]);
    const branchExists = await checkBranch(client, settings.branch);
    return {
      ok: true,
      user: user.login,
      repoFullName: repo.full_name,
      defaultBranch: repo.default_branch,
      configuredBranch: settings.branch,
      branchExists,
      canPush: repo.permissions?.push ?? false,
      isPrivate: repo.private,
    };
  } catch (err) {
    return { ok: false, error: describeGitHubError(err) };
  }
}

async function checkBranch(client: GitHubClient, branch: string): Promise<boolean> {
  try {
    await client.getBranch(branch);
    return true;
  } catch (err) {
    if (err instanceof GitHubError && err.status === 404) return false;
    throw err;
  }
}
