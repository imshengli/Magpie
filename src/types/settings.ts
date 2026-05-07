export interface Settings {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

export const EMPTY_SETTINGS: Settings = {
  owner: '',
  repo: '',
  branch: 'main',
  token: '',
};

export function isConfigured(s: Settings | null): s is Settings {
  return !!s && !!s.owner && !!s.repo && !!s.branch && !!s.token;
}
