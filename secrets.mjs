// Stable IDs keep stamps across copy edits. All rules run on a finished replay.
const souvenirRules = [
  ['null-0','负结果也有目录','失败清单','solo'], ['null-1','双盲认亲','两张重合的图','team'],
  ['course-0','早八电台停播','清晨录音带','drop'], ['course-1','群主退群','退选互助群','team'],
  ['review-0','正文只有一页','附录 C','solo'], ['review-1','你俩加个好友吧','分歧对照表','team'],
  ['invoice-0','凭证永动机','补件流程图','solo'], ['invoice-1','此表已停止共享','报销互助表','drop'],
  ['mentor-0','甲乙方都是我','双面样稿','solo'], ['mentor-1','下周轮到你','十分钟日历','team'],
  ['cat-0','全勤奖发猫条','橘猫签到表','solo'], ['cat-1','二号铲屎官','纸箱工牌','team'],
  ['gpu-0','口袋里装个机房','缩水的模型','solo'], ['gpu-1','今晚谁也别睡','显卡排班表','team'],
  ['manual-0','说明书的说明书','冷启动手册','team'], ['manual-1','饭钱算学费','饭桌录音','solo'],
  ['readme-0','又睡了三秒','删掉的三秒','drop'], ['readme-1','数字琥珀','化石镜像','solo'],
  ['dataset-0','反例也能当正例','边界案例集','team'], ['dataset-1','你好能听见吗','连麦录音笔','solo'],
  ['cell-0','相册里的黑历史','污染图谱','drop'], ['cell-1','今天谁在楼里','换液接力本','team'],
  ['column-0','小抄写成大书','展开剂小抄','solo'], ['column-1','计划外的主角','意外副产物','team'],
  ['mouse-0','七号特派记者','07 号观察日记','solo'], ['mouse-1','群聊限定皮肤','仰泳表情包','team'],
  ['freezer-0','寻宝人退休','冰箱藏宝图','drop'], ['freezer-1','跨届通讯社','师门通讯录','team'],
  ['plagiarism-0','同义词大户','降重词典','solo'], ['plagiarism-1','隔代笔友','隔空批注','team'],
  ['interview-0','村口驻站员','小卖部笔记','solo'], ['interview-1','一条街的合影','镇子视觉档案','team'],
  ['survey-0','选第三项的人','防敷衍题库','solo'], ['survey-1','互填群到期','问卷互助公约','drop'],
  ['archive-0','铅笔编委','铅笔勘误条','team'], ['archive-1','名片背面有字','旧书主人名片','solo']
]
const officeRules = [
  ['scope','许愿池管理员','验收日'], ['color','第一稿保管员','配色'], ['friday','周末失联许可','周五下班前'],
  ['sheet','表格里的侦探','共享表格'], ['trip','协议价外交官','出差'], ['meeting','会议压缩包','同步会'],
  ['meal','夜宵观察员','加班餐'], ['handover','半小时的五年','系统交接'], ['hotfix','在我这儿也行','线上故障'],
  ['prompt','对话框里有什么','智能报表'], ['audit','二十分钟倒计时','飞检'], ['scaleup','大场面见过了','中试'],
  ['copywrite','甲方汉语八级','文案提案'], ['pitch','深夜对账人','提案前夜']
]
const doubleRules = [
  ['peer-review','和事佬也有周末','审稿人和导师'], ['round-trip','回程也能报','小票和两条曲线'],
  ['lost-cat','猫比我先上班','橘猫和显卡'], ['silent-show','听得见的论文','早八和师兄的资料'],
  ['fossil-bench','赛博博物馆','祖传代码和交接资料'], ['smart-cage','七号的另一份工作','七号和同门的假期'],
  ['midnight-soup','冷冻夜宵','冰箱和同门的假期'], ['living-archive','镇上的老熟人','小卖部和旧书'],
  ['truth-filter','诚实的空白页','查重和问卷']
]
const tutorRules = [
  ['free','没人催也能交','林老师'], ['draft','红笔没墨了','顾老师'], ['team','全组都在致谢里','许老师'],
  ['clock','十点前熄灯','唐老师'], ['maker','毕业即插即用','周老师'], ['senior','通讯录翻到底','谢老师']
]
const talentRules = [
  ['hair','头发一根没少','发量惊人 · 不透支精力',g=>!g.record.late],
  ['money','预算花不完','经费充足 · 存款至少 8',g=>g.stats.cash>=8],
  ['kite','风筝有线','导师放养 · 完成导师约定',g=>g.record.mentorOK],
  ['chat','全群已读','师门团宠 · 两件以上交同门',g=>g.record.team>=2],
  ['cup','清醒到散场','早八战神 · 最终精力至少 7',g=>g.stats.energy>=7],
  ['bag','下班还有下半场','兼职达人 · 拿到 A 或 S 绩效',g=>['A','S'].includes(g.perf?.grade)],
  ['caffeine','冰块还没化','冰美式续命 · 终面出彩',g=>g.record.interview],
  ['openpr','有人合并了','开源社牛 · 人缘至少 10',g=>g.stats.social>=10],
  ['pipette','稳住了','移液枪手稳 · 答辩优秀',g=>g.defense?.grade==='excellent'],
  ['glove','下班摘手套','通风橱常客 · 结算无睡眠债',g=>!g.record.sleep],
  ['quote','参考文献另附','引经据典 · 成果至少 10',g=>g.stats.work>=10],
  ['field','访谈对象是同事','自来熟访客 · 旧物救场',g=>g.bonusCount>0],
  ['espresso','这一杯算我的','咖啡续命 · 触发自动补给',g=>g.espressoUsed],
  ['hamster','纸箱里的底牌','仓鼠症 · 答辩时捡回旧物',g=>g.history.slice(6,9).some(h=>g.items.some(i=>i.id===h.action))],
  ['tailor','刚好合身','学术裁缝 · 同时收到两封可选旧物来信',g=>g.event.choices.slice(0,g.items.length).filter(c=>!c.reason).length>=2]
]
const lifeRules = [
  ['six','主席点了三次头','答辩拿满 6 分',g=>g.record.points===6],
  ['three','低空滑翔','答辩只拿 3 分，终面却出彩',g=>g.record.points===3&&g.record.interview],
  ['pivot','另有高就','没完成导师约定，绩效仍拿 S',g=>!g.record.mentorOK&&g.perf?.grade==='S'],
  ['rest','准点下班冠军','从没透支过精力，绩效拿 S',g=>!g.record.late&&g.perf?.grade==='S'],
  ['sleep','补觉学分修满','至少透支两次，结局前补完觉',g=>g.record.late>=2&&!g.record.sleep],
  ['debt','群里欠了两顿饭','结局时还有至少两次承诺没还',g=>g.record.promises>=2],
  ['return','说到做到','两件以上交同门，兑现所有承诺',g=>g.record.team>=2&&!g.record.promises],
  ['all','这届同门真好','三件旧物都交给同门',g=>g.record.team===3],
  ['light','清空工位','一件旧物也没留下',g=>g.items.every(i=>!i.kept)],
  ['heavy','搬家请了三辆车','三件旧物全靠自己保留',g=>g.items.filter(i=>i.kept&&!i.shared).length===3],
  ['free','周末留给自己','有双线来信却选择自己的生活',g=>g.activePairs.length&&g.ending.kind==='ordinary'],
  ['threeletters','收件箱已满','三封普通旧物来信全部达标',g=>g.items.length===3&&g.event.choices.slice(0,3).every(c=>!c.reason)],
  ['double','接连派上用场','两件旧物在职场救场，绩效拿 S',g=>g.bonusCount>=2&&g.perf?.grade==='S'],
  ['empty','月光也很亮','存款归零，仍然回应旧物来信',g=>!g.stats.cash&&g.ending.kind==='item'],
  ['even','四门都及格','最终四项属性都至少 5 点',g=>Object.values(g.stats).every(v=>v>=5)],
  ['fast','短途旅行','速通中用旧物救场并回信',g=>g.mode==='quick'&&g.bonusCount&&g.ending.kind==='item'],
  ['mix','串院门禁卡','收集来自三个不同题库的旧物',g=>new Set(g.items.map(i=>i.pack)).size===3],
  ['again','隔届传话','带着回忆完成导师约定',g=>g.memory&&g.record.mentorOK],
  ['mate','钥匙还你','带备用钥匙，交同门接手且最后不欠人情',g=>g.memory?.id==='mate'&&g.record.team&&!g.record.promises],
  ['twice','左右开弓','双天赋开局并在终面出彩', (g,cards)=>cards.length===2&&g.record.interview]
]
export const secrets = []
function stamp(group, key, name, hint, hit) {
  secrets.push({group,id:group+'-'+key,name,hint,hit})
}
for (const [id,name,item,kind] of souvenirRules) {
  const hint = {solo:'自己留下',team:'交同门接手',drop:'最终放下'}[kind]+'「'+item+'」'
  stamp('旧物',id,name,hint,g=>g.items.some(i=>i.id===id&&
    (kind==='drop'?!i.kept:kind==='team'?i.shared:i.kept&&!i.shared)))
}
for (const [id,name,scene] of officeRules)
  stamp('职场',id,name,'在'+scene+'用旧物救场',g=>g.history.some(h=>h.key===id&&g.usedBonusIds.has(h.action)))
for (const [id,name,hint] of doubleRules)
  stamp('双线',id,name,hint+'相遇，回双线来信且不欠人情',g=>g.ending.id===id&&!g.record.promises)
for (const [id,name,teacher] of tutorRules)
  stamp('师门',id,name,'履行'+teacher+'的约定并在终面出彩',g=>g.mentor.id===id&&g.record.mentorOK&&g.record.interview)
for (const [id,name,hint,hit] of talentRules)
  stamp('天赋',id,name,hint,(g,cards)=>cards.includes(id)&&hit(g))
for (const rule of lifeRules) stamp('生涯',...rule)

export function earnedStamps(g, cards) {
  return g.ending ? secrets.filter(s=>s.hit(g,cards)) : []
}
