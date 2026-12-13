<div align="center">

# GradSim · 研究生 / 打工人求生模拟器

**审稿人一号让我删掉第三节。二号让我把第三节写长一倍。**

[**开始模拟**](https://wu-make.github.io/GradSim/)　·　[CS 经典局](https://wu-make.github.io/GradSim/?seed=GRAD)　·　[生化环材局](https://wu-make.github.io/GradSim/?seed=CELL)　·　[文科社科局](https://wu-make.github.io/GradSim/?seed=CITE)　·　[下载离线版](https://github.com/wu-make/GradSim/releases/latest/download/GradSim.html)

[![选择学科题库与开局天赋，点击进入游戏](docs/start.png)](https://wu-make.github.io/GradSim/)

</div>

你把第三节塞进了附录。

几个月后，后台多了七条下载记录。七个人都只下了附录。

现在离交稿还剩一晚。你会把它整理成独立教程，还是压成两页，赶上末班车？

[接着玩这一局 →](https://wu-make.github.io/GradSim/?seed=GRAD)

## 同一个导师，能带出两种人生吗？

跟室友一起开 [LAB](https://wu-make.github.io/GradSim/?seed=LAB&mode=full)。许老师刚刚入职，你是第一届学生。老师想知道，等你毕业后，手里的东西有没有人能接得住。

你可以自己把活干完，拿去答辩。也可以交给同门，换个人替你分担。只是到了新公司，试用期最忙的那天，对方可能会打来电话。

- **完整生涯有 15 步。** 六位导师各有一个约定。毕业答辩连问三轮，手上的旧物、同门的证词和导师的批注都能拿来作答。终面之后，还有三个职场难题和一次年终评级。
- **[速通只要 7 步](https://wu-make.github.io/GradSim/?seed=GRAD&mode=quick)。** 想看另一个结局，展开「回到某一步」直接改写。主线图鉴有 36 封旧物来信、9 个双线隐藏结局和 5 种日常生活。
- **玩完点「发给好友对答案」。** 好友打开链接，先独立玩一局，再看两个人从哪道题开始选得不同。遇到的题不一样，就只比共同题。想给别人看完整反转，保存一张人生鉴定书就好。
- **下一局可以带一段回忆。** 累计收录 3、6、10 个不同结局，会陆续抽到「咖啡续命」「仓鼠症」「学术裁缝」。攒到 15 个可以带两个天赋。猫也有五套装扮可换。

<p align="center">
  <img src="docs/mid.png" width="32%" alt="拿着附录 C 上答辩台">
  <img src="docs/letters.png" width="32%" alt="毕业三年后，旧群又亮了">
  <img src="docs/compare.png" width="32%" alt="和好友对照两份答卷">
</p>

## 番外剧场

每部四次选择、四种收尾。上一局带走的东西，会出现在另一张办公桌上。

| 剧本 | 第一幕 |
| --- | --- |
| [重生之我是导师](https://wu-make.github.io/GradSim/?play=tutor) | 新生递来的开题报告，连错别字都和你当年一样。他问，旧题好，还是新题好？ |
| [打工人的最后五天](https://wu-make.github.io/GradSim/?play=desk) | 离职倒计时五天，接手的人终于来了。他说，哥，我周五也走。 |

图鉴、草稿和进度保存在当前浏览器，离线版和网页版分开存。好友对照链接包含局号、模式、题库、天赋、回忆和选择记录，拿到链接的人可以复现这局。同一版本内使用，换版本后仍可按局号重玩。每天北京时间零点换一局。

从 v1.2 升级时，图鉴和装扮会保留。新版增加了答辩问答，已过答辩的未完长局会回到第一问，保留之前的校园选择。

## 学科题库

首页可以自由勾选方向，默认混搭全题库，也可以单玩本专业：

| 题库 | 对应文件 | 里面有什么 | 试玩局号 |
| --- | --- | --- | --- |
| 通用研途（基础） | [packs/core.json](packs/core.json) | 审稿分歧、褪色车票、导师回「好」、工位橘猫 | [GRAD](https://wu-make.github.io/GradSim/?seed=GRAD) |
| CS / AI 炼丹 | [packs/cs.json](packs/cs.json) | 差 2 MB 爆显存、祖传 `sleep(3)`、红烧肉标注集 | [LAB](https://wu-make.github.io/GradSim/?seed=LAB) |
| 生化环材搬砖 | [packs/biochem.json](packs/biochem.json) | 细胞污染、过硅胶柱到十一点、仰泳 07 号小鼠、-80℃ 冰箱 | [CELL](https://wu-make.github.io/GradSim/?seed=CELL) |
| 文科 / 社科田野 | [packs/humanities.json](packs/humanities.json) | 标题标红降重、访谈放鸽子、七秒问卷、1987 年旧书批注 | [CITE](https://wu-make.github.io/GradSim/?seed=CITE) |

> 医学规培、法学、经管、纯打工人等方向还在空着，欢迎在 Issue 或 PR 里认领新包。

<details>
<summary>给一直没撞见双线结局的人几条暗号</summary>

- **CS / AI**：试试 [局号 LAB](https://wu-make.github.io/GradSim/?seed=LAB)，多观察几天工位上的猫，再想想缩小的模型还能拿来干什么。
- **生化环材**：试试 [局号 CELL](https://wu-make.github.io/GradSim/?seed=CELL)，同时留住污染图谱和 07 号观察日记。
- **文科 / 社科**：试试 [局号 CITE](https://wu-make.github.io/GradSim/?seed=CITE)，把「少说废话指南」和测谎题库一起带进职场。

</details>

## 给室友出一道题

点页面右上角的 **「造梗工坊」**，不用碰代码就能写一条自己的离谱经历（30 秒单幕吐槽，或者带反转结局的完整主线）：

1. 写完点 **「立即试玩」**，直接在游戏里看效果。
2. 点 **「复制整活链接」**，生成的链接直接带着你的剧情（纯前端压缩在链接里，不走服务器），发进宿舍群或课题组群，朋友点开就能玩，还能点「改一改」接着魔改。
3. 觉得写得不错，点 **「去 GitHub 投稿」** 或 **「复制 JSON」** 提 PR，写上署名，收录后可以从「投稿纪念墙」直接找到自己的故事。

也可以直接在 [Issues](https://github.com/wu-make/GradSim/issues/new?template=story.yml) 扔个开头，想不到结局也行。记得去掉真实姓名、学校和公司。详细字段和提 PR 方式见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 在本地跑

只想玩，下载 [GradSim.html](https://github.com/wu-make/GradSim/releases/latest/download/GradSim.html) 双击打开。手机和电脑都能玩，键盘按 A–F 或 1–6 选项，设置里有夜间模式、音效和动效开关。

改题库或界面时，在仓库目录启动任意静态服务：

```sh
python -m http.server 8080 --bind 127.0.0.1
```

打开 [localhost:8080](http://127.0.0.1:8080/)。纯原生 JavaScript，运行时不需要装包。

```sh
node check.mjs             # 校验全部题库，跑 18,000 局双模式模拟
node check.mjs --examples  # 打印 50 个结局的复现路线（有剧透）
node test/strategy.mjs    # 用相同的 3,000 个局号对照固定按键和按题面决策
node build.mjs             # 打包单文件离线版 GradSim.html
```

提交 PR 后，GitHub Actions 会自动跑完题库校验、双模式数值模拟和浏览器测试，同仓库的 PR 还会收到新增结局的复现局号。打 `v*.*.*` 标签时会自动打包发布离线版 `GradSim.html`。

检查和打包需要 Node.js 22 或更高版本。可选的 [浏览器测试](test/browser.cjs) 需要 Playwright。

[MIT](LICENSE) · 玩得开心，顺手点颗 Star。
