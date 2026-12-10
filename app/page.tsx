import { readState } from '@/src/modules/store';
import { catalog } from '@/src/modules/catalog';
import Workbench from '@/components/workbench';
export const dynamic='force-dynamic';
export default async function Page(){return <Workbench catalog={catalog} initial={await readState()}/>;}
