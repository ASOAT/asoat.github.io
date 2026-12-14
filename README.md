# ASOAT's Blog

[博客首页](https://asoat.github.io/) · [文章归档](https://asoat.github.io/archives/) · [RSS](https://asoat.github.io/rss.xml)

这个技术博客使用 Astro 生成静态页面，KaTeX 在构建时排版数学公式。写文章只需编辑 Markdown 文件。站点名称、署名和副标题在 [src/site.js](src/site.js)，关于页在 [src/about.md](src/about.md)。

## 本地写作

使用 Node.js 24，在项目根目录运行下列命令。第一次克隆项目或依赖变化时先执行 `npm ci`。Windows PowerShell 如果限制运行 npm 脚本，可以用 `npm.cmd`。

```sh
npm run new -- my-first-post "我的第一篇文章"
npm run dev
```

打开终端打印的本地地址，通常为 http://localhost:4321/ 。编辑 `src/posts/my-first-post.md`，保存后即可预览。文件名决定网址，建议用小写英文、数字和连字符。新建命令会保留已有的同名文件。

也可以直接在 `src/posts/` 下创建一个 UTF-8 编码的 `.md` 文件。下面是一篇可直接预览的短文。

```markdown
---
title: "我的第一篇文章"
date: 2026-12-14
category: 数学分析
tags: [级数, 笔记]
draft: true
---

行内公式 $e^{i\pi}+1=0$ 可以放在句子里。

<!--more-->

## 一个例子

$$
\sum_{n=1}^{\infty}\frac{1}{n^2}=\frac{\pi^2}{6}.
$$

[更多公式写法](https://katex.org/docs/supported.html)
```

首页按日期倒序展示最近五篇。每篇默认显示全文，添加 `<!--more-->` 可以控制首页的截断位置。文章的二级标题会生成目录。

**草稿只在开发预览中显示。公开仓库中的文件和历史提交任何人都可以查看。** 请勿把私密草稿推送到仓库。放在 `public/` 的素材都会随网站发布，包括没有被任何文章引用的文件。

## 公式、代码和媒体

- 在 Markdown 里用 `$...$` 写行内公式。独立公式的两个 `$$` 分别占一行。
- 复用公式时，在 [src/formulas/](src/formulas/) 里保存一段 TeX 数学表达式，文件内省略美元符号。在独立公式中写 `\input{fourier.tex}` 即可引用。支持 [KaTeX 语法](https://katex.org/docs/supported.html)，不编译包含导言区、宏包和正文的整份 LaTeX 文档。
- 用三个反引号围出代码块，在开头指定语言，如 `python`。可参考[二分查找](src/posts/lower-bound.md)中的代码和表格。
- 将图片、视频或 PDF 放在 [public/media/](public/media/)，在文章中使用以 `/media/` 开头的路径。外部链接可直接使用完整网址。请注意文件名的大小写。

```markdown
![方波与傅里叶部分和](/media/fourier.png)

<video controls playsinline preload="metadata" src="/media/fourier.mp4"></video>

[傅里叶级数示例](/posts/fourier-series/)
```

[傅里叶示例的 Markdown 源码](src/posts/fourier-series.md)与[对应的公式](src/formulas/fourier.tex)演示了这些写法。三篇示例均有 `sample: true` 标记。删除不需要的示例文章后，首页、搜索、分类、归档与 RSS 会在构建时更新。

## 发布

1. 将准备发布的文章的 `draft` 改为 `false`，检查日期、分类和链接。
2. 运行 `npm test`，构建并检查页面、站内资源、锚点、RSS 和搜索索引。
3. 只提交准备公开的文章和所引用的素材。下面的命令以一篇纯文字文章为例。

```sh
git add src/posts/my-first-post.md
git diff --cached --stat
git commit -m "发布第一篇文章"
git push origin main
```

每次推送到 `main` 都会触发[自动发布](.github/workflows/pages.yml)。可以在 [GitHub Actions](https://github.com/ASOAT/asoat.github.io/actions) 查看构建和部署状态。

## 迁移到自己的服务器

将环境变量 `SITE_URL` 设为实际公网网址，含协议和可能的子目录。运行 `npm test` 后，把 `dist/` 的内容放到对应的静态网站目录，启用目录首页 `index.html`。保留本仓库用于写作和构建。

例如在 PowerShell 中执行以下命令即可为新域名构建。

```powershell
$env:SITE_URL = "https://blog.example.com/"
npm.cmd test
```
