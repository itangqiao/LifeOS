'use client';
import {App} from './App';
import './style.css';
/** Native host adapter; mount only after authenticated host API is available. */
export default function NativeWorkspace(){return <div className="webdeck-ui-root"><App host/></div>;}
