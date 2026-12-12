<div align="center">

# GradSim · 研究生 / 打工人求生模拟器

**审稿人一号让我删掉第三节。二号让我把第三节写长一倍。**

[**开始模拟**](https://wu-make.github.io/GradSim/)　·　[跟室友玩同一局](https://wu-make.github.io/GradSim/?seed=GRAD)　·　[下载离线版](https://github.com/wu-make/GradSim/releases/latest/download/GradSim.html)　·　[我遇到过更离谱的](https://github.com/wu-make/GradSim/issues/new?template=story.yml)

[![开局天赋三选一，点击进入游戏](docs/start.png)](https://wu-make.github.io/GradSim/)

</div>

你把第三节塞进了附录。

几个月后，后台多了七条下载记录。七个人都只下了附录。

现在离交稿还剩一晚。你会把它整理成独立教程，还是压成两页，赶上末班车？

[接着玩这一局 →](https://wu-make.github.io/GradSim/?seed=GRAD)

## 从研一到工位

开局挑一个天赋。研一遇到两件事，毕业前决定留点什么。入职以后，那些塞在抽屉里的东西偶尔用得上。比如，带着师兄留下的手册去交接一个跑了五年的系统。

六次选择之后，你有一个空闲的周末。回谁的消息，或者干脆谁也不回，都算一个结局。

- **25 个结局**。16 封旧物来信，5 种日常生活，另有 4 封信得把两件东西放在一起才看得见。
- **可以反悔**。点结局页的「改写」回到当时。图鉴里已收集的故事会留下。
- **可以对答案**。点页脚的「邀请同玩」发出同题链接，不会剧透。每日一局按北京时间零点换题。

<p align="center">
  <img src="docs/mid.png" width="32%" alt="研二，附录比论文还长">
  <img src="docs/letters.png" width="32%" alt="毕业一年后，旧群又亮了">
</p>

<details>
<summary>给一直没遇到隐藏结局的人一条提示</summary>

试试[局号 LAB](https://wu-make.github.io/GradSim/?seed=LAB)。多观察几天工位上的猫，再想想，显存不够时缩小的模型还能拿来干什么？

</details>

手机和电脑都能玩。键盘按 A–D 或 1–4 选项。设置里有夜间模式、音效和动效开关。图鉴和最近一局存在当前浏览器，清除网站数据会一起清空。离线版和网页版各存各的。

## 你那儿也这样吗？

[写个故事](https://github.com/wu-make/GradSim/issues/new?template=story.yml)就行，想不到结局也行。记得去掉真实姓名、学校和公司。比如：

> 我的椅子被借去开会了。会议主题是提升员工幸福感。

愿意动手的话，翻翻 [events.json](events.json)。从一条职场小事开始，只改这一个文件就够了。[投稿示例与字段说明](CONTRIBUTING.md)

## 在本地跑

只想玩，下载 [GradSim.html](https://github.com/wu-make/GradSim/releases/latest/download/GradSim.html) 双击打开。改剧情时，在仓库目录启动静态服务：

```sh
python -m http.server 8080 --bind 127.0.0.1
```

打开 [localhost:8080](http://127.0.0.1:8080/)。游戏使用原生 JavaScript，运行时不需要装包。

```sh
node check.mjs             # 检查题库，跑 12,000 局
node check.mjs --examples  # 打印各结局的复现路线，有剧透
node build.mjs             # 打包单文件 GradSim.html
```

检查和打包使用 Node.js 22 或更高版本。可选的[浏览器测试](test/browser.cjs)需要 Playwright。

[MIT](LICENSE) · 喜欢这个小玩具，欢迎点颗 Star。
