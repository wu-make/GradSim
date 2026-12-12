import {labels, statKeys, validateCustomEvent, formatCustomJson, encodeCustom} from './schema.mjs'

export const STUDIO_EXAMPLES = {
  office: [
    {
      kind: 'office',
      pack: 'core',
      author: '',
      title: '消失的椅子',
      text: '回来一看，椅子被借去开会了。会议主题是提升员工幸福感。',
      choices: [
        {label: '带着电脑去会议室旁听', effect: {social: 2, energy: -1}},
        {label: '去楼下晒十分钟太阳', effect: {energy: 2}},
        {label: '画个工位借用表贴在桌角', effect: {work: 1, social: 1}}
      ]
    },
    {
      kind: 'office',
      pack: 'cs',
      author: '',
      title: '收到请回复 1',
      text: '周五下班前群里发来长通知，结尾写着「收到请回复 1」。十分钟过去没人动静，发件人私聊问你是不是没看见。',
      choices: [
        {label: '先回个 1，顺手帮同组人提个醒', effect: {social: 2, energy: -1}},
        {label: '认真核对截止时间再回具体进度', effect: {work: 2, energy: -1}},
        {label: '假装在电梯里没信号，周一再看', effect: {energy: 3, social: -1}}
      ]
    }
  ],
  arc: [
    {
      kind: 'arc',
      pack: 'core',
      author: '',
      title: '工位上多了一盆仙人掌',
      text: '师兄毕业留给你一盆快枯死的仙人掌，贴着纸条写「它活过就能顺利毕业」。',
      choices: [
        {
          label: '定闹钟按时浇水，顺手记成生长日志',
          effect: {energy: -1, work: 1},
          item: '仙人掌日记',
          follow: {
            title: '它开花了，刚好在开题那天',
            text: '全组开始围观这盆花。师妹问能不能拍下来放进盲审群当群头像。',
            keep: '拍张高清照做成实验室日历',
            drop: '搬回阳台，让它安静晒太阳'
          },
          letter: '同门来借你的高清花照',
          requires: {work: 5},
          ending: {
            name: '玄学护法',
            story: '那本日历成了全院爆款。入职新公司第一周，测试环境连续崩了三天。运维绝望地把你的仙人掌开花照设成监控大屏壁纸，半小时后告警真的停了。'
          }
        },
        {
          label: '贴张「谁路过谁浇一勺」的便利贴',
          effect: {social: 2, energy: -1},
          item: '公共浇水表',
          follow: {
            title: '仙人掌差点被淹死',
            text: '太受欢迎了，一天被浇了七次。你只好在旁边补了签到栏，每天限额一位幸运儿。',
            keep: '把签到栏升级成茶水间打卡墙',
            drop: '悄悄藏进抽屉晾干几天'
          },
          letter: '行政问你要浇水排班模板',
          requires: {social: 7},
          ending: {
            name: '首席绿植调度员',
            story: '限流签到表救活了仙人掌，也让整层楼养成了喝水顺便聊两句的习惯。后来公司搬新楼，行政专门请你给三十盆发财树排班，理由是全公司只有你没养死过植物。'
          }
        }
      ]
    }
  ]
}

export function defaultStudioDraft(kind = 'office') {
  return structuredClone(STUDIO_EXAMPLES[kind === 'arc' ? 'arc' : 'office'][0])
}

function emptyDraft(kind) {
  if (kind === 'arc') {
    return {
      kind: 'arc',
      pack: 'core',
      author: '',
      title: '',
      text: '',
      choices: [0, 1].map(() => ({
        label: '',
        effect: {work: 1},
        item: '',
        follow: {title: '', text: '', keep: '', drop: ''},
        letter: '',
        requires: {work: 5},
        ending: {name: '', story: ''}
      }))
    }
  }
  return {
    kind: 'office',
    pack: 'core',
    author: '',
    title: '',
    text: '',
    choices: [
      {label: '', effect: {work: 2, energy: -1}},
      {label: '', effect: {social: 2, energy: -1}},
      {label: '', effect: {energy: 2}}
    ]
  }
}

