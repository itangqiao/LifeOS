'use client';
import { useState, useRef } from 'react';
import { builtinApps } from '@/src/modules/plugin-apps';
import { removalNotice, removalScope } from '@/src/modules/removal-scope';
import type { UninstallPlan, ActivationSnapshot } from '@/src/supervisor/filesystem';
import { notifyPluginChange } from '../api/workspace-change';
import { pluginCenterApi, type PackagePreview, type InstallReceipt } from '../api/plugin-center';
import type { BuiltinPlan } from '../model/builtin-catalog';
import { useBuiltinCatalog } from './use-builtin-catalog';
import { errorMessage, usePluginCenterState } from './use-plugin-center-state';

export function usePluginLifecycle(onInstalled: () => void) {
  const {
    center,
    run,
    load,
    readBack,
    applySnapshot,
    refreshUnlessPending,
    refreshHealth,
    setError,
    setNotice,
  } = usePluginCenterState();
  const { activation, statusError } = center;
  const builtins = useBuiltinCatalog(activation);
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PackagePreview | null>(null);
  const [plan, setPlan] = useState<(UninstallPlan & { activationToken: string }) | null>(null);
  const [stage, setStage] = useState<1 | 2>(1);
  const [data, setData] = useState<'keep' | 'purge'>('keep');
  const [confirmation, setConfirmation] = useState('');
  const scope = plan ? removalScope(plan, stage === 1 ? null : data) : null;

  function refreshCatalog() {
    builtins.refresh();
    void refreshHealth();
  }
  function selectFile(next: File | null) {
    setFile(next);
    setPreview(null);
  }
  function clearFile() {
    selectFile(null);
    if (input.current) input.current.value = '';
  }

  async function inspect() {
    if (!file) return;
    setPreview(null);
    await run('检查安装包', async () => {
      if (file.size > 12 * 1024 * 1024) throw Error('安装包超过 12 MiB');
      setPreview(await pluginCenterApi.inspect(file));
    });
  }

  const existing = preview && activation?.plugins.find((m) => m.id === preview.manifest.id);
  async function install() {
    if (!file || !preview || plan || statusError || !activation || existing) return;
    const { id, version } = preview.manifest;
    await run('安装程序文件', async () => {
      let receipt: InstallReceipt | undefined;
      let failure = '';
      try {
        receipt = await pluginCenterApi.install(file, preview.sha256);
      } catch (e) {
        failure = errorMessage(e);
      }
      // Reconcile with a new read before allowing any retry.
      let snapshot: ActivationSnapshot;
      try {
        snapshot = await readBack();
      } catch {
        throw Error('安装结果尚未核实，请刷新插件列表后再决定是否重试。');
      }
      const match = snapshot.plugins.find((m) => m.id === id);
      if (!match) throw Error((failure ? failure + '。' : '') + '最新列表未找到 ' + id + '，可核对后重试。');
      if (receipt?.installed !== true || receipt.id !== id || match.version !== version) return;
      notifyPluginChange();
      clearFile();
      onInstalled();
      setNotice('已安装 ' + id + (receipt.restoredData ? '，已恢复保留的业务文件' : '') + '；默认停用。');
      refreshUnlessPending();
    });
  }
  async function installBuiltin(p: BuiltinPlan) {
    const entry = builtins.catalog?.previews.find((item) => item.id === p.id);
    if (
      !activation ||
      statusError ||
      plan ||
      p.token !== activation.token ||
      !entry ||
      entry.installedVersion !== null ||
      entry.sha256 !== p.sha256
    )
      return;
    await run('安装内置插件', async () => {
      const r = await pluginCenterApi.installBuiltin(p);
      notifyPluginChange();
      setNotice(
        '已安装 ' +
          r.id +
          '；默认停用。' +
          (r.id === builtinApps.reading.id
            ? '请启用后从侧栏打开知识精读。'
            : '请启用后检查 LifeOS HTTPS 工作台入口。'),
      );
      await load();
      onInstalled();
    });
  }
  async function upgradeBuiltin(p: BuiltinPlan, rollback = false) {
    const entry = builtins.catalog?.previews.find((item) => item.id === p.id);
    if (!activation || statusError || plan || p.token !== activation.token || !entry) return;
    if (
      rollback
        ? !entry.canRollback || entry.rollbackSha256 !== p.sha256
        : !entry.canUpgrade || entry.sha256 !== p.sha256
    )
      return;
    await run(rollback ? '回滚内置插件注册包' : '更新内置插件', async () => {
      applySnapshot(await pluginCenterApi.upgradeBuiltin(p, rollback));
      refreshUnlessPending();
      notifyPluginChange();
      setNotice('网页收藏注册包已' + (rollback ? '回滚' : '更新') + '；启用状态和独立业务数据保持不变。');
    });
  }
  async function toggle(id: string, enabled: boolean) {
    if (!activation) return;
    await run(enabled ? '启用插件' : '停用插件', async () => {
      applySnapshot(await pluginCenterApi.toggle(id, enabled, activation.token));
      refreshUnlessPending();
      notifyPluginChange();
      setNotice(
        (enabled ? '已启用 ' : '已停用 ') +
          id +
          (enabled && id === 'webdeck.bookmarks'
            ? '；入口状态可在详情中查看。'
            : enabled
              ? '；有页面的应用可从侧栏进入。'
              : ''),
      );
    });
  }
  async function begin(id: string) {
    if (!activation) return;
    await run('检查卸载影响', async () => {
      const p = await pluginCenterApi.plan(id);
      setData('keep');
      setConfirmation('');
      setStage(1);
      setPlan({ ...p, activationToken: activation.token });
    });
  }
  const stalePlan = !!plan && !!activation && plan.activationToken !== activation.token;
  async function uninstall() {
    if (
      statusError ||
      !activation ||
      !plan ||
      stalePlan ||
      plan.blockers.length ||
      stage !== 2 ||
      (data === 'purge' && confirmation !== plan.id)
    )
      return;
    await run('清理插件文件', async () => {
      const result = await pluginCenterApi.uninstall(plan, data, confirmation);
      notifyPluginChange();
      setPlan(null);
      setNotice(removalNotice(result));
      await load();
    });
  }

  function cancelRemoval() {
    setPlan(null);
    setError('');
  }
  return {
    center,
    builtins,
    refreshCatalog,
    installBuiltin,
    upgradeBuiltin,
    toggle,
    local: { input, file, preview, existing, selectFile, clearFile, inspect, install },
    removal: {
      plan,
      stalePlan,
      stage,
      setStage,
      data,
      setData,
      confirmation,
      setConfirmation,
      scope,
      begin,
      uninstall,
      cancelRemoval,
    },
  };
}
