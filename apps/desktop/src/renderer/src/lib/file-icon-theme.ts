export interface IconPack {
  name: string;
  icons: Record<string, string>;
  fileNames: Record<string, string>;
  fileExtensions: Record<string, string>;
  images: Record<string, string>;
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected an icon mapping.');
  return value as Record<string, unknown>;
}

/** Only read files explicitly selected by the user. Paths are relative to the pack root. */
export async function importPack(files: File[]): Promise<IconPack> {
  const entries = new Map(
    files.map(file => [file.webkitRelativePath.split('/').slice(1).join('/'), file]),
  );
  const manifest = entries.get('theme.json') ?? entries.get('icons/theme.json');
  if (!manifest || manifest.size > 65536)
    throw new Error('Choose a theme folder containing theme.json or icons/theme.json.');

  const data = object(JSON.parse(await manifest.text()));
  if (data.schemaVersion !== 1) throw new Error('Unsupported icon theme version.');
  const folder = manifest.webkitRelativePath.split('/')[0]!;
  const name = typeof data.name === 'string' ? data.name.trim() : folder;
  if (!name || name.length > 100) throw new Error('Invalid theme name.');

  const paths = new Set<string>();
  let count = 0;
  function mapping(value: unknown): Record<string, string> {
    const result = new Map<string, string>();
    for (const [key, path] of Object.entries(object(value))) {
      if (
        ++count > 2048 || !key || key.length > 255 ||
        typeof path !== 'string' || !path.endsWith('.svg') ||
        !entries.has(path) || /[:\\]|(^|\/)\.{0,2}(\/|$)/.test(path)
      ) throw new Error('Invalid mapping or missing local SVG.');
      paths.add(path);
      result.set(key.toLowerCase(), path);
    }
    return Object.fromEntries(result);
  }

  const icons = mapping(data.icons);
  const fileNames = mapping(data.fileNames ?? {});
  const fileExtensions = mapping(data.fileExtensions ?? {});
  if (!icons.file || paths.size > 512) throw new Error('Invalid icon set.');

  let bytes = 0;
  const images: Record<string, string> = {};
  for (const path of paths) {
    const file = entries.get(path)!;
    bytes += file.size;
    if (file.size > 65536 || bytes > 1024 * 1024)
      throw new Error('Icon theme exceeds 64 KiB per SVG or 1 MiB total.');
    const content = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (const byte of content) binary += String.fromCharCode(byte);
    images[path] = 'data:image/svg+xml;base64,' + btoa(binary);
  }
  return {name, icons, fileNames, fileExtensions, images};
}

export function resolveIcon(pack: IconPack, path: string, folder = false, open = false) {
  const name = path.split(/[\\/]/).at(-1)!.toLowerCase();
  const lookup = (map: Record<string, string>, key: string) =>
    Object.hasOwn(map, key) ? map[key] : undefined;

  let ref = folder
    ? (open && pack.icons['folder-open']) || pack.icons.folder
    : lookup(pack.fileNames, name);
  if (!folder && !ref) {
    for (let dot = name.indexOf('.'); dot >= 0; dot = name.indexOf('.', dot + 1)) {
      ref = lookup(pack.fileExtensions, name.slice(dot + 1));
      if (ref) break;
    }
    ref ??= pack.icons.file;
  }
  const src = ref && lookup(pack.images, ref);
  return src?.startsWith('data:image/svg+xml;base64,') ? src : undefined;
}
