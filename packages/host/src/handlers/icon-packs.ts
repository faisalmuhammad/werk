import {randomUUID} from 'node:crypto';
import {watch, type FSWatcher} from 'node:fs';
import {
  lstat,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import {join} from 'node:path';

import type {IconPack, IconThemeState} from '@n8n-werk/protocol/host-api/ipc';

const limit = 64 * 1024;
const preference = '.selected.json';

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid mapping');

  return value as Record<string, unknown>;
}

async function localFile(root: string, path: string) {
  const segments = path.split('/');
  if (segments.length > 8 || /[:\\]/.test(path))
    throw new Error('Invalid path');
  let file = root;

  for (const [i, part] of segments.entries()) {
    if (!part || part.startsWith('.')) throw new Error('Invalid segment');
    file = join(file, part);
    const stat = await lstat(file);
    if (
      i < segments.length - 1
        ? !stat.isDirectory()
        : !stat.isFile() || stat.size > limit
    )
      throw new Error('Invalid theme file');
  }

  const bytes = await readFile(file);
  if (bytes.length > limit) throw new Error('Oversized asset');

  return bytes;
}

async function loadPack(
  root: string,
  id: string,
  budget: {left: number},
): Promise<IconPack> {
  const manifest = await localFile(root, 'theme.json').catch(error => {
    if (error.code !== 'ENOENT') throw error;

    return localFile(root, 'icons/theme.json');
  });

  const data = object(JSON.parse(manifest.toString('utf8')));
  if (data.schemaVersion !== 1) throw new Error('Unsupported version');
  const name = typeof data.name === 'string' ? data.name.trim() : id;
  if (!name || name.length > 255) throw new Error('Invalid name');
  const paths = new Set<string>();
  let count = 0;

  function mapping(value: unknown) {
    const result = new Map<string, string>();

    for (const [key, path] of Object.entries(object(value))) {
      if (
        ++count > 2048 ||
        !key ||
        key.length > 255 ||
        typeof path !== 'string' ||
        !path.endsWith('.svg')
      )
        throw new Error('Invalid icon mapping');
      paths.add(path);
      result.set(key.toLowerCase(), path);
    }

    return Object.fromEntries(result);
  }

  const icons = mapping(data.icons);
  const fileNames = mapping(data.fileNames ?? {});
  const fileExtensions = mapping(data.fileExtensions ?? {});
  if (!icons.file || paths.size > 512) throw new Error('Invalid icon set');
  const images: Record<string, string> = {};
  let size = 0;

  for (const path of paths) {
    const bytes = await localFile(root, path);
    size += bytes.length;
    budget.left -= bytes.length;
    if (size > 1024 * 1024 || budget.left < 0) throw new Error('Asset limit');
    // Keep resources in an image context. Never inject markup into the document.
    const svg = bytes
      .toString('utf8')
      .trim()
      .replace(/^<\?xml\s+version="1\.0"\s+encoding="UTF-8"\?>\s*/i, '');

    if (
      !/^<svg[\s>]/i.test(svg) ||
      !/<\/svg>$/i.test(svg) ||
      /<\s*(?:!|\?|script|style|foreignObject|image|use|animate|set)|\son[\w-]+\s*=|href\s*=|@import|url\(\s*[^#]/i.test(
        svg,
      )
    )
      throw new Error('Unsupported SVG');
    images[path] = 'data:image/svg+xml;base64,' + bytes.toString('base64');
  }

  return {id, name, icons, fileNames, fileExtensions, images};
}

export async function readIconThemes(dir: string): Promise<IconThemeState> {
  const entries = await readdir(dir, {withFileTypes: true});
  const packs: IconPack[] = [];
  const invalid: string[] = [];
  const budget = {left: 4 * 1024 * 1024};
  const folders = entries
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const {name} of folders.slice(0, 32)) {
    try {
      packs.push(await loadPack(join(dir, name), name, budget));
    } catch {
      invalid.push(name);
    }
  }

  let active = '';

  try {
    const file = join(dir, preference);
    const stat = await lstat(file);

    if (stat.isFile() && stat.size < 4096) {
      const id: unknown = JSON.parse(await readFile(file, 'utf8'));
      active = packs.find(p => p.id === id)?.id ?? '';
    }
  } catch {
    // Default until a local pack is selected.
  }

  return {packs, active, invalid};
}

export function iconLibrary(
  dir: string,
  changed: () => void,
): {
  list(): Promise<IconThemeState>;
  select(id: string): Promise<void>;
  close(): void;
} {
  let watcher: FSWatcher | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cached: Promise<IconThemeState> | undefined;

  function invalidate() {
    cached = undefined;
    clearTimeout(timer);
    timer = setTimeout(changed, 150);
  }

  async function list() {
    await mkdir(dir, {recursive: true});

    if (!watcher) {
      try {
        watcher = watch(dir, {recursive: true}, invalidate);
        watcher.unref();
        watcher.on('error', () => {
          watcher?.close();
          watcher = undefined;
          invalidate();
        });
      } catch {
        // Refresh on focus when recursive watching is unavailable.
      }
    }

    if (!watcher) return readIconThemes(dir);
    cached ??= readIconThemes(dir).catch(error => {
      cached = undefined;
      throw error;
    });

    return cached;
  }

  async function select(id: string) {
    const current = await list();
    if (id && !current.packs.some(p => p.id === id))
      throw new Error('Unknown theme');
    const temp = join(dir, '.' + randomUUID());
    await writeFile(temp, JSON.stringify(id), {flag: 'wx'});

    try {
      await rename(temp, join(dir, preference));
    } finally {
      await rm(temp, {force: true});
    }

    invalidate();
  }

  return {
    list,
    select,
    close(): void {
      watcher?.close();
      clearTimeout(timer);
    },
  };
}
