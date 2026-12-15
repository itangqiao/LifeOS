import {notFound} from 'next/navigation';
import PluginWorkspace from '@/src/features/plugin-management/components/plugin-workspace';
import {isPluginAppId} from '@/src/modules/plugin-apps';
export const dynamic='force-dynamic';
export default async function AppPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!isPluginAppId(id))notFound();
 return <PluginWorkspace id={id}/>;
}
