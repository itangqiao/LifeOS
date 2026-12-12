import {createHash,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {FilesystemSupervisor} from './filesystem.ts';
import {decodeFamily,encodeFamily} from '../../plugins/family-graph/src/archive.ts';
import {parseFamily,type Family} from '../../plugins/family-graph/src/model.ts';
import {createFamilyResourceService,FamilyResourceError,type FamilyResourcePort} from '../../plugins/family-graph/src/resource-port.ts';
import {writePrivateNew} from '../../plugins/family-graph/src/private-files.ts';
import {encryptBackup,decryptBackup,ENCRYPTED_LIMIT} from '../../plugins/family-graph/src/encrypted-backup.ts';

const UUID='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const id=new RegExp('^'+UUID+'$'),installation=new RegExp('^'+UUID+':'+UUID+'$'),versionPattern=new RegExp('^'+UUID+':'+UUID+':'+UUID+'$'),hex=/^[a-f0-9]{64}$/;
const LIMIT=192*1024;
const missing=(e:unknown)=>(e as NodeJS.ErrnoException)?.code==='ENOENT';
export class FamilyInput extends Error{}
export class FamilyConflict extends Error{}
type Stored={revision:string;archive:Buffer;family:Family};
export type FamilyArchiveSnapshot={installationRevision:string;version:string|null;family:Family|null};
function base64(x:unknown,max:number){
 if(typeof x!=='string'||x.length>Math.ceil(max/3)*4)throw new FamilyInput('invalid encoded archive');
 const b=Buffer.from(x,'base64');if(b.length>max||b.toString('base64')!==x)throw new FamilyInput('invalid encoded archive');return b;
}
async function read(dir:string|null):Promise<Stored|null>{
 if(!dir)return null;
 let fd;
 try{fd=await open(join(dir,'current.json'),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}catch(e){if(missing(e))return null;throw e;}
 try{
  const s=await fd.stat();if(!s.isFile()||s.nlink!==1||s.size>LIMIT||(s.mode&0o077)!==0||(typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('unsafe family archive');
  const bytes=await fd.readFile();if(bytes.length>LIMIT)throw Error('family archive size exceeded');
  const x=JSON.parse(bytes.toString('utf8'));
  if(!x||Object.keys(x).sort().join(',')!=='archive,revision,schema'||x.schema!==1||typeof x.revision!=='string'||!id.test(x.revision))throw Error('invalid family archive record');
  const archive=base64(x.archive,128*1024),family=decodeFamily(archive);
  if(!encodeFamily(family).equals(archive))throw Error('noncanonical family archive');
  return {revision:x.revision,archive,family};
 }catch{throw Error('family archive invalid or unavailable');}finally{await fd.close();}
}
async function write(dir:string,archive:Buffer){
 const revision=randomUUID(),temp=join(dir,'.current-'+randomUUID()+'.tmp');
 const bytes=Buffer.from(JSON.stringify({schema:1,revision,archive:archive.toString('base64')}));
 try{await writePrivateNew(temp,bytes,LIMIT);await rename(temp,join(dir,'current.json'));return revision;}
 catch{throw new FamilyConflict('family write outcome unknown; reopen');}
 finally{await rm(temp,{force:true}).catch(()=>{});}
}
type Operation=
 |{action:'initialize';installationRevision:string;confirm:'family.graph'}
 |{action:'preview';version:string;patch:unknown}
 |{action:'commit';version:string;patch:unknown;candidateDigest:string;confirm:string}
 |{action:'backup';version:string;passphrase:string;confirm:string}
 |{action:'restore-preview';version:string|null;installationRevision:string;backup:string;passphrase:string}
 |{action:'restore';version:string|null;installationRevision:string;backup:string;passphrase:string;candidateDigest:string;confirm:string};
function validVersion(v:unknown):v is string{return typeof v==='string'&&versionPattern.test(v);}
function validInstallation(v:unknown):v is string{return typeof v==='string'&&installation.test(v);}
function validSecret(v:unknown):v is string{return typeof v==='string'&&Buffer.byteLength(v)>=16&&Buffer.byteLength(v)<=1024&&!/[\u0000\r\n]/u.test(v);}
export function parseFamilyOperation(raw:unknown):Operation{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new FamilyInput('invalid family operation');
 const x=raw as Record<string,unknown>,exact=(keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
 const digest=typeof x.candidateDigest==='string'&&hex.test(x.candidateDigest)&&x.confirm===x.candidateDigest;
 if(x.action==='initialize'&&exact(['action','installationRevision','confirm'])&&validInstallation(x.installationRevision)&&x.confirm==='family.graph')return x as Operation;
 if(x.action==='preview'&&exact(['action','version','patch'])&&validVersion(x.version)&&Array.isArray(x.patch))return x as Operation;
 if(x.action==='commit'&&exact(['action','version','patch','candidateDigest','confirm'])&&validVersion(x.version)&&Array.isArray(x.patch)&&digest)return x as Operation;
 if(x.action==='backup'&&exact(['action','version','passphrase','confirm'])&&validVersion(x.version)&&validSecret(x.passphrase)&&x.confirm===x.version)return x as Operation;
 if((x.action==='restore-preview'||x.action==='restore')&&(x.version===null||validVersion(x.version))&&validInstallation(x.installationRevision)&&typeof x.backup==='string'&&validSecret(x.passphrase)){
  if(x.action==='restore-preview'&&exact(['action','version','installationRevision','backup','passphrase'])||x.action==='restore'&&exact(['action','version','installationRevision','backup','passphrase','candidateDigest','confirm'])&&digest){base64(x.backup,ENCRYPTED_LIMIT);return x as Operation;}
 }
 throw new FamilyInput('invalid family operation');
}
export async function observeFamilyArchive(root:string):Promise<FamilyArchiveSnapshot>{
 return new FilesystemSupervisor(root,undefined,undefined,500).withFamilyBusiness(async ctx=>{
  const s=await read(ctx.directory);
  return {installationRevision:ctx.revision,version:s?ctx.revision+':'+s.revision:null,family:s?.family??null};
 });
}
/** Fixed first-party trusted local resource. All operations, including CAS and
 * backup/restore, run inside the same catalog/static lock as lifecycle changes. */
export async function familyArchiveOperation(root:string,raw:unknown){
 const op=parseFamilyOperation(raw);
 return new FilesystemSupervisor(root,undefined,undefined,500).withFamilyBusiness(async ctx=>{
  const s=await read(ctx.directory),version=s?ctx.revision+':'+s.revision:null;
  const snapshot=(family:Family,revision:string):FamilyArchiveSnapshot=>({installationRevision:ctx.revision,version:ctx.revision+':'+revision,family});
  const publish=async(family:Family)=>{
   const archive=encodeFamily(family);let dir:string;
   try{dir=await ctx.ensure();}catch{throw new FamilyConflict('family initialization outcome unknown; reopen');}
   return snapshot(decodeFamily(archive),await write(dir,archive));
  };
  if(op.action==='initialize'){
   if(op.installationRevision!==ctx.revision||s)throw new FamilyConflict('family already initialized or installation changed');
   return publish(parseFamily({focus:'ego',people:[{id:'ego',name:'小明',sex:'unknown'}],links:[]}));
  }
  if(op.version!==version)throw new FamilyConflict('family version changed; reopen');
  if(op.action==='restore-preview'||op.action==='restore'){
   if(op.installationRevision!==ctx.revision)throw new FamilyConflict('family installation changed');
   const secret=Buffer.from(op.passphrase,'utf8');let family:Family;
   try{family=decryptBackup(base64(op.backup,ENCRYPTED_LIMIT),secret).family;}catch{throw new FamilyInput('invalid encrypted backup or passphrase');}finally{secret.fill(0);}
   const archive=encodeFamily(family);
   const candidateDigest=createHash('sha256').update(JSON.stringify(['family.restore.v1',ctx.revision,version,createHash('sha256').update(archive).digest('hex')])).digest('hex');
   if(op.action==='restore-preview')return {candidateDigest,counts:{people:family.people.length,links:family.links.length,titles:family.titles?.length??0}};
   if(op.candidateDigest!==candidateDigest)throw new FamilyConflict('restore preview changed');
   return publish(family);
  }
  if(!s||version===null)throw new FamilyConflict('initialize family archive first');
  if(op.action==='backup'){
   const secret=Buffer.from(op.passphrase,'utf8');
   try{return {backup:encryptBackup(s.family,secret).toString('base64')};}
   catch{throw new FamilyInput('encrypted backup failed');}finally{secret.fill(0);}
  }
  const port:FamilyResourcePort={
   binding:{resourceId:'family.graph:private-archive',incarnation:ctx.revision},
   read:async()=>{const current=await read(ctx.directory);if(!current)throw new FamilyResourceError('unavailable');return {version:ctx.revision+':'+current.revision,archive:current.archive};},
   compareAndSwap:async(expected,archive)=>{
    const current=await read(ctx.directory);
    if(!current||!ctx.directory)return {status:'unavailable'};
    if(expected!==ctx.revision+':'+current.revision)return {status:'conflict'};
    return {status:'written',version:ctx.revision+':'+await write(ctx.directory,archive)};
   }
  };
  const service=createFamilyResourceService(port);
  // Validate the patch against the current canonical snapshot before invoking
  // commit; domain validation errors are input errors, CAS failure is unknown.
  if(op.action==='preview'){
   try{return await service.preview(op.version,op.patch);}catch(e){if(e instanceof FamilyResourceError)throw e;throw new FamilyInput('invalid family edit');}
  }
  let preview;try{preview=await service.preview(op.version,op.patch);}catch(e){if(e instanceof FamilyResourceError)throw e;throw new FamilyInput('invalid family edit');}
  if(preview.candidateDigest!==op.candidateDigest)throw new FamilyConflict('family edit preview changed');
  return service.commit(op.version,op.patch,op.candidateDigest);
 });
}
