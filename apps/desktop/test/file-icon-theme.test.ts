import assert from 'node:assert/strict';
import test from 'node:test';

import {importPack, resolveIcon} from '../src/renderer/src/lib/file-icon-theme.ts';

function entry(path: string, content: string) {
  return Object.assign(new File([content], path), {
    webkitRelativePath: 'monospace/' + path,
  });
}

const manifest = {
  schemaVersion: 1,
  icons: {file: 'file.svg', folder: 'dir.svg', 'folder-open': 'open.svg'},
  fileNames: {'app.spec.ts': 'special.svg', '.env': 'env.svg'},
  fileExtensions: {'spec.ts': 'test.svg', ts: 'ts.svg'},
};

const files = ['file', 'dir', 'open', 'special', 'env', 'test', 'ts'].map(name =>
  entry(name + '.svg', '<svg><title>' + name + '</title></svg>'),
);

test('Orca layout, exact names, compound suffixes and defaults', async () => {
  const pack = await importPack([entry('icons/theme.json', JSON.stringify(manifest)), ...files]);
  assert.equal(pack.name, 'monospace');
  for (const [path, icon] of Object.entries({
    'src/APP.spec.ts': 'special',
    'src\\other.spec.ts': 'test',
    'file.TS': 'ts',
    '.env': 'env',
    constructor: 'file',
    'no.match': 'file',
  })) assert.equal(resolveIcon(pack, path), pack.images[icon + '.svg']);
  assert.equal(resolveIcon(pack, 'src', true), pack.images['dir.svg']);
  assert.equal(resolveIcon(pack, 'src', true, true), pack.images['open.svg']);
});

test('rejects invalid packs, external references and oversized icons', async () => {
  for (const file of ['../file.svg', 'https://example.org/a.svg', 'missing.svg']) {
    const data = {...manifest, icons: {file}};
    await assert.rejects(importPack([entry('theme.json', JSON.stringify(data)), ...files]));
  }
  await assert.rejects(importPack([entry('theme.json', '{')]));
  await assert.rejects(importPack([
    entry('theme.json', JSON.stringify(manifest)), ...files, entry('file.svg', 'x'.repeat(65537)),
  ]));
});
