import {FileIcon, FolderIcon, FolderOpenIcon} from 'lucide-react';
import {type ReactNode, useState, useSyncExternalStore} from 'react';

import {SettingsRow} from '@/components/settings-group';
import {SettingsSelect} from '@/components/settings-select';
import {Button} from '@/components/ui/button';
import {type IconPack, importPack, resolveIcon} from '@/lib/file-icon-theme';
import {notify} from '@/lib/notify';

const key = 'werk:file-icons:v1';
interface State {
  packs: IconPack[];
  active: string;
}

function read(): State {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null') as State | null;
    if (value && Array.isArray(value.packs) && value.packs.every(p =>
      typeof p?.name === 'string' && p.icons && p.fileNames && p.fileExtensions && p.images
    )) return value;
  } catch {
    // Invalid or unavailable storage leaves the built-in icons in place.
  }
  return {packs: [], active: ''};
}

let state = read();
const listeners = new Set<() => void>();
function publish(next: State) {
  state = next;
  for (const listener of listeners) listener();
}

function save(next: State) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    notify('Could not save icons. Check available local storage.', 'error');
    return;
  }
  publish(next);
}

function sync(event: StorageEvent) {
  if (event.key === key || event.key === null) publish(read());
}

function subscribe(listener: () => void) {
  if (!listeners.size) {
    window.addEventListener('storage', sync);
    state = read();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) window.removeEventListener('storage', sync);
  };
}

const snapshot = () => state;

export function FileTypeIcon({
  path, folder = false, open = false, size = 14, className, fallback,
}: {
  path: string;
  folder?: boolean;
  open?: boolean;
  size?: number;
  className?: string;
  fallback?: ReactNode;
}) {
  const {packs, active} = useSyncExternalStore(subscribe, snapshot);
  const pack = packs.find(p => p.name === active);
  const src = pack && resolveIcon(pack, path, folder, open);
  const [failed, setFailed] = useState<string>();
  if (src && src !== failed)
    return (
      <img alt="" draggable={false} src={src} width={size} height={size}
        className={className} onError={() => setFailed(src)} />
    );

  const Icon = folder ? (open ? FolderOpenIcon : FolderIcon) : FileIcon;
  return fallback === undefined ? <Icon size={size} className={className} /> : fallback;
}

export function FileIconPicker() {
  const {packs, active} = useSyncExternalStore(subscribe, snapshot);
  const options = [
    {value: 'default', label: 'Default'},
    ...packs.map(p => ({value: 'pack:' + p.name, label: p.name})),
  ];

  function chooseFolder() {
    const input = document.createElement('input');
    input.type = 'file';
    input.webkitdirectory = true;
    input.onchange = async () => {
      if (!input.files?.length) return;
      try {
        const pack = await importPack(Array.from(input.files));
        const other = state.packs.filter(p => p.name !== pack.name);
        save({packs: [...other, pack], active: pack.name});
      } catch (error) {
        notify(error instanceof Error ? error.message : 'Invalid icon theme.', 'error');
      }
    };
    input.click();
  }

  return (
    <SettingsRow title="File icon theme" description="Import a local icon folder. Import again to update it.">
      <SettingsSelect
        aria-label="File icon theme"
        label={active || 'Default'}
        value={active ? 'pack:' + active : 'default'}
        options={options}
        onValueChange={value => save({packs, active: value === 'default' ? '' : value.slice(5)})}
      />
      <Button size="sm" variant="outline" onClick={chooseFolder}>Import folder</Button>
      {active && (
        <Button size="sm" variant="outline" onClick={() =>
          save({packs: packs.filter(p => p.name !== active), active: ''})
        }>Remove</Button>
      )}
    </SettingsRow>
  );
}
