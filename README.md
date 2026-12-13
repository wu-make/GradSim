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

## 从研一、答辩到职场年终

默认采用 **12 步三幕完整生涯**（也保留 7 步经典速通切换）：

1. **第一幕 · 研途岁月**：收集 3 件旧物并决定去留，迎来**「毕业答辩」**评级（优秀毕业拿奖学金，惊险压线回血）。
2. **第二幕 · 职场闯关**：经历 3 道职场坎，手上的旧物会触发高回报的金色「选项 D」；年末通过**「年终绩效」**拿年终奖励，定向补齐来信门槛。
3. **第三幕 · 命运回响**：三年后旧群再亮，从旧物来信、双线共鸣隐藏结局或属性巅峰生活里挑一条收尾。

- **50 个结局**：36 封旧物来信、5 种巅峰/日常生活、9 个双线隐藏结局（手上两件旧物对上暗号时会亮起「双线共鸣」提示）。
- **清晰成长奖励**：收集满 **3 / 6 / 10 / 15** 个结局依次解锁「咖啡续命」「仓鼠症」「学术裁缝」三个稀有金色机制天赋和「双天赋开局」特权；达成 8 项里程碑成就还能解锁 5 套像素猫装扮（首页和结局海报同步换装）。
- **随时反悔与对答案**：点结局页「改写」可退回任意一步；点页脚「邀请同玩」发出同题链接，每日一局按北京时间零点更新。

<p align="center">
  <img src="docs/mid.png" width="32%" alt="毕业答辩与随身旧物进度">
  <img src="docs/letters.png" width="32%" alt="三年后，旧群又亮了">
</p>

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

## 造梗工坊：发给室友整活，也欢迎进正式库

点页面右上角的 **「造梗工坊」**，不用碰代码就能写一条自己的离谱经历（30 秒单幕吐槽，或者带反转结局的完整主线）：

1. 写完点 **「立即试玩」**，直接在游戏里看效果。
2. 点 **「复制整活链接」**，生成的链接直接带着你的剧情（纯前端压缩在链接里，不走服务器），发进宿舍群或课题组群，朋友点开就能玩，还能点「改一改」接着魔改。
3. 觉得写得不错，点 **「去 GitHub 投稿」** 或 **「复制 JSON」** 提 PR，写上署名，收录后游戏内会显示 `梗源 @你的ID`。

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
node build.mjs             # 打包单文件离线版 GradSim.html
```

提交 PR 后，GitHub Actions 会自动跑完题库校验、双模式数值模拟和浏览器测试，并在 PR 下给出新增结局的复现局号。打 `v*.*.*` 标签时会自动打包发布离线版 `GradSim.html`。

检查和打包需要 Node.js 22 或更高版本。可选的 [浏览器测试](test/browser.cjs) 需要 Playwright。

[MIT](LICENSE) · 玩得开心，顺手点颗 Star。
