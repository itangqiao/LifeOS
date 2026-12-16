import type { Metadata } from 'next';
import './globals.css';
import {ProductShellProvider} from '@/src/shell/components/product-shell';
export const metadata:Metadata={title:'LifeOS · 个人工作台',description:'插件化个人工作台',icons:{icon:[{url:'/brand/lifeos-logomark.svg',type:'image/svg+xml'}]}};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="zh-CN" suppressHydrationWarning><body><script dangerouslySetInnerHTML={{__html:"try{var t=localStorage.getItem('lifeos-theme');document.documentElement.dataset.theme=t==='light'?'light':t==='system'&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'}catch(e){}"}}/><ProductShellProvider>{children}</ProductShellProvider></body></html>}
