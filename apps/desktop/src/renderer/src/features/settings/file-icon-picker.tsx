import {FileIcon, FolderIcon, FolderPlusIcon} from 'lucide-react';
import {type ReactElement, useState} from 'react';

import {resolveIcon} from '@/lib/file-icon-theme';
import {local} from '@/lib/host';
import {selectIconTheme, useIconThemes} from '@/lib/icon-themes';
import {notify} from '@/lib/notify';
import {cn} from '@/lib/utils';

const samples = ['src', 'index.ts', 'package.json', 'README.md'];
const tile =
  'flex flex-col gap-2 rounded-[9px] p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-primary';

export function FileIconPicker(): ReactElement {
  const {packs, active, invalid} = useIconThemes();
  const [busy, setBusy] = useState(false);

  async function pick(id: string) {
    setBusy(true);

    try {
      await selectIconTheme(id);
    } catch {
      notify('Could not select that file icon theme.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 py-4">
      <div className="type-small font-medium text-ink">File icon theme</div>
      <div className="grid grid-cols-4 gap-3 max-md:grid-cols-2">
        {[null, ...packs].map(pack => {
          const id = pack?.id ?? '';

          return (
            <button
              type="button"
              key={id}
              disabled={busy}
              aria-pressed={id === active}
              title={id || 'Default'}
              onClick={() => void pick(id)}
              className={cn(
                tile,
                id === active
                  ? 'ring-2 ring-primary'
                  : 'ring-1 ring-hairline hover:ring-hairline-strong',
              )}
            >
              <span
                aria-hidden="true"
                className="flex h-16 w-full flex-wrap items-center justify-center gap-2 rounded-[6px] bg-surface-soft text-muted-ink"
              >
                {samples.map((path, i) => {
                  const src = pack && resolveIcon(pack, path, i === 0);
                  const Icon = i === 0 ? FolderIcon : FileIcon;

                  return src ? (
                    <img key={path} width={16} height={16} alt="" src={src} />
                  ) : (
                    <Icon key={path} size={16} />
                  );
                })}
              </span>
              <span className="type-small w-full truncate px-1 pb-0.5 font-medium text-ink">
                {pack?.name ?? 'Default'}
              </span>
            </button>
          );
        })}
        <button
          type="button"
          className={tile}
          onClick={() =>
            void local()
              ?.openIconThemes()
              .catch(() =>
                notify('Could not open the icon themes folder.', 'error'),
              )
          }
        >
          <span className="flex h-16 w-full items-center justify-center rounded-[6px] border border-dashed border-hairline-strong text-muted-ink">
            <FolderPlusIcon size={16} />
          </span>
          <span className="type-small px-1 pb-0.5 font-medium text-muted-ink">
            Add your own
          </span>
        </button>
      </div>
      <div className="type-small text-muted-ink">
        Add a folder with theme.json to <code>~/.n8n-werk/icon-themes</code>.
        Changes appear automatically.
      </div>
      {invalid.length > 0 && (
        <output className="type-small text-danger">
          Could not load {invalid.join(', ')}. Check the manifest and SVG files.
        </output>
      )}
    </div>
  );
}
