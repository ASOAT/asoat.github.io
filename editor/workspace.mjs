import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, readdirSync, mkdirSync, writeFileSync, renameSync, unlinkSync,
  existsSync, lstatSync, copyFileSync, constants } from 'node:fs';
import { extname, join } from 'node:path';
import { stringify } from 'yaml';
import { parseFrontmatter } from '@astrojs/markdown-remark';
import { createRenderer } from '../src/lib/renderer.js';

export const fileTypes = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
  '.gif': 'image/gif', '.avif': 'image/avif', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.pdf': 'application/pdf', '.tex': 'text/plain',
};
const hash = data => createHash('sha256').update(data).digest('hex');
const validSlug = /^[a-z0-9][a-z0-9_-]{0,99}$/;
const reserved = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
const validFile = name => /^[\p{L}\p{N}_-][\p{L}\p{N}._ -]{0,180}$/u.test(name) && !reserved.test(name);
const read = path => existsSync(path) ? readFileSync(path, 'utf8') : '';
const run = promisify(execFile);

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function writeAtomic(path, data) {
  const temp = path + '.' + randomUUID() + '.tmp';
  writeFileSync(temp, data, { flag: 'wx' });
  renameSync(temp, path);
}

export function workspace(root, remote = 'https://github.com/ASOAT/asoat.github.io.git') {
  const drafts = '.editor/drafts';
  const uploads = '.editor/uploads';
  const posts = 'src/posts';
  for (const dir of [drafts, uploads, posts, 'public/media', 'src/formulas']) {
    mkdirSync(join(root, dir), { recursive: true });
    check(!lstatSync(join(root, dir)).isSymbolicLink(), '编辑目录不能是符号链接');
  }

  function file(dir, name) {
    check(typeof name === 'string' && validFile(name), '文件名不合法');
    const path = join(root, dir, name);
    if (existsSync(path)) check(lstatSync(path).isFile(), '只能访问普通文件');
    return path;
  }

  function asset(name, tex = false) {
    check(validFile(name) && (tex ? name.endsWith('.tex') : extname(name) in fileTypes && !name.endsWith('.tex')), '素材名或格式不支持：' + name);
    const path = file(tex ? 'src/formulas' : 'public/media', name);
    return existsSync(path) ? path : file(uploads, name);
  }

  const render = createRenderer({
    url: value => value,
    formula: name => read(asset(name, true)) || undefined,
  });

  function upload(extension, bytes) {
    check(Object.hasOwn(fileTypes, extension) && bytes.length, '素材格式不支持或文件为空');
    const name = hash(bytes).slice(0, 24) + extension;
    const path = file(uploads, name);
    if (!existsSync(path)) writeFileSync(path, bytes, { flag: 'wx' });
    return { name, type: fileTypes[extension] };
  }

  function paths(slug) {
    check(typeof slug === 'string' && validSlug.test(slug) && !reserved.test(slug), '网址名请用小写字母、数字、短横线或下划线，开头用字母或数字');
    const name = slug + '.md';
    return { draft: file(drafts, name), post: file(posts, name) };
  }

  function open(slug) {
    const { draft, post } = paths(slug);
    const local = read(draft);
    const original = read(post);
    if (!local && !original) return null;
    const { frontmatter: meta, content } = parseFrontmatter(local || original);
    return {
      slug, title: meta.title, category: meta.category || '未分类', tags: meta.tags || [],
      date: new Date(meta.date).toISOString().slice(0, 10),
      draft: !!local || !!meta.draft, content: content.replace(/^\r?\n\r?\n?/, ''),
      version: hash(JSON.stringify([original, local])),
    };
  }

  function list() {
    const slugs = new Set([drafts, posts].flatMap(dir => readdirSync(join(root, dir)))
      .filter(name => name.endsWith('.md')).map(name => name.slice(0, -3))
      .filter(slug => validSlug.test(slug) && !reserved.test(slug)));
    return [...slugs].map(slug => {
      const { title, date, draft, category } = open(slug);
      return { title, date, draft, slug, category };
    }).sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  }

  function save(data) {
    const { slug, date, content, title, category, tags } = data;
    const current = open(slug);
    check((current?.version ?? null) === data.version, current && !data.version ?
      '网址已被使用，请换一个网址名。' : '文件已变化。请先复制修改内容，再重新打开文章。');
    check(typeof title === 'string' && title.trim(), '请填写标题');
    check(/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) &&
      new Date(date).toISOString().startsWith(date), '请填写有效日期');
    check(typeof content === 'string' && typeof category === 'string' && Array.isArray(tags) &&
      tags.every(tag => typeof tag === 'string'), '文章格式错误');
    const { draft, post } = paths(slug);
    const meta = parseFrontmatter(read(draft) || read(post)).frontmatter;
    if (meta._base && meta._base !== hash(read(post))) throw new Error('原文已在编辑器外发生变化，请先核对本地草稿。');
    Object.assign(meta, { title: title.trim(), date, category: category.trim() || '未分类',
      tags, draft: true, _base: hash(read(post)) });
    writeAtomic(draft, '---\n' + stringify(meta) + '---\n\n' + content);
    return open(slug);
  }

  async function git(...args) {
    const { stdout } = await run('git', ['-c', 'credential.interactive=never', ...args], {
      cwd: root, windowsHide: true, timeout: 90000, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    });
    return stdout.trim();
  }

  async function publish({ slug, version }) {
    const article = open(slug);
    check(article && article.version === version, '请先重新打开并保存文章');
    check(article.content.trim(), '正文为空，无法发布');
    const { draft, post } = paths(slug);
    const { frontmatter: meta } = parseFrontmatter(read(draft));
    check(meta._base === hash(read(post)), '原文已改变，请核对本地草稿');
    const { references } = await render(article.content);
    check(!references.invalid, '公式有误，请检查预览中标红的部分');
    const files = [posts + '/' + slug + '.md'];
    const copies = [];
    for (const [set, dir] of [[references.media, 'public/media'], [references.tex, 'src/formulas']]) {
      for (const name of set) {
        const source = asset(name, dir === 'src/formulas');
        check(existsSync(source), '缺少文件：' + name);
        const dest = file(dir, name);
        if (source !== dest) copies.push([source, dest]);
        files.push(dir + '/' + name);
      }
    }

    check(await git('branch', '--show-current') === 'main' &&
      await git('remote', 'get-url', '--push', 'origin') === remote, '请检查当前分支和仓库 origin');
    const head = await git('rev-parse', 'HEAD');
    const upstream = await git('rev-parse', 'origin/main');
    const pending = file('.editor', 'pending.json');
    const retry = read(pending);
    if (head !== upstream) {
      // Only retry a previous push of this exact article. Never include other local commits.
      check(retry === JSON.stringify({ slug, head, version }), '本地有尚未推送的提交，请先核对并同步 main');
    } else {
      check(open(slug)?.version === version, '文件已变化，请重新打开文章');
      check(!await git('diff', '--cached', '--name-only', '--', ...files), '文章或素材已被单独暂存，请先处理这些更改');
      for (const [source, dest] of copies) copyFileSync(source, dest, constants.COPYFILE_EXCL);
      // The YAML parser may promote a date to a Date object. Keep the draft stable on retries.
      meta.date = article.date;
      const published = { ...meta, draft: false };
      delete published._base;
      writeAtomic(post, '---\n' + stringify(published) + '---\n\n' + article.content);
      try {
        await git('add', '--', ...files);
        if (await git('diff', '--cached', '--name-only', '--', ...files)) {
          await git('-c', 'user.name=ASOAT', '-c', 'user.email=80151876+ASOAT@users.noreply.github.com',
            'commit', '--only', '-m', 'Publish ' + slug, '--', ...files);
        }
      } finally {
        // Keep the draft editable and retryable if the network is unavailable.
        meta._base = hash(read(post));
        writeAtomic(draft, '---\n' + stringify(meta) + '---\n\n' + article.content);
      }
      const commit = await git('rev-parse', 'HEAD');
      writeAtomic(pending, JSON.stringify({ slug, head: commit, version: open(slug).version }));
    }
    const saved = JSON.parse(read(pending));
    await git('push', 'origin', saved.head + ':refs/heads/main');
    if (open(slug).version === saved.version) unlinkSync(draft);
    unlinkSync(pending);
    return { article: open(slug), commit: saved.head };
  }

  return { list, open, save, render, asset, upload, publish };
}
