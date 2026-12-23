import type {IconPack} from '@n8n-werk/protocol/host-api/ipc';

export function resolveIcon(
  pack: IconPack,
  path: string,
  folder = false,
  open = false,
): string | undefined {
  const name = path.split(/[\\/]/).at(-1)?.toLowerCase() ?? '';
  const lookup = (map: Record<string, string>, key: string) =>
    Object.hasOwn(map, key) ? map[key] : undefined;

  let ref = folder
    ? (open && pack.icons['folder-open']) || pack.icons.folder
    : lookup(pack.fileNames, name);

  if (!folder && !ref) {
    for (
      let dot = name.indexOf('.');
      dot >= 0;
      dot = name.indexOf('.', dot + 1)
    ) {
      ref = lookup(pack.fileExtensions, name.slice(dot + 1));
      if (ref) break;
    }

    ref ??= pack.icons.file;
  }

  const src = ref && lookup(pack.images, ref);

  return src?.startsWith('data:image/svg+xml;base64,') ? src : undefined;
}
