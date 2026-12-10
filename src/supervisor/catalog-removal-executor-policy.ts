import { reconcileRemovalJournal,type RemovalJournal } from './catalog-removal-journal.ts';
import type { CatalogWriteRecord } from './catalog-write-plan.ts';
/** Registry adapters authorize exactly the current journal step, never a
 * caller-selected path or a step whose prior checkpoint has not been saved. */
export function assertJournalRemovalStep(journal:RemovalJournal|null,planHash:string,records:readonly CatalogWriteRecord[],id:string,source:'static'|'managed'){
 if(!journal||journal.planHash!==planHash)throw Error('matching removal journal required');
 if(journal.schema!==2||!journal.rootBinding)throw Error('legacy removal journal lacks root binding; manual recovery required');
 const next=reconcileRemovalJournal(journal,records);
 if(next.journal.completed!==journal.completed||next.next?.id!==id||next.next.source!==source)throw Error('current removal checkpoint and exact step required');
 return next.next;
}
