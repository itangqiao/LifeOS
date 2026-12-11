'use client';
import {useEffect,useState} from 'react';
import {Moon,Sun,Monitor} from 'lucide-react';
type Mode='system'|'light'|'dark';
const key='lifeos.theme';
const labels={system:'跟随系统',light:'浅色主题',dark:'深色主题'};
const next:Record<Mode,Mode>={system:'dark',dark:'light',light:'system'};
function apply(mode:Mode){
 if(mode==='system')document.documentElement.removeAttribute('data-theme');
 else document.documentElement.dataset.theme=mode;
}
export default function ThemeSwitch(){
 const [mode,setMode]=useState<Mode>('system');
 useEffect(()=>{
  function sync(){let value:Mode='system';try{const saved=localStorage.getItem(key);if(saved==='light'||saved==='dark')value=saved;}catch{}setMode(value);apply(value);}
  sync();window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);
 },[]);
 const Icon=mode==='dark'?Moon:mode==='light'?Sun:Monitor;
 function toggle(){const value=next[mode];setMode(value);apply(value);try{if(value==='system')localStorage.removeItem(key);else localStorage.setItem(key,value);}catch{}}
 return <button type="button" className="theme-switch" aria-label={'当前'+labels[mode]+'；切换为'+labels[next[mode]]} title={'切换为'+labels[next[mode]]} onClick={toggle}><Icon size={16}/><span>{labels[mode]}</span></button>;
}
