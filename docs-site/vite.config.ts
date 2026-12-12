import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import press from 'fumapress/vite';
import { fumadocsMdx } from 'fumadocs-mdx/vite';
export default defineConfig({css:{postcss:{plugins:[]}},plugins:[press(),fumadocsMdx(),tailwindcss()]});
