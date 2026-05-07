// Minimal subset of GitHub REST API response shapes we actually use.

export interface UserInfo {
  login: string;
  name?: string | null;
}

export interface RepoInfo {
  full_name: string;
  default_branch: string;
  private: boolean;
  permissions?: {
    admin?: boolean;
    push?: boolean;
    pull?: boolean;
  };
}

export interface BranchInfo {
  name: string;
  commit: { sha: string };
  protected: boolean;
}

export interface BlobResponse {
  sha: string;
  url: string;
}

export type BlobEncoding = 'utf-8' | 'base64';

export type GitTreeMode = '100644' | '100755' | '040000' | '160000' | '120000';
export type GitTreeType = 'blob' | 'tree' | 'commit';

export interface TreeItem {
  path: string;
  mode: GitTreeMode;
  type: GitTreeType;
  sha?: string | null;
  content?: string;
}

export interface CreateTreeRequest {
  base_tree?: string;
  tree: TreeItem[];
}

export interface TreeResponse {
  sha: string;
  url: string;
}

export interface CreateCommitRequest {
  message: string;
  tree: string;
  parents: string[];
}

export interface CommitResponse {
  sha: string;
  url: string;
  message: string;
  tree: { sha: string; url: string };
}

export interface RefResponse {
  ref: string;
  url: string;
  object: { sha: string; type: string };
}