function escText(s) {
  return String(s ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function renderSteppers(effect, prefix) {
  return `<div class="steppers">${statKeys.map(k => {
    const v = Number(effect?.[k]) || 0
    const cls = v > 0 ? 'plus' : v < 0 ? 'minus' : ''
    const txt = v > 0 ? '+' + v : v < 0 ? '−' + Math.abs(v) : '0'
    return `<div class="stepper ${cls}"><span>${labels[k]}</span>
      <button type="button" data-step="${prefix}.${k}" data-delta="-1" aria-label="${labels[k]}减一">−</button>
      <b>${txt}</b>
      <button type="button" data-step="${prefix}.${k}" data-delta="1" aria-label="${labels[k]}加一">+</button></div>`
  }).join('')}</div>`
}

export function renderStudio(draft, state, packsList) {
  const check = validateCustomEvent(draft)
  const isArc = draft.kind === 'arc'
  const branch = state.branch || 0
  const packOptions = packsList.map(p => `<option value="${p.id}" ${draft.pack === p.id ? 'selected' : ''}>${escText(p.name)}</option>`).join('')

  let body = ''
  if (!isArc) {
    body = `<div class="studio-list">${draft.choices.map((c, i) => `
      <fieldset class="studio-box">
        <legend><i>${'ABC'[i]}</i> 选项 ${'ABC'[i]}</legend>
        <input data-field="choices.${i}.label" maxlength="38" placeholder="玩家能点什么做法？" value="${escText(c.label)}">
        ${renderSteppers(c.effect, 'choices.' + i + '.effect')}
      </fieldset>`).join('')}</div>`
  } else {
    const c = draft.choices[branch]
    const [reqKey, reqVal] = Object.entries(c.requires || {work: 5})[0] || ['work', 5]
    body = `
      <div class="seg subseg">
        ${[0, 1].map(i => `<button type="button" class="${branch === i ? 'on' : ''}" data-branch="${i}">分支 ${'AB'[i]}${draft.choices[i]?.item ? ' · ' + escText(draft.choices[i].item) : ''}</button>`).join('')}
      </div>
      <fieldset class="studio-box">
        <legend>研一 · 当场选择</legend>
        <div class="grid2">
          <label>选项文案<input data-field="choices.${branch}.label" maxlength="38" placeholder="比如：把争议章节挪到附录" value="${escText(c.label)}"></label>
          <label>留下的旧物<input data-field="choices.${branch}.item" maxlength="14" placeholder="比如：附录 C" value="${escText(c.item)}"></label>
        </div>
        ${renderSteppers(c.effect, 'choices.' + branch + '.effect')}
      </fieldset>
      <fieldset class="studio-box">
        <legend>研二 · 伏笔再现</legend>
        <label>中段标题<input data-field="choices.${branch}.follow.title" maxlength="26" placeholder="旧物后来惹出了什么事？" value="${escText(c.follow.title)}"></label>
        <label>中段情境<textarea data-field="choices.${branch}.follow.text" rows="2" maxlength="150" placeholder="简短交代变化，别直接剧透结局">${escText(c.follow.text)}</textarea></label>
        <div class="grid2">
          <label>继续保留文案<input data-field="choices.${branch}.follow.keep" maxlength="34" placeholder="精力 -1，成果 +1" value="${escText(c.follow.keep)}"></label>
          <label>放下这条线文案<input data-field="choices.${branch}.follow.drop" maxlength="34" placeholder="精力 +2，存款 +1" value="${escText(c.follow.drop)}"></label>
        </div>
      </fieldset>
      <fieldset class="studio-box">
        <legend>一年后 · 来信与反转结局</legend>
        <div class="grid2">
          <label>来信标题<input data-field="choices.${branch}.letter" maxlength="26" placeholder="比如：出版社想聊聊第三节" value="${escText(c.letter)}"></label>
          <label>达标属性与门槛
            <div class="reqrow">
              <select data-req-key="${branch}">${statKeys.map(k => `<option value="${k}" ${reqKey === k ? 'selected' : ''}>${labels[k]}</option>`).join('')}</select>
              <span>≥</span>
              <input type="number" min="1" max="9" data-req-val="${branch}" value="${Number(reqVal) || 5}">
            </div>
          </label>
        </div>
        <label>结局标题<input data-field="choices.${branch}.ending.name" maxlength="16" placeholder="简短有力，最好 10 字以内" value="${escText(c.ending.name)}"></label>
        <label>结局故事<textarea data-field="choices.${branch}.ending.story" rows="3" maxlength="150" placeholder="呼应前面留下的旧物，给一个出乎意料又在情理之中的反转">${escText(c.ending.story)}</textarea></label>
      </fieldset>`
  }

  const jsonPreview = check.ok ? formatCustomJson(check.event) : ''
  const targetFile = 'packs/' + (draft.pack || 'core') + '.json'

  return `<h2>造梗工坊</h2>
  <p class="studio-lead">写一条你遇到的离谱事，可以直接试玩、生成链接发给室友整活，也可以导出标准 JSON 提交到开源题库。</p>
  <div class="studio-bar">
    <div class="seg">
      <button type="button" class="${!isArc ? 'on' : ''}" data-kind="office">单幕吐槽（30秒）</button>
      <button type="button" class="${isArc ? 'on' : ''}" data-kind="arc">完整反转线</button>
    </div>
    <div class="studio-tools">
      <button type="button" class="mini" data-studio="sample">换个范例</button>
      <button type="button" class="mini" data-studio="blank">清空</button>
    </div>
  </div>
  <div class="studio-form">
    <div class="grid2">
      <label>归属方向<select data-field="pack">${packOptions}</select></label>
      <label>署名（选填）<input data-field="author" maxlength="24" placeholder="昵称或 GitHub ID" value="${escText(draft.author)}"></label>
    </div>
    <label>事件标题<input data-field="title" maxlength="26" placeholder="${isArc ? '比如：工位上多了一盆仙人掌' : '比如：消失的椅子'}" value="${escText(draft.title)}"></label>
    <label>发生了什么？<textarea data-field="text" rows="2" maxlength="160" placeholder="去掉真实姓名、学校和公司，写下那个让人纠结的瞬间">${escText(draft.text)}</textarea></label>
    ${body}
  </div>
  <div class="studio-status ${check.ok ? 'ok' : 'warn'}">${check.ok ? '✓ 格式和数值已通过检查，可以试玩或发给同门' : '还差一步：' + escText(check.errors[0])}</div>
  <div class="studio-actions">
    <button type="button" class="cta" data-studio="play" ${check.ok ? '' : 'disabled'}>立即试玩 →</button>
    <button type="button" class="plain" data-studio="link" ${check.ok ? '' : 'disabled'}>复制整活链接</button>
    <button type="button" class="plain" data-studio="json" ${check.ok ? '' : 'disabled'}>复制 JSON</button>
    <button type="button" class="plain" data-studio="issue" ${check.ok ? '' : 'disabled'}>去 GitHub 投稿 ↗</button>
  </div>
  ${check.ok ? `<details class="studio-json"><summary>查看将写入 ${escText(targetFile)} 的 JSON</summary><pre><code>${escText(jsonPreview)}</code></pre></details>` : ''}`
}

function setPath(obj, path, value) {
  const parts = path.split('.')
  let cur = obj
  for (let i = 0; i < parts.length - 1; i++) {
    const key = /^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i]
    cur = cur[key]
  }
  const last = /^\d+$/.test(parts.at(-1)) ? Number(parts.at(-1)) : parts.at(-1)
  cur[last] = value
}

function getPath(obj, path) {
  return path.split('.').reduce((cur, p) => cur[/^\d+$/.test(p) ? Number(p) : p], obj)
}

export function wireStudio(container, ctx) {
  const {draft, state, packsList, saveDraft, onPlay, onCopy, onNotify, repoUrl, shareBase} = ctx

  function paint() {
    container.innerHTML = renderStudio(draft, state, packsList)
    bind()
  }

  function refreshStatus() {
    const check = validateCustomEvent(draft)
    const box = container.querySelector('.studio-status')
    if (box) {
      box.className = 'studio-status ' + (check.ok ? 'ok' : 'warn')
      box.textContent = check.ok ? '✓ 格式和数值已通过检查，可以试玩或发给同门' : '还差一步：' + check.errors[0]
    }
    for (const btn of container.querySelectorAll('[data-studio="play"],[data-studio="link"],[data-studio="json"],[data-studio="issue"]')) {
      btn.disabled = !check.ok
    }
    const code = container.querySelector('.studio-json code')
    if (check.ok && code) code.textContent = formatCustomJson(check.event)
    else if (check.ok && !code) {
      const details = document.createElement('details')
      details.className = 'studio-json'
      details.innerHTML = `<summary>查看将写入 packs/${escText(draft.pack || 'core')}.json 的 JSON</summary><pre><code>${escText(formatCustomJson(check.event))}</code></pre>`
      container.appendChild(details)
    } else if (!check.ok && code) {
      container.querySelector('.studio-json')?.remove()
    }
  }

  function bind() {
    for (const el of container.querySelectorAll('[data-field]')) {
      el.oninput = el.onchange = () => {
        setPath(draft, el.dataset.field, el.value)
        saveDraft(draft)
        if (el.dataset.field.endsWith('.item')) {
          const tab = container.querySelector(`[data-branch="${state.branch || 0}"]`)
          if (tab) tab.textContent = `分支 ${'AB'[state.branch || 0]}${el.value.trim() ? ' · ' + el.value.trim() : ''}`
        }
        refreshStatus()
      }
    }
    for (const el of container.querySelectorAll('[data-req-key]')) {
      el.onchange = () => {
        const b = Number(el.dataset.reqKey)
        const val = Number(container.querySelector(`[data-req-val="${b}"]`)?.value) || 5
        draft.choices[b].requires = {[el.value]: Math.min(9, Math.max(1, val))}
        saveDraft(draft)
        refreshStatus()
      }
    }
    for (const el of container.querySelectorAll('[data-req-val]')) {
      el.oninput = el.onchange = () => {
        const b = Number(el.dataset.reqVal)
        const key = container.querySelector(`[data-req-key="${b}"]`)?.value || 'work'
        const val = Number(el.value)
        draft.choices[b].requires = {[key]: val}
        saveDraft(draft)
        refreshStatus()
      }
    }
    for (const btn of container.querySelectorAll('[data-step]')) {
      btn.onclick = () => {
        const parts = btn.dataset.step.split('.')
        const stat = parts.pop()
        const eff = getPath(draft, parts.join('.'))
        const cur = Number(eff[stat]) || 0
        const next = Math.max(-3, Math.min(3, cur + Number(btn.dataset.delta)))
        if (next === 0) delete eff[stat]
        else eff[stat] = next
        saveDraft(draft)
        const wrap = btn.closest('.stepper')
        wrap.className = 'stepper ' + (next > 0 ? 'plus' : next < 0 ? 'minus' : '')
        wrap.querySelector('b').textContent = next > 0 ? '+' + next : next < 0 ? '−' + Math.abs(next) : '0'
        refreshStatus()
      }
    }
    for (const btn of container.querySelectorAll('[data-kind]')) {
      btn.onclick = () => {
        if (draft.kind === btn.dataset.kind) return
        const fresh = defaultStudioDraft(btn.dataset.kind)
        fresh.pack = draft.pack
        fresh.author = draft.author
        Object.keys(draft).forEach(k => delete draft[k])
        Object.assign(draft, fresh)
        state.branch = 0
        saveDraft(draft)
        paint()
      }
    }
    for (const btn of container.querySelectorAll('[data-branch]')) {
      btn.onclick = () => {
        state.branch = Number(btn.dataset.branch)
        paint()
      }
    }
    const sampleBtn = container.querySelector('[data-studio="sample"]')
    if (sampleBtn) sampleBtn.onclick = () => {
      const list = STUDIO_EXAMPLES[draft.kind]
      state.sampleIdx = ((state.sampleIdx || 0) + 1) % list.length
      const next = structuredClone(list[state.sampleIdx])
      if (draft.author) next.author = draft.author
      Object.keys(draft).forEach(k => delete draft[k])
      Object.assign(draft, next)
      state.branch = 0
      saveDraft(draft)
      paint()
    }
    const blankBtn = container.querySelector('[data-studio="blank"]')
    if (blankBtn) blankBtn.onclick = () => {
      const next = emptyDraft(draft.kind)
      next.pack = draft.pack
      next.author = draft.author
      Object.keys(draft).forEach(k => delete draft[k])
      Object.assign(draft, next)
      state.branch = 0
      saveDraft(draft)
      paint()
    }
    const playBtn = container.querySelector('[data-studio="play"]')
    if (playBtn) playBtn.onclick = () => {
      const res = validateCustomEvent(draft)
      if (!res.ok) return onNotify(res.errors[0])
      onPlay(res.event)
    }
    const linkBtn = container.querySelector('[data-studio="link"]')
    if (linkBtn) linkBtn.onclick = async () => {
      const res = validateCustomEvent(draft)
      if (!res.ok) return onNotify(res.errors[0])
      try {
        const token = await encodeCustom(res.event)
        const base = shareBase()
        const shareUrl = base + '#custom=' + token
        const by = res.event.author ? `（编剧：${res.event.author}）` : ''
        await onCopy(`我在 GradSim 写了条剧情《${res.event.title}》${by}，点开试试你会怎么选：\n${shareUrl}`)
      } catch (err) {
        onNotify('生成链接失败：' + (err?.message || '请缩短文案再试'))
      }
    }
    const jsonBtn = container.querySelector('[data-studio="json"]')
    if (jsonBtn) jsonBtn.onclick = async () => {
      const res = validateCustomEvent(draft)
      if (!res.ok) return onNotify(res.errors[0])
      await onCopy(formatCustomJson(res.event))
    }
    const issueBtn = container.querySelector('[data-studio="issue"]')
    if (issueBtn) issueBtn.onclick = async () => {
      const res = validateCustomEvent(draft)
      if (!res.ok) return onNotify(res.errors[0])
      const json = formatCustomJson(res.event)
      const packName = packsList.find(p => p.id === res.event.pack)?.name || '通用研途'
      const summary = `【${res.event.title}】\n${res.event.text}`
      const params = new URLSearchParams({
        template: 'story.yml',
        title: '[投稿] ' + res.event.title,
        pack: packName,
        story: summary,
        credit: res.event.author || ''
      })
      const withJson = new URLSearchParams(params)
      withJson.set('json', '```json\n' + json + '\n```')
      const fullUrl = repoUrl + '/issues/new?' + withJson.toString()
      if (fullUrl.length <= 3600) {
        window.open(fullUrl, '_blank', 'noopener')
      } else {
        await onCopy(json)
        onNotify('JSON 较长，已复制到剪贴板，请在 GitHub 表单直接粘贴')
        window.open(repoUrl + '/issues/new?' + params.toString(), '_blank', 'noopener')
      }
    }
  }

  paint()
}
