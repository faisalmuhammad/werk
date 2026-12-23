import assert from 'node:assert/strict';
import {test} from 'node:test';

import {FileIndex, FileMatches} from '../src/workspace/file-index.ts';

test('concurrent queries share a scan and refresh only the changed root', async () => {
  const events = new Map<string, () => void>();
  const index = new FileIndex((root, change) => {
    events.set(root, change);

    return () => events.delete(root);
  });
  let calls = 0;
  const load = async () => [String(++calls)];
  const first = index.get('/work', load);
  assert.equal(first, index.get('/work', load));
  const other = index.get('/worktree', load);
  await Promise.all([first, other]);
  assert.equal(calls, 2);
  events.get('/work')!();
  assert.equal(other, index.get('/worktree', load));
  assert.equal((await index.get('/work', load))[0]!.path, '3');
  index.clear();
  assert.equal(events.size, 0);
});

test('failed or superseded scans cannot poison the next search', async () => {
  const index = new FileIndex();
  const fail = async () => {
    throw new Error('scan failed');
  };
  await assert.rejects(index.get('/', fail), /scan failed/);
  const old = index.get('/', fail);
  index.clear();
  const next = index.get('/', async () => ['fresh.ts']);
  await assert.rejects(old, /scan failed/);
  assert.equal(index.get('/', fail), next);
  assert.equal((await next)[0]!.path, 'fresh.ts');
  index.clear();
});

test('visibility and sandbox identity isolate identical paths', async () => {
  const index = new FileIndex();
  const load = async () => ['file'];
  const scans = [
    index.get('/', load, {hidden: false}),
    index.get('/', load, {hidden: true}),
    index.get('/', load, {sandbox: 'one'}),
    index.get('/', load, {sandbox: 'two'}),
  ];
  assert.equal(new Set(scans).size, 4);
  await Promise.all(scans);
  index.clear();
});

test('unwatched roots expire even after repeated hits', async t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const index = new FileIndex();
  const load = async () => ['file'];
  const first = await index.get('/', load);
  t.mock.timers.tick(1500);
  assert.equal(await index.get('/', load), first);
  t.mock.timers.tick(501);
  assert.notEqual(await index.get('/', load), first);
  index.clear();
});

test('top 100 keeps ties stable across mounts and ranks names ahead of folders', async () => {
  const index = new FileIndex();
  const paths = Array.from({length: 150}, (_, i) => `user/${i}.ts`);
  const matches = new FileMatches(' U s E r ');
  matches.add('one', await index.get('/one', async () => paths));
  matches.add('two', await index.get('/two', async () => ['User.ts']));
  assert.deepEqual(matches.paths(), [
    'two/User.ts',
    ...paths.slice(0, 99).map(path => 'one/' + path),
  ]);
  index.clear();
});

test('edits update the affected paths without rescanning the workspace', async () => {
  let scans = 0;
  const index = new FileIndex();
  const read = () =>
    index.get(
      '/repo',
      async () => {
        scans++;
        return ['src/keep.ts', 'src/old.ts'];
      },
      {
        refresh: async paths => {
          assert.deepEqual(paths, ['src/old.ts', 'src/new.ts']);
          return ['src/new.ts'];
        },
      },
    );
  const first = await read();
  index.changed('/repo/src/old.ts');
  index.changed('/repo/src/new.ts');
  index.changed('/repo/src/new.ts');
  index.changed('/repo-other/src/other.ts');
  const next = await read();
  assert.equal(first[0], next[0]);
  assert.deepEqual(
    next.map(f => f.path),
    ['src/keep.ts', 'src/new.ts'],
  );
  assert.equal(scans, 1);
  index.changed('/repo/.gitignore');
  await read();
  assert.equal(scans, 2);
  index.clear();
});

test('cancellation stops ranking before later batches', async () => {
  const index = new FileIndex();
  const files = await index.get('/', async () => [
    ...Array<string>(8192).fill('other'),
    'target',
  ]);
  const controller = new AbortController();
  const matches = new FileMatches('target');
  const pending = matches.rank('repo', files, controller.signal);
  controller.abort();
  await pending;
  assert.deepEqual(matches.paths(), []);
  const next = new FileMatches('target');
  await next.rank('repo', files, new AbortController().signal);
  assert.deepEqual(next.paths(), ['repo/target']);
  index.clear();
});
