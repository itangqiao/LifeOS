'use client';
import Link from 'next/link';
import { AppWindow, BookOpen, Bookmark, Network, Rss, Users } from 'lucide-react';
import type { ActivationSnapshot } from '@/src/supervisor/filesystem';
import { WEBDECK_ID } from '@/src/modules/webdeck-entry';
import { enabledPluginApps, pluginAppHref } from '@/src/modules/plugin-apps';

export {
  usePluginWorkspace,
  type AppWorkspaceState,
} from '@/src/features/plugin-management/hooks/use-plugin-workspace';

export function PluginAppLinks({
  snapshot,
  currentId,
  pending = false,
}: {
  snapshot: ActivationSnapshot | null;
  currentId?: string;
  pending?: boolean;
}) {
  const enabled = enabledPluginApps(snapshot);
  const apps = [
    ...enabled.filter((a) => a.manifest.id !== WEBDECK_ID),
    ...enabled.filter((a) => a.manifest.id === WEBDECK_ID),
  ];
  return (
    <nav aria-label="已启用应用" className="app-navigation">
      <p className="nav-caption">应用</p>
      {apps.map(({ manifest: m }) => {
        const Icon = appIcons[m.id as keyof typeof appIcons] ?? AppWindow;
        return (
          <Link
            key={m.id}
            href={pluginAppHref(m.id)}
            className={'nav-item ' + (currentId === m.id ? 'selected' : '')}
            aria-current={currentId === m.id ? 'page' : undefined}
            aria-label={m.name}
            title={m.name}
          >
            <Icon size={18} />
            <span>{m.name}</span>
          </Link>
        );
      })}
      {!apps.length && (
        <p className="nav-caption app-nav-empty">
          {pending ? '正在读取应用…' : snapshot ? '暂无已启用应用' : '应用列表读取失败'}
        </p>
      )}
    </nav>
  );
}
const appIcons = {
  'knowledge.reading': BookOpen,
  'ai.intelligence': Rss,
  'network.diagnostics': Network,
  'family.graph': Users,
  'webdeck.bookmarks': Bookmark,
};
