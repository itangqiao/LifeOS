import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata={title:'LifeOS · 个人工作台',description:'插件化个人工作台'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN" suppressHydrationWarning><body>{children}</body></html>}
