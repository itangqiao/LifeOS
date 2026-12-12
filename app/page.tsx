import { readState } from '@/src/modules/persistence/planning-state-file';
import { catalog } from '@/src/modules/catalog';
import Workbench from '@/src/features/home/components/workbench';
export const dynamic='force-dynamic';
const pages={catalog:'规划目录',audit:'操作日志',settings:'系统设置'} as const;
export default async function Page({searchParams}:{searchParams:Promise<{page?:string|string[]}>}){const value=(await searchParams).page;const page=typeof value==='string'&&Object.hasOwn(pages,value)?pages[value as keyof typeof pages]:'概览';return <Workbench key={page} catalog={catalog} initial={await readState()} page={page}/>;}
