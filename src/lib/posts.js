import { parseFrontmatter } from '@astrojs/markdown-remark';
import { z } from 'astro/zod';
import { url } from '../site';

const metadata = z.object({
  title: z.string().trim().min(1),
  date: z.coerce.date(),
  category: z.string().trim().min(1).default('未分类'),
  tags: z.array(z.string()).default([]),
  draft: z.boolean().default(false),
  sample: z.boolean().default(false),
});

const files = import.meta.glob('/src/posts/*.md', { eager: true, query: '?raw', import: 'default' });

export const posts = Object.entries(files).map(([filename, source]) => {
  const slug = filename.split('/').pop().slice(0, -3);
  const { frontmatter, content } = parseFrontmatter(source);
  const result = metadata.safeParse(frontmatter);
  if (!result.success) throw new Error(filename + ' 的文章信息有误：' + result.error.message);
  const data = result.data;
  const iso = data.date.toISOString().slice(0, 10);
  return {
    ...data, slug, content, iso, month: iso.slice(0, 7),
    href: url('posts/' + encodeURIComponent(slug) + '/'),
  };
}).filter(post => !post.draft || import.meta.env.DEV)
  .sort((a, b) => b.date - a.date || Number(a.sample) - Number(b.sample) || a.slug.localeCompare(b.slug));

export const months = Object.entries(Object.groupBy(posts, post => post.month));
export const categories = Object.entries(Object.groupBy(posts, post => post.category));
export const categoryUrl = name => url('categories/#' + encodeURIComponent(name));
export const monthLabel = key => key.replace(/^(\d+)-0?(\d+)$/, '$1 年 $2 月');
export const dateLabel = post => monthLabel(post.month) + ' ' + Number(post.iso.slice(-2)) + ' 日';
