import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, realpathSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { createEditor } from './server.mjs';

test('local drafts and isolated publication to a disposable Git repository', async t => {
  const tmp = realpathSync(tmpdir());
  const root = mkdtempSync(join(tmp, 'asoat-editor-test-'));
  const remote = join(root, 'remote.git').replaceAll('\\', '/');
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8',
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  t.after(() => {
    if (dirname(realpathSync(root)) === tmp) rmSync(root, { recursive: true, force: true });
  });
  git('init', '--bare', '-b', 'main', remote);
  git('init', '-b', 'main');
  git('-c','user.name=test','-c','user.email=test@example.org','commit','--allow-empty','-m','Initial');
  git('remote', 'add', 'origin', remote);
  git('push', '-u', 'origin', 'main');

  const server = createEditor(root, remote);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  async function post(route, value = {}, status = 200, from = origin) {
    const response = await fetch(origin + '/api/' + route, {
      method: 'POST', headers: { origin: from, 'X-Blog-Editor': '1' },
      body: Buffer.isBuffer(value) ? value : JSON.stringify(value),
    });
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result;
  }
  assert.match(await (await fetch(origin)).text(), /id="publish"/);
  for (const name of ['editor.js','editor.css','katex.css','blog.css','helmet.svg','fonts/KaTeX_Main-Regular.woff2']) {
    assert.equal((await fetch(origin + '/' + name)).status, 200);
  }
  await post('list', {}, 403, 'https://example.org');
  await post('open', { slug: '../outside' }, 400);
  await post('upload?ext=.html', Buffer.from('unsupported'), 400);
  assert.equal((await fetch(origin + '/media/bad%2Fname.png')).status, 400);
  assert.deepEqual(await post('list'), []);
  const { name: image } = await post('upload?ext=.png', Buffer.from('sample bytes'));
  const { name: tex } = await post('upload?ext=.tex', Buffer.from('\\frac{1}{2}'));
  const { name: video } = await post('upload?ext=.mp4', Buffer.from('video bytes'));
  await post('upload?ext=.pdf', Buffer.from('not referenced'));
  assert.equal(await (await fetch(origin + '/media/' + image)).text(), 'sample bytes');
  const content = ['## 标题', '$a^2$','$$\n\\input{' + tex + '}\n$$', '![图](/media/' + image + ')',
    '<video controls src="/media/' + video + '"></video>', '\x60\x60\x60js\nconst x = 42;\n\x60\x60\x60'].join('\n\n');
  const preview = await post('preview', { content });
  assert.ok(!preview.invalid && preview.code.includes('katex-display') && preview.code.includes('astro-code'));
  assert.ok((await post('preview', { content: '$\\unknowncommand$' })).invalid);
  const data = { title: '标题: "测试"', category: '数学', tags: ['笔记'], date: '2026-12-14', slug: 'my-post', content, version: null };
  const draft = await post('save', data);
  assert.equal(draft.content, content);
  assert.ok(draft.draft);
  await post('save', data, 400);
  await post('save', { ...data, slug: 'private' });
  assert.equal((await post('list')).length, 2);
  assert.ok(!existsSync(join(root, 'src/posts/my-post.md')));
  writeFileSync(join(root, 'other.txt'), 'unrelated work');
  git('add', 'other.txt');
  const { article } = await post('publish', draft);
  assert.equal(article.draft, false);
  assert.equal(article.content, content);
  assert.equal(git('diff', '--cached', '--name-only'), 'other.txt');
  const tracked = () => git('--git-dir',remote,'ls-tree','-r','--name-only','main').split('\n');
  assert.deepEqual(tracked(), ['src/posts/my-post.md','public/media/' + image,'public/media/' + video,'src/formulas/' + tex].sort());
  assert.doesNotMatch(readFileSync(join(root, 'src/posts/my-post.md'), 'utf8'), /_base/);
  const edited = await post('save', { ...article, content: 'Revised.' });
  assert.deepEqual(await post('open', { slug: article.slug }), edited);
  await post('save', article, 400);
  assert.equal((await post('publish', edited)).article.content, 'Revised.');
  const invalid = await post('save', { ...data, slug: 'missing', content: '![图](/media/missing.png)' });
  await post('publish', invalid, 400);
  assert.ok(!tracked().includes('src/posts/missing.md'));
  const offline = await post('save', { ...data, slug: 'retry' });
  assert.equal(dirname(realpathSync(remote)), root);
  const backup = join(root, 'offline.git');
  renameSync(remote, backup);
  await post('publish', offline, 400);
  renameSync(backup, remote);
  const retry = await post('save', await post('open', { slug: 'retry' }));
  assert.equal((await post('publish', retry)).article.draft, false);
  assert.ok(tracked().includes('src/posts/retry.md'));
});
