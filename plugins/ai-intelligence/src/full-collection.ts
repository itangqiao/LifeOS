import { collectIntelligence } from './chatgpt-notes.ts';
import { collectModelNotes } from './model-notes.ts';
import type { ReleaseReport } from './releases.ts';
/** Existing five-request collector remains available to existing clients and tests. */
export async function collectFullIntelligence(fetcher:typeof fetch=fetch,now=()=>new Date()):Promise<ReleaseReport>{
 const [report,models]=await Promise.all([collectIntelligence(fetcher,now),collectModelNotes(fetcher,now)]);
 return {...report,checkedAt:now().toISOString(),models};
}
