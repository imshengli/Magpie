// Thin GitHub REST client — auth headers + error normalization.
// All higher-level operations (test connection, git data ops) build on this.

import type { Settings } from '../../types/settings';
import type {
  BlobEncoding,
  BlobResponse,
  BranchInfo,
  CommitResponse,
  CreateCommitRequest,
  CreateTreeRequest,
  RefResponse,
  RepoInfo,
  TreeResponse,
  UserInfo,
} from './types';

const API_BASE = 'https://api.github.com';

export class GitHubError extends Error {
  override name = 'GitHubError';
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

interface RequestOptions {
  method?: string;
  body?: unknown;
}

export class GitHubClient {
  constructor(private readonly settings: Settings) {}

  get owner(): string { return this.settings.owner; }
  get repo(): string { return this.settings.repo; }
  get branch(): string { return this.settings.branch; }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const url = `${API_BASE}${path}`;
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      Authorization: `Bearer ${this.settings.token}`,
    };
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';

    const res = await fetch(url, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    if (!res.ok) {
      const text = await res.text();
      let details: unknown = text;
      try { details = JSON.parse(text); } catch { /* keep raw */ }
      throw new GitHubError(res.status, `GitHub ${res.status} ${res.statusText}`, details);
    }
    if (res.status === 204) return undefined as T;
    return (await res.json()) as T;
  }

  // ── Read ───────────────────────────────────────────────────────────────
  getMe(): Promise<UserInfo> {
    return this.request<UserInfo>('/user');
  }

  getRepo(): Promise<RepoInfo> {
    return this.request<RepoInfo>(`/repos/${this.owner}/${this.repo}`);
  }

  getBranch(branch: string): Promise<BranchInfo> {
    return this.request<BranchInfo>(
      `/repos/${this.owner}/${this.repo}/branches/${encodeURIComponent(branch)}`,
    );
  }

  getRef(branch: string): Promise<RefResponse> {
    return this.request<RefResponse>(
      `/repos/${this.owner}/${this.repo}/git/ref/heads/${encodeURIComponent(branch)}`,
    );
  }

  getCommit(sha: string): Promise<CommitResponse> {
    return this.request<CommitResponse>(`/repos/${this.owner}/${this.repo}/git/commits/${sha}`);
  }

  // Returns null for 404, throws other errors.
  async getContents(path: string, branch: string): Promise<unknown | null> {
    try {
      return await this.request<unknown>(
        `/repos/${this.owner}/${this.repo}/contents/${encodePath(path)}?ref=${encodeURIComponent(branch)}`,
      );
    } catch (err) {
      if (err instanceof GitHubError && err.status === 404) return null;
      throw err;
    }
  }

  // ── Write (Git Data API) ──────────────────────────────────────────────
  createBlob(content: string, encoding: BlobEncoding): Promise<BlobResponse> {
    return this.request<BlobResponse>(`/repos/${this.owner}/${this.repo}/git/blobs`, {
      method: 'POST',
      body: { content, encoding },
    });
  }

  createTree(payload: CreateTreeRequest): Promise<TreeResponse> {
    return this.request<TreeResponse>(`/repos/${this.owner}/${this.repo}/git/trees`, {
      method: 'POST',
      body: payload,
    });
  }

  createCommit(payload: CreateCommitRequest): Promise<CommitResponse> {
    return this.request<CommitResponse>(`/repos/${this.owner}/${this.repo}/git/commits`, {
      method: 'POST',
      body: payload,
    });
  }

  updateRef(branch: string, sha: string, force = false): Promise<RefResponse> {
    return this.request<RefResponse>(
      `/repos/${this.owner}/${this.repo}/git/refs/heads/${encodeURIComponent(branch)}`,
      { method: 'PATCH', body: { sha, force } },
    );
  }
}

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/');
}

export function describeGitHubError(err: unknown): string {
  if (err instanceof GitHubError) {
    if (err.status === 401) return 'Token 无效或已过期';
    if (err.status === 403) return '权限不足（确认 token 有 contents:write 权限）';
    if (err.status === 404) return '仓库或分支不存在，或 token 无访问权限';
    if (err.status === 409) return `冲突：${stringifyDetails(err.details)}`;
    if (err.status === 422) return `请求体不合法：${stringifyDetails(err.details)}`;
    return `${err.message}：${stringifyDetails(err.details)}`;
  }
  if (err instanceof Error) return err.message;
  return String(err);
}

function stringifyDetails(details: unknown): string {
  if (typeof details === 'string') return details;
  if (details && typeof details === 'object' && 'message' in details) {
    return String((details as { message: unknown }).message);
  }
  try { return JSON.stringify(details); } catch { return String(details); }
}
