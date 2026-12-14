import { defineConfig } from 'fumapress';
import { createNotebookLayoutPage } from 'fumapress/layouts/notebook';
import { fumadocsMdx } from 'fumapress/adapters/mdx';
import defaultMdxComponents, { createRelativeLink } from 'fumadocs-ui/mdx';
import { docs } from './.source/server';
export default defineConfig({
  content: docs.toFumadocsSource(),
  site: { name: 'LifeOS 文档', baseUrl: 'http://localhost:3101' },
  defaultLayoutProps: { githubUrl: 'https://github.com/itangqiao/LifeOS' },
  mode: 'static',
}).layouts({
  page: createNotebookLayoutPage(),
}).adapters(fumadocsMdx({
  async getMdxComponents(page) {
    const RelativeLink = createRelativeLink(await this.getLoader(), page);
    return { ...defaultMdxComponents, a: RelativeLink };
  },
}));
