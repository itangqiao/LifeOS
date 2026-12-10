import {createCipheriv,createDecipheriv,randomBytes,scryptSync} from 'node:crypto';
import {createBackup,restoreBackup,BACKUP_LIMIT} from './backup.ts';
import type {Family} from './model.ts';
export const ENCRYPTED_LIMIT=384*1024;
const FORMAT='lifeos.family.encrypted-backup';
const KDF='scrypt-n65536-r8-p1';
const CIPHER='aes-256-gcm';
type Header={format:string;version:1;kdf:string;cipher:string;salt:string;iv:string};
function password(p:Buffer) {
  if(p.length<16||p.length>1024) throw Error('passphrase must contain 16–1024 UTF-8 bytes');
}
function key(p:Buffer,salt:Buffer) {
  password(p);
  return scryptSync(p,salt,32,{N:65536,r:8,p:1,maxmem:128*1024*1024});
}
function canonical(value:unknown,size?:number,max=BACKUP_LIMIT):Buffer {
  if(typeof value!=='string'||value.length>Math.ceil(max/3)*4) throw Error('invalid encoding');
  const b=Buffer.from(value,'base64');
  if(b.toString('base64')!==value||(size!==undefined&&b.length!==size)||b.length>max) throw Error('invalid encoding');
  return b;
}
function header(salt:Buffer,iv:Buffer):Header {
  return {format:FORMAT,version:1,kdf:KDF,cipher:CIPHER,salt:salt.toString('base64'),iv:iv.toString('base64')};
}
const aad=(h:Header)=>Buffer.from(JSON.stringify(h));
export function encryptBackup(family:Family,passphrase:Buffer):Buffer {
  password(passphrase);
  const plain=createBackup(family),salt=randomBytes(16),iv=randomBytes(12),h=header(salt,iv);
  let secret:Buffer|undefined;
  try {
    secret=key(passphrase,salt);
    const cipher=createCipheriv(CIPHER,secret,iv,{authTagLength:16});
    cipher.setAAD(aad(h));
    const ciphertext=Buffer.concat([cipher.update(plain),cipher.final()]);
    const bytes=Buffer.from(JSON.stringify({...h,tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')},null,2)+'\n');
    if(bytes.length>ENCRYPTED_LIMIT) throw Error('encrypted backup too large');
    return bytes;
  } finally {secret?.fill(0);plain.fill(0);}
}
export function decryptBackup(bytes:Buffer,passphrase:Buffer) {
  password(passphrase);
  if(bytes.length>ENCRYPTED_LIMIT) throw Error('encrypted backup too large');
  const b=JSON.parse(bytes.toString('utf8'));
  if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).sort().join(',')!=='cipher,ciphertext,format,iv,kdf,salt,tag,version'||b.format!==FORMAT||b.version!==1||b.kdf!==KDF||b.cipher!==CIPHER) throw Error('unsupported encrypted backup');
  const salt=canonical(b.salt,16),iv=canonical(b.iv,12),tag=canonical(b.tag,16),ciphertext=canonical(b.ciphertext);
  const secret=key(passphrase,salt);
  let chunk:Buffer|undefined,tail:Buffer|undefined,plain:Buffer|undefined;
  try {
    const decipher=createDecipheriv(CIPHER,secret,iv,{authTagLength:16});
    decipher.setAAD(aad(header(salt,iv)));
    decipher.setAuthTag(tag);
    chunk=decipher.update(ciphertext);
    tail=decipher.final();
    plain=Buffer.concat([chunk,tail]);
    return restoreBackup(plain);
  } finally {secret.fill(0);chunk?.fill(0);tail?.fill(0);plain?.fill(0);}
}
