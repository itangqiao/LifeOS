import {decodeFamily,encodeFamily} from './archive.ts';
import type {FamilyResourceSnapshot} from './resource-port.ts';

/**
 * Module-local PostgreSQL statement proposal. No driver, connection, migration
 * execution, authorization or public runtime entry point. A trusted host must
 * supply the namespace from an audited resource binding, not from a client.
 */
export const FAMILY_ARCHIVE_LIMIT=128*1024;
export type ArchiveStatement={text:string;values:(string|Buffer)[]};

function checkedVersion(value:unknown):string {
 if(typeof value!=='string'||value.length<1||value.length>256||/[\u0000-\u001f\u007f]/u.test(value)||Buffer.from(value).toString('utf8')!==value)throw Error('invalid archive version');
 return value;
}
function canonicalBytes(value:unknown):Buffer {
 if(!Buffer.isBuffer(value)||value.length<1||value.length>FAMILY_ARCHIVE_LIMIT)throw Error('invalid archive bytes');
 const bytes=Buffer.from(value);
 if(!encodeFamily(decodeFamily(bytes)).equals(bytes))throw Error('noncanonical archive bytes');
 return bytes;
}

/** Schema spelling matches the current internal Kernel namespace plan.
 * This syntactic check cannot prove ownership or grant access. */
export function createPostgresArchivePlan(schema:string) {
 if(typeof schema!=='string'||!/^lifeos_d_[a-f0-9]{48}$/.test(schema))throw Error('invalid family database namespace');
 const table='"'+schema+'"."family_archive_v1"';
 return {
  // Trusted migration administrator only. CREATE-only; no IF NOT EXISTS,
  // upsert, automatic adoption, DROP, or schema/role provisioning.
  createTableSql:'CREATE TABLE '+table+' (slot smallint PRIMARY KEY CHECK (slot = 1), revision text COLLATE "C" NOT NULL CHECK (octet_length(revision) BETWEEN 1 AND 1024), archive bytea NOT NULL CHECK (octet_length(archive) BETWEEN 1 AND '+FAMILY_ARCHIVE_LIMIT+'))',
  readSql:'SELECT revision, archive FROM '+table+' WHERE slot = 1',
  initialize(version:string,archive:Buffer):ArchiveStatement {
   return {text:'INSERT INTO '+table+' (slot, revision, archive) VALUES (1, $1, $2) RETURNING revision',values:[checkedVersion(version),canonicalBytes(archive)]};
  },
  update(expected:string,next:string,archive:Buffer):ArchiveStatement {
   const before=checkedVersion(expected),after=checkedVersion(next);
   if(before===after)throw Error('new archive version required');
   return {text:'UPDATE '+table+' SET revision = $2, archive = $3 WHERE slot = 1 AND revision = $1 RETURNING revision',values:[before,after,canonicalBytes(archive)]};
  }
 };
}

/** Only one canonical row is accepted. A missing row must not auto-initialize. */
export function readArchiveRows(rows:unknown):FamilyResourceSnapshot {
 if(!Array.isArray(rows)||rows.length!==1||!rows[0]||typeof rows[0]!=='object'||Array.isArray(rows[0]))throw Error('expected one archive row');
 const row=rows[0] as Record<string,unknown>;
 return {version:checkedVersion(row.revision),archive:canonicalBytes(row.archive)};
}

/** Statement result only, never proof that COMMIT succeeded. Host must
 * coordinate lifecycle, authorization and version issuance in its transaction. */
export function inspectArchiveUpdateRows(rows:unknown,next:string):'matched'|'no-match' {
 const version=checkedVersion(next);
 if(!Array.isArray(rows))throw Error('invalid archive update result');
 if(rows.length===0)return 'no-match';
 if(rows.length!==1||!rows[0]||typeof rows[0]!=='object'||rows[0].revision!==version)throw Error('uncertain archive update result');
 return 'matched';
}
