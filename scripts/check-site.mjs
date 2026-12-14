import assert from 'node:assert/strict';
import { preview } from 'astro';
import config from '../astro.config.mjs';

const server = await preview({ server: { host: '127.0.0.1', port: 4322 }, logLevel: 'error' });
const root = new URL(config.base.replace(/\/?$/, '/'), 'http://127.0.0.1:' + server.port);

async function request(url, method = 'GET') {
  const response = await fetch(url, { method, redirect: 'manual', signal: AbortSignal.timeout(10000) });
  assert.equal(response.status, 200, method + ' ' + url + ' returned ' + response.status);
  return response;
}

try {
  const posts = await (await request(new URL('search.json', root))).json();
  const rss = await (await request(new URL('rss.xml', root))).text();
  assert.equal((rss.match(/<item>/g) || []).length, posts.length, 'RSS 与搜索索引不一致');
  const pages = new Map();
  const links = new Set();
  for (const post of posts) {
    assert.ok(rss.includes(new URL(post.href, config.site).href), 'RSS 缺少 ' + post.href);
  }
  for (const path of ['', 'archives/', 'categories/', 'about/', ...posts.map(p => p.href)]) {
    const url = new URL(path, root);
    assert.equal(url.origin, root.origin);
    const html = await (await request(url)).text();
    assert.match(html, /<main\b/, '缺少正文 ' + url);
    assert.doesNotMatch(html, /class="katex-error"/, '公式错误 ' + url);
    pages.set(url.pathname, html);
    for (const [, value] of html.matchAll(/\s(?:href|src|poster|data-index)="([^"]+)"/g)) {
      const target = new URL(value, url);
      if (target.origin === root.origin) links.add(target.href);
    }
  }
  for (const link of links) {
    const { pathname, hash } = new URL(link);
    const html = pages.get(pathname);
    if (!html) await request(link, 'HEAD');
    else if (hash) assert.ok(html.includes('id="' + decodeURIComponent(hash.slice(1)) + '"'), '无效锚点 ' + link);
  }
  console.log('已检查 %d 个页面、%d 个站内链接和资源，以及 RSS 与搜索索引。', pages.size, links.size);
} finally {
  await server.stop();
}
