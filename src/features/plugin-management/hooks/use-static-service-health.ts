'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { readStaticHealth } from '../api/workspace';
import type { ServiceHealth } from '@/src/supervisor/service-health';

export function useStaticServiceHealth() {
  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const seq = useRef(0);
  const refreshHealth = useCallback(async () => {
    const n = ++seq.current;
    let value: ServiceHealth;
    try {
      value = await readStaticHealth(AbortSignal.timeout(5000));
    } catch {
      value = { state: 'unavailable', checkedAt: new Date().toISOString() };
    }
    if (n === seq.current) setHealth(value);
  }, []);
  useEffect(() => {
    void refreshHealth();
    const t = setInterval(() => void refreshHealth(), 15000);
    return () => {
      seq.current++;
      clearInterval(t);
    };
  }, [refreshHealth]);
  return { health, refreshHealth };
}
