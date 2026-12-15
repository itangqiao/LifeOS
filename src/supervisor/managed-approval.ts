import { createHash } from 'node:crypto';
import { parseManifest } from '../../packages/plugin-sdk/src/index.ts';
import type { ManagedTool } from './managed-registry.ts';
import type { ApprovalRecord } from './runtime-approvals.ts';
import type { RuntimeApproval } from './runtime-policy.ts';

export type ManagedApprovalStatus = 'matched' | 'revoked' | 'missing' | 'changed';

export function approvalManifestHash(manifest: unknown) {
  return createHash('sha256').update(JSON.stringify(parseManifest(manifest))).digest('hex');
}

// Compare the same binding at installation and on every subsequent use.
// This is a pure comparison, not a substitute for reading under the approval lock.
export function matchesActiveApproval(record: ApprovalRecord, manifest: unknown, expected: RuntimeApproval) {
  const approved = record.approval;
  return record.state === 'approved' &&
    approved.pluginId === expected.pluginId && approved.version === expected.version &&
    approved.image === expected.image && approved.profile === expected.profile &&
    record.manifestHash === approvalManifestHash(manifest);
}

export function managedApprovalStatus(tool: ManagedTool, record?: ApprovalRecord): ManagedApprovalStatus {
  if (!record) return 'missing';
  if (record.approvalId !== tool.approvalId) return 'changed';
  if (record.state === 'revoked') return 'revoked';
  if (tool.approval.pluginId !== tool.manifest.id || tool.approval.version !== tool.manifest.version)
    return 'changed';
  return matchesActiveApproval(record, tool.manifest, tool.approval) ? 'matched' : 'changed';
}
