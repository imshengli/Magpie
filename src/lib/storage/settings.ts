import type { Settings } from '../../types/settings';
import { EMPTY_SETTINGS } from '../../types/settings';

const KEY = 'settings';

export async function getSettings(): Promise<Settings> {
  const raw = await chrome.storage.local.get(KEY);
  return { ...EMPTY_SETTINGS, ...(raw[KEY] ?? {}) };
}

export async function saveSettings(value: Settings): Promise<void> {
  await chrome.storage.local.set({ [KEY]: value });
}

export async function clearSettings(): Promise<void> {
  await chrome.storage.local.remove(KEY);
}

export function onSettingsChanged(handler: (s: Settings) => void): void {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[KEY]) return;
    const next = changes[KEY].newValue as Partial<Settings> | undefined;
    handler({ ...EMPTY_SETTINGS, ...(next ?? {}) });
  });
}
