import IntelligenceInbox from '@/src/features/intelligence/components/intelligence-inbox';
import Link from 'next/link';
export const dynamic='force-dynamic';
export default function Page(){return <main className="content"><div className="page-head" style={{flexWrap:'wrap',minWidth:0}}><h1>AI 情报 · 收件箱</h1><Link className="btn" href="/apps/ai.intelligence">返回情报工作区</Link></div><IntelligenceInbox/></main>;}
