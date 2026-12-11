import type {ThreeProjection} from './three-projection.ts';
export function createFamily3D(slot:HTMLElement,onSelect:(id:string)=>void):{show(all:ThreeProjection,state:{center:string;root:string;selected:string}):void;dispose():void};
