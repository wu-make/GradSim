# 给 GradSim 写一个梗

**不写代码也能投稿。** 打开游戏右上角的「造梗工坊」，填完直接试玩，满意后点「去 GitHub 投稿」，系统会自动把文案和校验好的 JSON 带进 Issue。也可以直接在 [Issues](https://github.com/wu-make/GradSim/issues/new?template=story.yml) 留下一段经历，暂时想不到结局也没关系。

请务必去掉真实姓名、学校、公司、项目、文件路径、联系方式和聊天截图，并确认投稿内容可按本项目的 [MIT 许可证](LICENSE) 改编与发布。

## 题库目录结构

所有事件按学科方向放在 `packs/` 下，互不干扰：

- `packs/index.json`：题库清单与推荐局号（`GRAD` / `LAB` / `CELL` / `CITE`）
- `packs/core.json`：通用研途与职场（基础必选包）
- `packs/cs.json`：CS / AI 炼丹
- `packs/biochem.json`：生化环材搬砖
- `packs/humanities.json`：文科 / 社科田野

如果想新增一整个专业方向（例如医学规培、法学、经管、纯打工人），照着 `packs/biochem.json` 新建一个文件，再登记到 `packs/index.json` 即可。

## 提交 PR 的步骤

1. 最省事的改法是给对应方向（如 `packs/biochem.json`）的 `office` 数组加一道职场题，或在游戏「造梗工坊」里填好后点「复制 JSON」。
2. 填上可选字段 `"author": "你的GitHubID或昵称"`，收录后游戏卡片和图鉴会显示 `梗源 @你的ID`。
3. 本地运行校验：

```sh
node check.mjs
```

再用静态服务（`python -m http.server 8080 --bind 127.0.0.1`）打开 `index.html` 实测手机和电脑上的阅读体验。**PR 只改源文件即可，不用手动改 `GradSim.html`**（维护者或发版工作流会统一运行 `node build.mjs`）。

一道放进 `office` 的标准职场题示例：

```json
{
  "id": "chair",
  "author": "your-id",
  "title": "消失的椅子",
  "text": "回来一看，椅子被借去开会了。会议主题是提升员工幸福感。",
  "choices": [
    {"label": "带着电脑去会议室旁听", "effect": {"social": 2, "energy": -1}},
    {"label": "去楼下晒十分钟太阳", "effect": {"energy": 2}},
    {"label": "画个工位借用表", "effect": {"work": 1, "social": 1}}
  ]
}
```

## 写完整反转线（`arcs`）的约定

- `id` 全库唯一，小写英文字母开头。已发布的 `id` 和两个选项顺序不要改动，图鉴和老存档靠它们定位。
- 每条校园线固定 2 个 `choices`，每道职场题固定 3 个。`effect` 只能使用 `energy`（精力）、`cash`（存款）、`social`（人缘）、`work`（成果），每个变化为非零整数，范围 `−3` 到 `3`。
- 校园分支包含 `item`（物件）、`follow`（研二中段）、`letter`（一年后来信标题）、`requires`（单项属性门槛）、`ending`（结局）。
- `ending.name` 尽量不超过 12 字，`ending.story` 建议 110 字以内，给海报留出呼吸感。避免所有故事都靠发财、猝死或梦醒收尾。
- 职场题可配 `bonus`（`needs` 写 `主线id-0` 或 `主线id-1`），玩家保留对应旧物时就会触发隐藏选项 D。
- `pairs` 的 `needs` 写两个来自不同主线的旧物编号，两件同时保留时最后一回合会多出一封双线隐藏来信。

## 自动检查与浏览器测试

提交 PR 后，GitHub Actions 会自动运行 `node check.mjs` 和 Playwright 浏览器测试。同仓库 PR 会收到验题评论，从 fork 提交时可以看工作流摘要。

完整生涯的普通局会按局号调整选项位置，物件编号只看原始 JSON 顺序。复现时请写清局号、模式、勾选的题库、天赋、回忆和选择顺序。调整数值后可以运行 `node test/strategy.mjs`，对照 3,000 个固定局号下的三种玩法。

如果改了前端界面，可以在本地跑一遍浏览器测试：

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node test/browser.cjs
node build.mjs
node test/browser.cjs offline
```
