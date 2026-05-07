// Atomic multi-file commit via Git Data API.
//
//   GET   /git/ref/heads/{branch}   → baseCommitSha
//   GET   /git/commits/{sha}        → baseTreeSha
//   POST  /git/blobs (×N)           → blobShas
//   POST  /git/trees                → newTreeSha (with base_tree)
//   POST  /git/commits              → newCommitSha
//   PATCH /git/refs/heads/{branch}  → fast-forward

import type { GitHubClient } from './client';
import type { BlobEncoding } from './types';

export interface FileToCommit {
  path: string;
  encoding: BlobEncoding;
  content: string;
}

export interface CommitOutcome {
  commitSha: string;
  treeSha: string;
  htmlUrl: string;
  filesCommitted: number;
}

export interface CommitProgress {
  onBlobUploaded?: (uploaded: number, total: number) => void;
  onStage?: (stage: 'creating_tree' | 'creating_commit' | 'updating_ref') => void;
}

export async function commitFiles(
  client: GitHubClient,
  branch: string,
  message: string,
  files: FileToCommit[],
  progress: CommitProgress = {},
): Promise<CommitOutcome> {
  if (files.length === 0) throw new Error('commitFiles: 文件列表为空');

  const ref = await client.getRef(branch);
  const baseCommitSha = ref.object.sha;
  const baseCommit = await client.getCommit(baseCommitSha);
  const baseTreeSha = baseCommit.tree.sha;

  let uploaded = 0;
  const blobShas = await Promise.all(
    files.map(async (f) => {
      const blob = await client.createBlob(f.content, f.encoding);
      uploaded++;
      progress.onBlobUploaded?.(uploaded, files.length);
      return blob.sha;
    }),
  );

  progress.onStage?.('creating_tree');
  const tree = await client.createTree({
    base_tree: baseTreeSha,
    tree: files.map((f, i) => ({
      path: f.path,
      mode: '100644',
      type: 'blob',
      sha: blobShas[i],
    })),
  });

  progress.onStage?.('creating_commit');
  const commit = await client.createCommit({
    message,
    tree: tree.sha,
    parents: [baseCommitSha],
  });

  progress.onStage?.('updating_ref');
  await client.updateRef(branch, commit.sha);

  return {
    commitSha: commit.sha,
    treeSha: tree.sha,
    htmlUrl: `https://github.com/${client.owner}/${client.repo}/commit/${commit.sha}`,
    filesCommitted: files.length,
  };
}
