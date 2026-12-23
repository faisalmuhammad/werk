import {FileIcon, FolderIcon, FolderOpenIcon} from 'lucide-react';
import {type ReactNode, useState} from 'react';

import {resolveIcon} from '@/lib/file-icon-theme';
import {useIconThemes} from '@/lib/icon-themes';

export function FileTypeIcon({
  path,
  folder = false,
  open = false,
  size = 14,
  className,
  fallback,
}: {
  path: string;
  folder?: boolean;
  open?: boolean;
  size?: number;
  className?: string;
  fallback?: ReactNode;
}): ReactNode {
  const {packs, active} = useIconThemes();
  const pack = packs.find(p => p.id === active);
  const src = pack && resolveIcon(pack, path, folder, open);
  const [failed, setFailed] = useState<string>();
  if (src && src !== failed)
    return (
      <img
        alt=""
        draggable={false}
        src={src}
        width={size}
        height={size}
        className={className}
        onError={() => setFailed(src)}
      />
    );

  const Folder = open ? FolderOpenIcon : FolderIcon;
  const Icon = folder ? Folder : FileIcon;

  return fallback === undefined ? (
    <Icon size={size} className={className} />
  ) : (
    fallback
  );
}
