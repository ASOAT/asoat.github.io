import rss from '@astrojs/rss';
import { site, url } from '../site';
import { posts } from '../lib/posts';

export function GET(context) {
  return rss({
    title: site.title,
    description: site.description,
    site: new URL(url(), context.site),
    customData: '<language>zh-CN</language>',
    items: posts.filter(p => !p.draft).map(post => ({
      title: post.title,
      pubDate: post.date,
      link: new URL(post.href, context.site).href,
      categories: [post.category],
    })),
  });
}
