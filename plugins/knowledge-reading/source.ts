/** P0: supported direct video links only; no redirects or outbound requests. */
export type VideoSource = Readonly<{ url: string; key: string }>;

export function parseVideoSource(input: string): VideoSource {
  if (input.length > 4096) throw new Error('invalid video link');
  const u = new URL(input.trim());
  if (u.origin !== 'https://www.bilibili.com' || u.username || u.password)
    throw new Error('unsupported video host');
  const id = /^\/video\/(BV[0-9A-Za-z]{10}|av[1-9][0-9]{0,19})\/?$/.exec(u.pathname)?.[1];
  if (!id) throw new Error('unsupported video path');
  const pages = u.searchParams.getAll('p');
  const page = pages[0] ?? '1';
  if (pages.length > 1 || !/^[1-9][0-9]{0,5}$/.test(page))
    throw new Error('invalid video page');
  return { url: `https://www.bilibili.com/video/${id}${page === '1' ? '' : `?p=${page}`}`, key: `${id}:${page}` };
}

/** Called only with an observed provider note; never infer missing text from a summary. */
export function verifyImportedNote(expected: VideoSource, observed: {
  sourceUrl: string; providerNoteId: string; original: string; summary: string;
}) {
  if (parseVideoSource(observed.sourceUrl).key !== expected.key)
    throw new Error('source mismatch');
  if (!observed.providerNoteId.trim() || observed.providerNoteId.length > 256)
    throw new Error('missing or invalid provider note identifier');
  for (const text of [observed.original, observed.summary]) {
    if (!text.trim() || text.length > 2_000_000)
      throw new Error('missing or oversized provider content');
  }
  return { sourceUrl: expected.url, providerNoteId: observed.providerNoteId, original: observed.original, summary: observed.summary };
}
