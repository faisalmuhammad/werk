import type {IconThemeState} from '@n8n-werk/protocol/host-api/ipc';
import {useSyncExternalStore} from 'react';

import {local} from './host';

let state: IconThemeState = {packs: [], active: '', invalid: []};
let version = 0;
const listeners = new Set<() => void>();

async function refresh() {
  const api = local();
  if (!api) return;
  const request = ++version;

  try {
    const next = await api.iconThemes();
    if (request !== version) return;
    state = next;
    for (const listener of listeners) listener();
  } catch {
    // Keep the last working icons until the next focus or filesystem event.
  }
}

export function startIconThemes(): void {
  const api = local();
  if (!api?.onIconThemesChanged) return;
  api.onIconThemesChanged(refresh);
  window.addEventListener('focus', refresh);
  void refresh();
}

export async function selectIconTheme(id: string): Promise<void> {
  await local()?.selectIconTheme(id);
  await refresh();
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => state;

export function useIconThemes(): IconThemeState {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
