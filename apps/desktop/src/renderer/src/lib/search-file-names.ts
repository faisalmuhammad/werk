import {host} from './host';

/** Give each in-flight search its own lifetime, even across multiple windows. */
export async function searchFileNames(
  path: string,
  query: string,
  signal?: AbortSignal,
) {
  if (!signal) return host.searchFiles(path, query);
  if (signal.aborted) return [];

  const id = crypto.randomUUID();
  const cancel = () => void host.cancelFileSearch(id).catch(() => {});
  signal.addEventListener('abort', cancel, {once: true});
  try {
    return await host.searchFiles(path, query, id);
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
