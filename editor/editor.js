const $ = selector => document.querySelector(selector);
const form = $('#entry');
const fields = form.elements;
const source = $('#source');
const frame = $('#preview');
let current = null;
let posts = [];
let dirty = false;
let busy = false;
let timer;
let previewId = 0;

function report(message, error = false) {
  $('#status').textContent = message;
  $('#status').classList.toggle('error', error);
}

async function api(operation, data = {}) {
  const response = await fetch('/api/' + operation, {
    method: 'POST',
    headers: { 'X-Blog-Editor': '1', 'Content-Type': data instanceof File ? 'application/octet-stream' : 'application/json' },
    body: data instanceof File ? data : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

async function action(work) {
  if (busy) return;
  busy = true;
  const lock = [...document.querySelectorAll('button, #entry input, textarea')].filter(el => !el.disabled);
  lock.forEach(el => el.disabled = true);
  try { await work(); }
  catch (error) { report(error.message, true); }
  finally {
    lock.forEach(el => el.disabled = false);
    busy = false;
  }
}

function drawList() {
  const container = $('#articles');
  container.replaceChildren();
  $('#count').textContent = posts.length;
  const filter = $('#filter').value.trim().toLowerCase();
  for (const post of posts) {
    if (!(post.title + ' ' + post.slug).toLowerCase().includes(filter)) continue;
    const button = document.createElement('button');
    button.textContent = post.title;
    if (current?.slug === post.slug) button.setAttribute('aria-current', 'true');
    const detail = document.createElement('small');
    detail.textContent = (post.draft ? '草稿' : '正文') + '  ·  ' + post.date;
    button.append(detail);
    button.onclick = () => action(async () => {
      if (allowSwitch()) load(await api('open', { slug: post.slug }));
    });
    container.append(button);
  }
  if (!container.childElementCount) {
    const empty = document.createElement('p');
    empty.textContent = filter ? '没有匹配的文章。' : '保存第一篇草稿后，就能在这里继续编辑。';
    container.append(empty);
  }
}

async function refresh() {
  posts = await api('list');
  $('#categories').replaceChildren(...Array.from(new Set(posts.map(p => p.category).filter(Boolean)), name => new Option(name)));
  drawList();
}

function values() {
  return {
    version: current?.version ?? null,
    title: fields.title.value.trim(), slug: fields.slug.value.trim(), date: fields.date.value,
    category: fields.category.value.trim(),
    tags: fields.tags.value.split(/[,，]/).map(t => t.trim()).filter(Boolean),
    content: source.value,
  };
}

function load(post) {
  current = post;
  const today = new Intl.DateTimeFormat('sv-SE').format(new Date());
  fields.title.value = post?.title || '';
  fields.slug.value = post?.slug || today + '-' + crypto.randomUUID().slice(0, 6);
  fields.slug.readOnly = !!post;
  fields.date.value = post?.date || today;
  fields.category.value = post?.category || '';
  fields.tags.value = post?.tags.join('，') || '';
  source.value = post?.content || '';
  source.scrollTop = 0;
  frame.contentWindow?.scrollTo(0, 0);
  dirty = false;
  report(!post ? '新文章 · 首次保存前可以修改网址名' :
    post.draft ? '本地草稿 · .editor/drafts/' + post.slug + '.md' : '文章 · src/posts/' + post.slug + '.md');
  drawList();
  schedule();
}

function allowSwitch() {
  return !dirty || confirm('还有未保存的修改。放弃这些修改并切换文章？');
}

frame.srcdoc = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="script-src 'none'; frame-src 'none'; object-src 'none'; form-action 'none'">
  <link rel="stylesheet" href="/katex.css"><link rel="stylesheet" href="/blog.css">
  <style>body{width:auto;margin:0 auto;padding:10px 22px 30px;max-width:770px;font-size:16px}
  .post-title{font-size:25px}.meta{margin:8px 0 18px}.hint{font-size:15px;color:#8592a0}</style>
  </head><body><h1 class="post-title"></h1><div class="meta"></div>
  <div class="prose"></div></body></html>`;
frame.onload = () => {
  frame.contentDocument.addEventListener('click', e => {
    if (e.target.closest('a')) e.preventDefault();
  });
  schedule();
};

function schedule() {
  clearTimeout(timer);
  const id = ++previewId;
  $('#words').textContent = source.value.replace(/\s/g, '').length + ' 字';
  timer = setTimeout(async () => {
    const doc = frame.contentDocument;
    if (!doc?.querySelector('.prose')) return;
    const { title, category, date, content } = values();
    doc.querySelector('h1').textContent = title;
    doc.querySelector('.meta').textContent = title ? date + '　·　' + (category || '未分类') + '　·　ASOAT' : '';
    try {
      const result = await api('preview', { content });
      if (id !== previewId) return;
      doc.querySelector('.prose').innerHTML = result.code || '<p class="hint">正文预览会显示在这里。</p>';
      $('#validation').textContent = result.invalid ? '请检查标红的公式' : '';
    } catch (error) {
      if (id === previewId) $('#validation').textContent = error.message;
    }
  }, 220);
}

function changed() {
  dirty = true;
  report('尚未保存 · Ctrl + S 保存到本机');
  schedule();
}
form.addEventListener('input', changed);
form.onsubmit = e => e.preventDefault();
$('#filter').oninput = drawList;
$('#new').onclick = () => {
  if (allowSwitch()) { load(null); fields.title.focus(); }
};
window.addEventListener('beforeunload', e => {
  if (dirty || busy) { e.preventDefault(); e.returnValue = true; }
});
async function save(publish) {
  if (busy || !form.reportValidity()) return;
  const data = values();
  if (publish && !confirm('将《' + data.title + '》及引用的素材推送到公开仓库 ASOAT/asoat.github.io，继续发布？')) return;
  await action(async () => {
    current = await api('save', data);
    dirty = false;
    fields.slug.readOnly = true;
    report('草稿已保存到本机 · .editor/drafts/' + current.slug + '.md');
    await refresh();
    if (!publish) return;
    report('正在提交并推送当前文章…');
    try {
      const result = await api('publish', { slug: current.slug, version: current.version });
      current = result.article;
      report('已推送 ' + result.commit.slice(0, 7) + ' · GitHub Pages 正在部署');
      await refresh();
    } catch (error) {
      const latest = await api('open', { slug: current.slug });
      if (latest?.content === data.content && latest.title === data.title) current = latest;
      throw error;
    }
  });
}
$('#save').onclick = () => save(false);
$('#publish').onclick = () => save(true);
window.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); save(false); }
});

function mode(name) {
  $('.panes').dataset.mode = name;
  for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === name));
}
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => mode(b.dataset.view);

function insert(before, fallback = '', after = '', block = false) {
  if ($('.panes').dataset.mode === 'read') mode('split');
  const start = source.selectionStart;
  const end = source.selectionEnd;
  const content = fallback ? source.value.slice(start, end) || fallback : '';
  const prefix = (block && start ? '\n\n' : '') + before;
  const value = prefix + content + after + (block ? '\n\n' : '');
  source.setRangeText(value, start, end, 'end');
  if (fallback && !busy) source.setSelectionRange(start + prefix.length, start + prefix.length + content.length);
  source.focus();
  changed();
}
const tools = {
  heading: ['## ', '小标题', '', true], quote: ['> ', '引用内容', '', true],
  bold: ['**', '加粗文字', '**'], italic: ['*', '斜体文字', '*'],
  code: ['```python\n', '代码', '\n```', true], math: ['$', 'x^2', '$'],
  display: ['$$\n', '\\frac{a}{b}', '\n$$', true], more: ['<!--more-->', '', '', true],
};
for (const b of document.querySelectorAll('[data-tool]')) b.onclick = () => {
  if (b.dataset.tool !== 'link') return insert(...tools[b.dataset.tool]);
  const link = prompt('输入链接地址', 'https://')?.trim();
  if (link && /^(https?:\/\/|mailto:|\/|#)/i.test(link)) insert('[', '链接文字', '](<' + link.replaceAll('>', '%3E') + '>)');
};

async function attach(files) {
  if (!files.length) return;
  await action(async () => {
    for (const file of files) {
      if (file.size > 50 * 1024 * 1024) throw new Error('单个素材最多 50 MB，大文件请插入外部链接。');
      report('正在保存 ' + file.name + '…');
      const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
      const { name, type } = await api('upload?ext=' + encodeURIComponent(ext), file);
      if (type.startsWith('image/')) insert('![', '图片说明', '](/media/' + name + ')', true);
      else if (type.startsWith('video/')) insert('<video controls playsinline preload="metadata" src="/media/' + name + '"></video>', '', '', true);
      else if (ext === '.tex') insert('$$\n\\input{' + name + '}\n$$', '', '', true);
      else insert('[', '下载 PDF', '](/media/' + name + ')', true);
    }
  });
  source.focus();
}
$('#upload').onclick = () => $('#attachment').click();
$('#attachment').onchange = e => { attach(Array.from(e.target.files)); e.target.value = ''; };
source.ondragover = e => e.preventDefault();
source.ondrop = e => { if (e.dataTransfer.files.length) { e.preventDefault(); attach(Array.from(e.dataTransfer.files)); } };
source.onpaste = e => { if (e.clipboardData.files.length) { e.preventDefault(); attach(Array.from(e.clipboardData.files)); } };

mode(matchMedia('(max-width: 720px)').matches ? 'write' : 'split');
load(null);
refresh().catch(error => report(error.message, true));
