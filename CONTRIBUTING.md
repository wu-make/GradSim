# 给 GradSim 写一个梗

**一句话就能开始。** 在 Issues 选择「我遇到过更离谱的」，写下当时的选择和后来发生的事。还不知道结局也能投稿。请把真实的人名、学校、公司、项目、文件路径、联系方式和聊天截图去掉。写你有权分享的原创文字。

## 想提交 PR

1. 最简单的改动是给 events.json 的 office 数组添加一个对象。JSON 字段用英文双引号，数组项之间加逗号，末尾不要留逗号。请勿在 JSON 里写脚本。
2. 运行 `node check.mjs --examples`。再用本地 HTTP 服务打开 index.html 试玩，确认手机能读完文案。PR 只改源文件，维护者发版前统一运行 `node build.mjs`。
3. PR 写明新事件 ID、玩法差异和测试方式。若是新结局，给一组局号、天赋和按键顺序。提交前请确认贡献内容可以按本项目的 [MIT 许可证](LICENSE) 发布。

下面是一道可以放进 office 的完整题目。

```json
{
  "id": "chair",
  "title": "消失的椅子",
  "text": "回来一看，椅子被借去开会了。会议主题是提升员工幸福感。",
  "choices": [
    {"label": "带着电脑去会议室旁听", "effect": {"social": 2, "energy": -1}},
    {"label": "去楼下晒十分钟太阳", "effect": {"energy": 2}},
    {"label": "画个工位借用表", "effect": {"work": 1, "social": 1}}
  ]
}
```

## 要写长线，先看 arcs 中的 review

- id 全库唯一，小写英文字母开头。已发布的 id 和两个分支顺序要稳定，图鉴靠它们识别旧结局。
- 每条校园线两个 choices，职场题三个。label 写行动，effect 写属性变化。energy 为精力，cash 为存款，social 为人缘，work 为成果。每个变化为非零整数，范围 −3 至 3。
- 每个校园选项另带 item（物件）、follow（中段）、letter（来信标题）、requires（一个属性门槛）、ending（结尾）。follow 里 title、text、keep、drop 分别为标题、情境、继续、放下。后两者的数值由引擎统一处理。
- ending.name 尽量短于 12 字，ending.story 建议 100 字以内，给结局图留白。读一遍检查是否有前因、复现和反转。别让所有方向都靠发财、猝死和梦醒收尾。
- 一个 PR 聚焦一条故事。无障碍改进、修错字、给已有关卡找一条没想到的通关路线同样欢迎。

## 两条线怎么碰到一起

物件编号由校园线 id、连字符和选项下标组成。比如 `manual-0` 是第一项的冷启动手册。

- 职场题可以添加 `bonus`，里面写 `needs`（一个物件编号）、`label` 和 `effect`。玩家保留该物件才会看到选项 D。
- `pairs` 中的 `needs` 是两个来自不同故事的物件编号。两件都在时，最后一回合会多出一封信。请检查这两件东西是否真的缺一不可。

## 测一下按钮

如果修改了界面，可在仓库根目录运行下面的命令。测试会启动一个临时的本地服务，使用全新浏览器上下文，不会动你自己的存档。

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node test/browser.cjs
node build.mjs
node test/browser.cjs offline
```
