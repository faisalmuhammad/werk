import assert from 'node:assert/strict';
import test from 'node:test';

import {resolveIcon} from '../src/renderer/src/lib/file-icon-theme.ts';

const manifest = {
  schemaVersion: 1,
  icons: {file: 'file.svg', folder: 'dir.svg', 'folder-open': 'open.svg'},
  fileNames: {'app.spec.ts': 'special.svg', '.env': 'env.svg'},
  fileExtensions: {'spec.ts': 'test.svg', ts: 'ts.svg'},
};

test('exact names, compound suffixes and defaults', () => {
  const images = Object.fromEntries(
    ['file', 'dir', 'open', 'special', 'env', 'test', 'ts'].map(name => [
      name + '.svg',
      'data:image/svg+xml;base64,' + name,
    ]),
  );

  const pack = {...manifest, id: 'demo', name: 'Demo', images};
  for (const [path, icon] of Object.entries({
    'src/APP.spec.ts': 'special',
    'src\\other.spec.ts': 'test',
    'file.TS': 'ts',
    '.env': 'env',
    constructor: 'file',
    'no.match': 'file',
  }))
    assert.equal(resolveIcon(pack, path), pack.images[icon + '.svg']);
  assert.equal(resolveIcon(pack, 'src', true), pack.images['dir.svg']);
  assert.equal(resolveIcon(pack, 'src', true, true), pack.images['open.svg']);
});
