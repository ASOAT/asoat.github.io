---
title: 用傅里叶级数逼近方波
date: 2026-12-14
category: 数学分析
tags: [傅里叶级数, 吉布斯现象]
sample: true
---

把几条光滑的正弦曲线叠加起来，能画出一个直角吗？考虑周期为 $2\pi$ 的方波 $f(x)=\operatorname{sgn}(\sin x)$，取它的傅里叶级数中前 $N$ 个非零项，得到

$$
\input{fourier.tex}
$$

![橙色虚线为方波，蓝色实线为前五个非零项的和，在每个跳跃点附近都能看到过冲。](/media/fourier.png)

图中取 $N=5$。蓝线在平坦的地方已经贴近方波，却在跳跃点附近冲过了虚线。继续增加项数，这些尖峰会消失吗？

<!--more-->

## 为什么只有奇数次谐波

方波是奇函数，所以常数项和余弦项都为零。在 $(0,\pi)$ 上，方波恒等于 $1$。于是第 $n$ 个正弦系数为

$$
b_n=\frac{2}{\pi}\int_0^\pi \sin(nx)\,dx
=\frac{2}{n\pi}\big(1-(-1)^n\big).
$$

偶数次的系数为零，奇数次的系数为 $4/(n\pi)$。这就给出了开头的部分和。

## 第一个峰在哪里

对有限和逐项求导。利用 $2\sin x\cos((2k+1)x)=\sin((2k+2)x)-\sin(2kx)$，相邻项相消，在 $0<x<\pi$ 上有

$$
S_N'(x)=\frac{2}{\pi}\frac{\sin(2Nx)}{\sin x}.
$$

从原点向右走，导数第一次由正变负的位置是 $x_N=\pi/(2N)$。项数翻倍，峰到原点的距离恰好减半。

## 峰值的极限

令 $t_k=(k+1/2)/N$，把 $x_N$ 代回部分和，就得到了一个中点黎曼和。

$$
\begin{aligned}
S_N(x_N)&=\frac{2}{\pi N}\sum_{k=0}^{N-1}\frac{\sin(\pi t_k)}{t_k}\\
&\longrightarrow \frac{2}{\pi}\int_0^\pi \frac{\sin u}{u}\,du
\approx 1.179.
\end{aligned}
$$

方波从 $-1$ 跳到 $1$，跳跃幅度为 $2$。极限峰值超过 $1$ 的部分约占跳跃幅度的 $8.95\%$。这就是[吉布斯现象](https://mathworld.wolfram.com/GibbsPhenomenon.html)。

下面的短片把 $N$ 从 $1$ 增加到 $32$。盯住原点右侧的第一个峰，可以看见峰的位置逐渐靠近原点，峰高却保留了下来。

<video controls playsinline preload="metadata" aria-label="傅里叶部分和随项数增加的变化" src="/media/fourier.mp4"></video>
