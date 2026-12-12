import type {Calculator} from '../src/model.ts';
declare const relationship: Calculator & ((options: Parameters<Calculator>[0] & {reverse?:boolean})=>string[]);
export default relationship;
