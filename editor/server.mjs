import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileTypes, workspace } from './workspace.mjs';

const project = fileURLToPath(new URL('../', import.meta.url));
const staticFiles = {
  '/': ['editor/index.html', 'text/html'],
  '/editor.css': ['editor/editor.css', 'text/css'],
  '/editor.js': ['editor/editor.js', 'text/javascript'],
  '/blog.css': ['src/styles/blog.css', 'text/css'],
  '/helmet.svg': ['public/helmet.svg', 'image/svg+xml'],
  '/katex.css': ['node_modules/katex/dist/katex.min.css', 'text/css'],
};

async function body(req, max) {
  const buffers = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new Error('文件太大，请使用外部链接');
    buffers.push(chunk);
  }
  return Buffer.concat(buffers);
}

export function createEditor(root = project, remote) {
  const store = workspace(root, remote);
  let publishing = false;
  const server = createServer(async (req, res) => {
    const host = '127.0.0.1:' + server.address().port;
    const origin = 'http://' + host;
    const json = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; media-src 'self' https:");
    if (req.headers.host !== host) return json({ error: '请使用启动时显示的本机地址' }, 403);
    try {
      const { pathname, searchParams } = new URL(req.url, origin);
      if (req.method === 'GET') {
        let [file, type] = Object.hasOwn(staticFiles, pathname) ? staticFiles[pathname] : [];
        if (/^\/fonts\/KaTeX_[\w-]+\.(woff2?|ttf)$/.test(pathname)) {
          file = 'node_modules/katex/dist' + pathname;
          type = 'font/' + extname(file).slice(1);
        }
        if (file) file = join(project, file);
        if (pathname.startsWith('/media/')) {
          file = store.asset(decodeURIComponent(pathname.slice(7)));
          type = fileTypes[extname(file)];
        }
        if (!file || !type) return json({ error: '文件不存在' }, 404);
        const stat = statSync(file);
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': stat.size });
        createReadStream(file).on('error', () => res.destroy()).pipe(res);
        return;
      }

      // No cross-origin callers, form posts, or operations initiated from other hosts.
      if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-blog-editor'] !== '1') {
        return json({ error: '拒绝跨站请求' }, 403);
      }
      if (pathname === '/api/upload') {
        const ext = searchParams.get('ext');
        return json(store.upload(ext, await body(req, ext === '.tex' ? 256 * 1024 : 50 * 1024 * 1024)));
      }
      const data = JSON.parse((await body(req, 5 * 1024 * 1024)).toString());
      switch (pathname) {
        case '/api/list': return json(store.list());
        case '/api/open': return json(store.open(data.slug));
        case '/api/preview': {
          const { code, references } = await store.render(data.content);
          return json({ code, invalid: references.invalid });
        }
        case '/api/save':
          if (publishing) return json({ error: '正在发布，请稍后保存' }, 409);
          return json(store.save(data));
        case '/api/publish':
          if (publishing) return json({ error: '已有文章正在发布' }, 409);
          publishing = true;
          try {
            return json(await store.publish(data));
          } finally {
            publishing = false;
          }
        default: return json({ error: '未知操作' }, 404);
      }
    } catch (error) {
      const message = error.code === 'ENOENT' ? '找不到文件' :
        error.cmd ? 'Git 操作失败，草稿已保留。请检查登录、网络和分支同步状态。' : error.message;
      if (error.cmd && !remote) console.error(error.message);
      json({ error: message }, error.code === 'ENOENT' ? 404 : 400);
    }
  });
  return server;
}

if (resolve(process.argv[1] || '') === fileURLToPath(import.meta.url)) {
  const port = 4323;
  const server = createEditor();
  server.on('error', err => {
    console.error(err.code === 'EADDRINUSE' ? '端口已被占用，请检查 http://127.0.0.1:4323/ 是否已运行编辑器。' : err.message);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => console.log('ASOAT 写作台  http://127.0.0.1:4323/   按 Ctrl+C 停止'));
}
