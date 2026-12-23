/** A snapshot is shared by all searches of one absolute root, including while it is being built. */
type Entry = {
  files: Promise<IndexedFile[]>;
  release?: () => void;
  timer?: NodeJS.Timeout;
};

type IndexedFile = {path: string; lower: string; name: string};
type Watch = (root: string, invalidate: () => void) => () => void;

function prepare(path: string): IndexedFile {
  const lower = path.toLowerCase();

  return {path, lower, name: lower.slice(lower.lastIndexOf('/') + 1)};
}

// Bound memory and the lifetime of watches left behind by switching worktrees.
// Even healthy watches can miss events (including changes to global git ignores).
const MAX_ROOTS = 8;
const WATCHED_MS = 60_000;
const UNWATCHED_MS = 2_000;

export class FileIndex {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly watch?: Watch) {}

  get(
    root: string,
    load: () => Promise<string[]>,
    options: {hidden?: boolean; sandbox?: string} = {},
  ): Promise<IndexedFile[]> {
    const key = JSON.stringify([root, options.hidden, options.sandbox]);
    const hit = this.entries.get(key);
    if (hit) {
      this.entries.delete(key);
      this.entries.set(key, hit);

      return hit.files;
    }

    if (this.entries.size >= MAX_ROOTS)
      this.drop(this.entries.keys().next().value!);

    const invalidate = () => {
      // An old scan finishing after invalidation must never evict its replacement.
      if (this.entries.get(key) === entry) this.drop(key);
    };
    const entry: Entry = {
      files: Promise.resolve()
        .then(load)
        .then(paths => paths.map(prepare))
        .then(files => {
          if (this.entries.get(key) === entry) {
            const ttl = entry.release ? WATCHED_MS : UNWATCHED_MS;
            entry.timer = setTimeout(invalidate, ttl);
            entry.timer.unref();
          }

          return files;
        })
        .catch(err => {
          invalidate();
          throw err;
        }),
    };
    this.entries.set(key, entry);

    if (this.watch && options.sandbox === undefined) {
      try {
        entry.release = this.watch(root, invalidate);
      } catch {
        // Watch limits or unsupported filesystems: use the short lifetime.
      }
    }

    return entry.files;
  }

  private drop(key: string) {
    const entry = this.entries.get(key);
    this.entries.delete(key);
    clearTimeout(entry?.timer);
    entry?.release?.();
  }

  clear() {
    for (const key of this.entries.keys()) this.drop(key);
  }
}

/** Subsequence match, scored so prefix and word-start hits rank first; -1 for no match. */
function fuzzy(q: string, t: string): number {
  const at = t.indexOf(q);
  if (at === 0) return 1000;
  if (at > 0) return (/[\s/._-]/.test(t[at - 1]!) ? 800 : 500) - at;
  let i = 0;
  let s = 0;

  for (let j = 0; j < t.length && i < q.length; j++)
    if (t[j] === q[i]) {
      s += j === 0 || /[\s/._-]/.test(t[j - 1]!) ? 10 : 1;
      i++;
    }

  return i === q.length ? s : -1;
}

/** How well a path matches a file-name search: hits in the file's own name beat hits in its folders. */
function pathScore(q: string, file: IndexedFile): number {
  const {name, lower: p} = file;
  const inName = fuzzy(q, name);
  if (inName >= 0) return 10_000 + inName - name.length;
  const inPath = fuzzy(q, p);

  return inPath < 0 ? -1 : inPath - p.length / 100;
}

const MAX_FILE_MATCHES = 100;

/** Keep only the best matches. Insert after equal scores to preserve ripgrep and mount order. */
export class FileMatches {
  private readonly query: string;
  private readonly best: {path: string; score: number}[] = [];

  constructor(query: string) {
    this.query = query.toLowerCase().replace(/\s+/g, '');
  }

  add(root: string, files: IndexedFile[]) {
    const best = this.best;

    for (const file of files) {
      const score = pathScore(this.query, file);
      if (score < 0) continue;
      if (best.length === MAX_FILE_MATCHES && score <= best[best.length - 1]!.score)
        continue;

      let lo = 0;
      let hi = best.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (best[mid]!.score >= score) lo = mid + 1;
        else hi = mid;
      }

      best.splice(lo, 0, {path: `${root}/${file.path}`, score});
      if (best.length > MAX_FILE_MATCHES) best.pop();
    }
  }

  paths() {
    return this.best.map(m => m.path);
  }
}
