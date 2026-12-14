import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import { visit } from 'unist-util-visit';
import { url } from '../site';

const formulas = import.meta.glob('/src/formulas/*.tex', { eager: true, query: '?raw', import: 'default' });

function prepareArticle() {
  return tree => visit(tree, 'element', ({ tagName, properties, children }) => {
    // Apply the Pages subpath to local links and embedded media, leaving external URLs alone.
    for (const key of ['href', 'src', 'poster']) {
      const value = properties[key];
      if (typeof value === 'string' && /^\/(?!\/)/.test(value)) properties[key] = url(value);
    }
    if (tagName !== 'code' || !properties.className?.includes('language-math')) return;
    const text = children[0];
    if (text?.type !== 'text') return;
    // TeX fragments come only from the local glob, never arbitrary filesystem paths.
    text.value = text.value.replace(/\\input\{([^}]+)\}/g, (_, name) => {
      const source = formulas['/src/formulas/' + name];
      if (source == null) throw new Error('找不到公式文件 src/formulas/' + name);
      return source.trim();
    });
  });
}

const processor = createMarkdownProcessor({
  remarkPlugins: [remarkMath],
  rehypePlugins: [rehypeRaw, prepareArticle, rehypeKatex],
  syntaxHighlight: { type: 'shiki', excludeLangs: ['math'] },
  shikiConfig: { theme: 'github-light' },
});

export async function renderMarkdown(source) {
  return (await processor).render(source);
}
