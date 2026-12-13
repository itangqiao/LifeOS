export const builtinPipe:Readonly<{id:'knowledge.reading'; version:'0.1.0'; entry:'worker.mjs'; protocol:string; digest:string}>;
declare const brand:unique symbol;
export type ReadingRuntimeSnapshot=Readonly<{revision:string; [brand]:true}>;
export function probeBuiltin(record:typeof builtinPipe,root:string):Promise<{id:string;protocol:string;pid:number}>;
export function stageReadingRuntime(root:string,installation:string,packagedDist:string):Promise<void>;
export function openReadingRuntime(root:string,revision:string):Promise<ReadingRuntimeSnapshot>;
export function assertReadingRuntimeIdle(root:string):Promise<void>;
export function recoverReadingRuntime(snapshot:ReadingRuntimeSnapshot):Promise<'idle'|'recovered'>;
export class ReadingExitUnconfirmed extends Error {readonly code:'READING_EXIT_UNCONFIRMED'}
export function runInstalledReading(snapshot:ReadingRuntimeSnapshot,cwd:string,leaf:string,
  onProgress:(progress:{phase:'extracting'|'transcribing';percent:number|null})=>void,
  signal?:AbortSignal):Promise<{engine:'whisper.cpp';engineVersion:string;model:string;original:string;
    segments:Array<{startMs:number;endMs:number;text:string}>}>;
