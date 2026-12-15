import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {posix as path} from 'node:path';
import test from 'node:test';
import ts from 'typescript';

// Foundation runs the boundary check once, after frozen install in application.
const printer = ts.createPrinter({removeComments:true});
function moduleSpecifier(node) {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return node.moduleSpecifier;
  if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) return node.argument.literal;
  if (ts.isExternalModuleReference(node)) return node.expression;
  if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) return node.arguments[0];
}

function resolveEdge(file, spec) {
  if (spec.startsWith('@/')) return path.normalize(spec.slice(2));
  if (spec.startsWith('.')) return path.join(path.dirname(file), spec);
  return spec.replace(/^@lifeos\/plugin-/, 'plugins/');
}

function boundaries(file, code) {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  const owner = /^plugins\/([^/]+)\//.exec(file)?.[1];
  const edges = [];
  function visit(node) {
    const spec = moduleSpecifier(node);
    if (spec && ts.isStringLiteralLike(spec)) {
      const target = resolveEdge(file, spec.text);
      const plugin = /^plugins\/([^/]+)/.exec(target)?.[1];
      if ((plugin && plugin !== owner) || (owner && /^(app|components|src)\//.test(target))) {
        const kind = ts.isImportDeclaration(node) && node.importClause?.isTypeOnly ? 'type' : 'load';
        edges.push(file + ' ' + kind + ' ' + target);
      }
    }
    if (!owner && (ts.isStringLiteralLike(node) || ts.isTemplateHead(node)) &&
        (/^knowledge[.-]reading$/.test(node.text) || /^\/api\/knowledge-reading\b/.test(node.text))) {
      const context = printer.printNode(ts.EmitHint.Unspecified, node.parent, source);
      edges.push(file + ' literal ' + context);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return edges;
}

test('host bridges and legacy edges match the reviewed migration ledger', () => {
  const files = execFileSync('git', ['ls-files','-z','--','app','components','src','packages','plugins'],
    {encoding:'utf8'}).split('\0').filter(p => /\.[cm]?[jt]sx?$/.test(p) &&
      !/(^|\/)(tests|fixtures)\/|\.test\./.test(p));
  assert.ok(files.includes('src/features/plugin-management/components/plugin-workspace.tsx'));
  const actual = files.flatMap(file => boundaries(file, readFileSync(file,'utf8'))).sort();
  // Remove corresponding lines when migrating. Do not auto-regenerate on failure.
  const approved = readFileSync('tests/plugin-boundary-baseline.txt','utf8').trimEnd().split('\n');
  assert.deepEqual(actual, approved);
});

test('static edge and routing regressions are detected, not comments or own modules', () => {
  const host = 'src/features/plugin-management/components/plugin-workspace.tsx';
  for (const code of [
    "import Private from '@/plugins/example/ui/private';",
    "export * from '../../../../plugins/example/src/inside';",
    "type Data = import('@lifeos/plugin-knowledge-reading/server').Data;",
    "require('../../../../plugins/example/private')",
    "import(\x60../../../../plugins/example/private\x60)",
    "if (id === 'knowledge.reading') return false;",
    "switch (id) {case 'knowledge-reading': break;}",
    "fetch(\x60/api/knowledge-reading/\x24{id}\x60)",
  ]) assert.equal(boundaries(host, code).length, 1, code);
  assert.deepEqual(boundaries(host, "// import '@/plugins/example/private';\nimport React from 'react';"), []);
  assert.deepEqual(boundaries('plugins/example/src/a.ts', "import '../lib'; import '@/packages/plugin-sdk';"), []);
  assert.equal(boundaries('plugins/example/src/a.ts', "import '../../other/private';").length, 1);
  assert.equal(boundaries('plugins/example/src/a.ts', "import '@/src/supervisor/filesystem';").length, 1);
});

test('business UI entry points stay public and independent of host internals', () => {
  const plugins = ['family-graph', 'ai-intelligence', 'webdeck', 'network-diagnostics'];
  const workspace = 'src/features/plugin-management/components/plugin-workspace.tsx';
  const edges = boundaries(workspace, readFileSync(workspace, 'utf8'));
  for (const name of plugins) {
    const ui = 'plugins/' + name + '/ui';
    assert.ok(edges.includes(workspace + ' load ' + ui), name);
    const files = execFileSync('git', ['ls-files','-z','--',ui], {encoding:'utf8'}).split('\0');
    assert.ok(files.includes(ui + '/index.ts'));
    for (const file of files.filter(p => /\.[cm]?[jt]sx?$/.test(p))) {
      assert.deepEqual(boundaries(file, readFileSync(file, 'utf8')), [], file);
    }
  }
});
