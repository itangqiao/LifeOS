'use client';
import {useEffect, useState} from 'react';
import type {ActivationSnapshot} from '@/src/supervisor/filesystem';
import {readBuiltinCatalog, type BuiltinCatalog} from '../model/builtin-catalog';

type Result = {snapshot:ActivationSnapshot; attempt:number; catalog:BuiltinCatalog|null; error:string};

// One request per activation read, shared by the list, guide, updates and details.
// Changing tabs does not retry a failed request or revive an old install plan.
export function useBuiltinCatalog(snapshot:ActivationSnapshot|null) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Result|null>(null);
  useEffect(() => {
    if (!snapshot) return;
    let alive = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    async function load(current:ActivationSnapshot) {
      let catalog:BuiltinCatalog|null = null;
      let error = '';
      try {
        const response = await fetch('/api/plugins?builtin=catalog', {cache:'no-store', signal:controller.signal});
        if (response.status === 401 || response.status === 403) {
          error = '无权读取内置目录，请确认访问权限后重试。';
        } else {
          if (!response.ok) throw Error('catalog');
          catalog = readBuiltinCatalog(await response.json(), current);
          if (!catalog) error = '内置目录与当前插件状态不一致，请重新读取。';
        }
      } catch {
        error = '内置目录读取失败，请重试。';
      } finally {
        clearTimeout(timeout);
      }
      if (alive) setResult({snapshot:current, attempt, catalog, error});
    }
    void load(snapshot);
    return () => {alive = false; clearTimeout(timeout); controller.abort();};
  }, [snapshot, attempt]);
  const current = result?.snapshot === snapshot && result.attempt === attempt ? result : null;
  return {
    catalog:current?.catalog ?? null,
    error:current?.error ?? '',
    refresh:() => setAttempt(n => n + 1),
  };
}
