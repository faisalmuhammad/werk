import assert from 'node:assert/strict';
import {mkdir, mkdtemp, rm, writeFile, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test, type TestContext} from 'node:test';

import {iconLibrary, readIconThemes} from '../src/handlers/icon-packs.ts';

async function fixture(t: TestContext) {
  const dir = await mkdtemp(join(tmpdir(), 'werk-icons-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  await mkdir(join(dir, 'demo', 'icons'), {recursive: true});
  await writeFile(
    join(dir, 'demo', 'icons', 'theme.json'),
    JSON.stringify({
      schemaVersion: 1,
      icons: {file: 'icons/file.svg'},
      fileExtensions: {ts: 'icons/file.svg'},
    }),
  );

  const file = join(dir, 'demo', 'icons', 'file.svg');
  await writeFile(
    file,
    '<?xml version="1.0" encoding="UTF-8"?><svg><path/></svg>',
  );

  return {dir, file};
}

test('loads nested manifest, deduplicates images and persists selection', async t => {
  const {dir} = await fixture(t);
  const library = iconLibrary(dir, () => {});
  t.after(() => library.close());
  const state = await library.list();
  assert.equal(state.active, '');
  assert.equal(Object.keys(state.packs[0]?.images ?? {}).length, 1);
  await assert.rejects(library.select('../outside'));
  await library.select('demo');
  assert.equal((await readIconThemes(dir)).active, 'demo');
  await rm(join(dir, 'demo'), {recursive: true});
  assert.equal((await readIconThemes(dir)).active, '');
  await library.select('');
});

test('rejects unsafe and oversized assets, links and malformed manifests', async t => {
  const {dir, file} = await fixture(t);

  for (const svg of [
    '<svg><script/></svg>',
    '<svg onload="x"></svg>',
    '<svg><image href="https://example.org"/></svg>',
    '<svg>' + 'x'.repeat(65536) + '</svg>',
  ]) {
    await writeFile(file, svg);
    assert.deepEqual((await readIconThemes(dir)).invalid, ['demo']);
  }

  await rm(file);
  await writeFile(join(dir, 'outside.svg'), '<svg></svg>');
  await symlink(join(dir, 'outside.svg'), file);
  assert.deepEqual((await readIconThemes(dir)).invalid, ['demo']);
  await writeFile(join(dir, 'demo', 'theme.json'), '{');
  assert.deepEqual((await readIconThemes(dir)).invalid, ['demo']);
});

test('reloads a changed nested SVG', {timeout: 5000}, async t => {
  const {dir, file} = await fixture(t);
  let signal!: () => void;
  const event = new Promise<void>(resolve => {
    signal = resolve;
  });

  const library = iconLibrary(dir, signal);
  t.after(() => library.close());
  const first = await library.list();
  await writeFile(file, '<svg><rect/></svg>');
  const timer = setTimeout(() => assert.fail('missing change event'), 4000);
  t.after(() => clearTimeout(timer));
  await event;
  assert.notDeepEqual((await library.list()).packs, first.packs);
});

test('rejects references outside the pack and keeps valid siblings usable', async t => {
  const {dir} = await fixture(t);
  const bad = join(dir, 'bad');
  await mkdir(bad);
  await writeFile(join(dir, 'outside.svg'), '<svg></svg>');

  for (const file of [
    '../outside.svg',
    'https://example.org/a.svg',
    'missing.svg',
  ]) {
    await writeFile(
      join(bad, 'theme.json'),
      JSON.stringify({schemaVersion: 1, icons: {file}}),
    );

    const state = await readIconThemes(dir);
    assert.deepEqual(state.invalid, ['bad']);
    assert.deepEqual(
      state.packs.map(p => p.id),
      ['demo'],
    );
  }
});
