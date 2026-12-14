import { mkdir, writeFile } from 'node:fs/promises';

const [, , slug, title] = process.argv;
if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug || '') || !title?.trim()) {
  console.error('用法：npm run new -- my-first-post "我的第一篇文章"');
  process.exit(1);
}
const date = new Intl.DateTimeFormat('sv-SE').format(new Date());
const file = 'src/posts/' + slug + '.md';
const template = [
  '---',
  'title: ' + JSON.stringify(title),
  'date: ' + date,
  'category: 未分类',
  'tags: []',
  'draft: true',
  '---',
  '',
  '在这里写开头。',
  '',
  '<!--more-->',
  '',
  '## 正文',
  '',
].join('\n');

await mkdir('src/posts', { recursive: true });
try {
  await writeFile(file, template, { flag: 'wx' });
  console.log('已创建 ' + file + '，本地预览可见。发布时把 draft 改成 false。');
} catch (err) {
  if (err.code !== 'EEXIST') throw err;
  console.error(file + ' 已存在，请换一个文件名。');
  process.exitCode = 1;
}
