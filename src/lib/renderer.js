import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import { visit } from 'unist-util-visit';

// The editor and the production build use the same math and code rendering pipeline.
export function createRenderer({ url, formula }) {
  function prepareArticle() {
    return (tree, file) => {
      const references = file.data.astro.frontmatter.references;
      visit(tree, 'element', ({ tagName, properties, children }) => {
        for (const key of ['href', 'src', 'poster']) {
          const value = properties[key];
          if (typeof value !== 'string' || !/^\/(?!\/)/.test(value)) continue;
          if (value.startsWith('/media/')) references.media.add(decodeURIComponent(value.split(/[?#]/)[0].slice(7)));
          properties[key] = url(value);
        }
        if (tagName !== 'code' || !properties.className?.includes('language-math')) return;
        const text = children[0];
        if (text?.type !== 'text') return;
        text.value = text.value.replace(/\\input\{([^}]+)\}/g, (_, name) => {
          const source = formula(name);
          if (source == null) throw new Error('找不到公式文件 src/formulas/' + name);
          references.tex.add(name);
          return source.trim();
        });
      });
    };
  }

  function collectErrors() {
    return (_, file) => {
      file.data.astro.frontmatter.references.invalid = file.messages.some(m => m.source === 'rehype-katex');
    };
  }

  const processor = createMarkdownProcessor({
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeRaw, prepareArticle, rehypeKatex, collectErrors],
    syntaxHighlight: { type: 'shiki', excludeLangs: ['math'] },
    shikiConfig: { theme: 'github-light' },
  });

  return async source => {
    const references = { media: new Set(), tex: new Set() };
    const result = await (await processor).render(source, { frontmatter: { references } });
    return { ...result, references };
  };
}
