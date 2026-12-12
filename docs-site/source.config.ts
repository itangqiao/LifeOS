import { defineConfig, defineDocs } from 'fumadocs-mdx/config';
import { metaSchema, pageSchema } from 'fumapress/adapters/mdx/schema';
import { existsSync } from 'node:fs';
import { resolve, relative, sep, posix } from 'node:path';

export const docs = defineDocs({
  dir: 'content',
  docs: { async: true, schema: pageSchema, postprocess: { includeProcessedMarkdown: true } },
  meta: { schema: metaSchema },
});

type MarkdownNode = { type: string; url?: string; children?: MarkdownNode[] };

// Resolve links against the original repository-relative Markdown location.
// Only generated allowlisted pages get local routes; other file links point
// to the original public repository instead of a nonexistent docs route.
function remarkRepositoryLinks() {
  return (tree: MarkdownNode, file: { path?: string }) => {
    if (!file.path) return;
    const contentRoot = resolve('content');
    const source = relative(contentRoot, resolve(file.path)).split(sep).join('/');
    if (source === '..' || source.startsWith('../') || !source.endsWith('.md')) return;
    const visit = (node: MarkdownNode) => {
      if ((node.type === 'link' || node.type === 'definition') && node.url) {
        const href = node.url;
        if (!/^(?:[a-z][a-z0-9+.-]*:|\/|#|\?)/i.test(href)) {
          const match = /^([^?#]+)(.*)$/.exec(href);
          if (match) {
            let pathname = match[1];
            try { pathname = decodeURI(pathname); } catch { return; }
            const target = posix.normalize(posix.join(posix.dirname(source), pathname));
            if (target !== '..' && !target.startsWith('../')) {
              const generated = target === 'README.md' ? 'index.md' : target;
              if (/\.md$/i.test(generated) && existsSync(resolve(contentRoot, generated))) {
                const slug = generated === 'index.md' ? '' : generated.slice(0, -3);
                node.url = '/' + slug.split('/').map(encodeURIComponent).join('/') + match[2];
              } else {
                node.url = 'https://github.com/itangqiao/LifeOS/blob/main/' +
                  target.split('/').map(encodeURIComponent).join('/') + match[2];
              }
            }
          }
        }
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}

export default defineConfig({
  mdxOptions: { remarkPlugins: (plugins) => [...plugins, remarkRepositoryLinks] },
});
