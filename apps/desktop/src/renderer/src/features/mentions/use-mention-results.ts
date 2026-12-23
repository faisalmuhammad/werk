import {useEffect, useMemo, useState} from 'react';

import {searchFileNames} from '@/lib/search-file-names';

import {useMentionDirectory} from './mention-directory';
import {mentionSections, type MentionScope} from './mention-search';

const NO_PATHS: string[] = [];

/**
 * The picker's sections for the `@query` being typed, or none while nothing is. In a project's chat the project's files
 * are searched on the host, a moment after typing pauses, as quick open does.
 */
export function useMentionResults(
  scope: MentionScope | undefined,
  query: string | null,
) {
  const dir = useMentionDirectory();
  const term = query?.trim() ?? '';
  const wantsFiles = scope?.chat === 'project' && term !== '';
  const [found, setFound] = useState<{term: string; paths: string[]}>();

  useEffect(() => {
    if (!wantsFiles) return;
    let live = true;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchFileNames('', term, controller.signal).then(
        paths => live && setFound({term, paths}),
        () => live && setFound({term, paths: []}),
      );
    }, 35);

    return () => {
      live = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [wantsFiles, term]);

  // Until this query's files come, the last query's stay, so the list doesn't flicker empty while typing.
  const paths = wantsFiles ? (found?.paths ?? NO_PATHS) : NO_PATHS;
  const sections = useMemo(
    () =>
      scope && query !== null ? mentionSections(dir, scope, query, paths) : [],
    [dir, scope, query, paths],
  );

  return {sections, searching: wantsFiles && found?.term !== term};
}
