export const builds = {
  primary: { name: '普攻', style: '集中火力打單體', tint: '#a4e9ff' },
  barrage: { name: '彈幕', style: '每次普攻追加扇形彈幕', tint: '#ffaad6' },
  arc: { name: '電弧', style: '普攻放電連鎖鄰近敵人', tint: '#92b9ff' },
  nova: { name: '爆發', style: '敵人靠近時放出震波', tint: '#ffcb88' },
  shield: { name: '護盾', style: '獲得可回充的護盾', tint: '#abf5b0' },
  summon: { name: '召喚', style: '擊破敵人時召喚載具', tint: '#ceb1ff' },
} as const

export type BuildId = keyof typeof builds
export type BuildBuffId = `${BuildId}:${string}`
export const buildRankLimit = 3

// These bonuses belong to the first draft only. Off-path cards keep their usual effects.
export const mainPerks: Partial<Record<BuildId, { brief: string; effect: string; core?: string }>> = {
  primary: {
    brief: '普攻後再追擊 2 發',
    effect: '每次普攻後追擊 2 發，每發比該次普攻多 1 點傷害。追擊擊破目標時會貫穿後方，剩下的追擊會改打附近敵人。',
    core: '每級讓追擊傷害 +1，追擊直接擊破敵人時每級回復 0.4 點生命，單次最多 1.5 點。',
  },
  barrage: {
    brief: '扇形彈幕多穿透 1 個敵人',
    effect: '扇形彈幕的每顆子彈都能多穿透 1 個敵人。',
    core: '每輪最多分射 2 個其他目標。彈幕每級增傷 1 點，直接擊破敵人回復 0.4 點生命，破片與友軍不計。',
  },
  arc: {
    brief: '普攻電弧多連鎖 1 個敵人',
    effect: '普攻觸發的電弧能多跳 1 次，打中另一個敵人。友軍的連鎖次數維持原樣。',
  },
  nova: {
    brief: '震波範圍更大，普攻加快充能',
    effect: '震波半徑增加 20，初始間隔縮短到 2.45 秒。每次普攻再縮短 0.35 秒。若提前充能完畢，會等上一波餘震結束再爆發。',
  },
  shield: {
    brief: '每兩次普攻追加護盾光束',
    effect: '每兩次普攻發射一次光束，最多打中 2 個不同敵人。每束造成 3 點傷害，另加剩餘盾量的 5%。破盾時只發射 1 束。',
  },
}

export const specialties = {
  primary: { name: '弱點貫穿', effect: '連續兩次普攻鎖定同一目標，第二發造成雙倍傷害，並貫穿後方敵人。' },
  barrage: { name: '折返彈匣', effect: '每輪中央彈飛到射程盡頭或耗盡穿透時，往你的位置折返，沿途可再命中 3 個目標。' },
  arc: { name: '孤立放電', effect: '周圍沒有其他敵人可連鎖時，第一跳直接打在普攻目標身上。' },
  nova: { name: '延遲餘震', effect: '爆發 0.6 秒後，在原地再震一次，造成基礎爆發傷害的 65%。' },
  shield: { name: '斷路脈衝', effect: '破盾時釋放 EMP，中斷敵人蓄力並壓制非首領敵人 1.2 秒。' },
  summon: { name: '戰地回收', effect: '編隊額滿時，用敵方殘骸替血量比例最低的載具修復 25% 生命，每 2 秒一次。' },
} as const

export const specialtyThreshold = 3

export const synergies = {
  impactBlast: { name: '衝擊引爆', paths: ['primary', 'nova'], effect: '普攻命中時，引爆目標周圍 72 單位。爆炸在中心造成該次普攻傷害的 70%，到外圈線性衰減至零。', radius: 72, ratio: .7 },
  fireControl: { name: '破片散射', paths: ['primary', 'barrage'], effect: '普攻擊破敵人時，從敵人位置向前散射三發破片。' },
  returnArc: { name: '回流電弧', paths: ['primary', 'arc'], effect: '連鎖電弧跳完後會繞回最初的普攻目標，再打一次。' },
  conductive: { name: '導電彈頭', paths: ['barrage', 'arc'], effect: '每輪彈幕的中央彈命中時，放電打到附近另一個敵人。' },
  novaShards: { name: '震波散彈', paths: ['barrage', 'nova'], effect: '每次爆發時，從機體向前後左右各射出一發破片，可打到震波外的敵人。' },
  reflection: { name: '盾面反射', paths: ['barrage', 'shield'], effect: '護盾存在時，把撞上的首領飛彈沿原路反射。每 2.5 秒可反射一發。' },
  resonance: { name: '鏈式共振', paths: ['arc', 'nova'], effect: '電弧命中會留下電荷。爆發擊中帶電敵人時，從其中一個帶電目標引發第二道震波。' },
  shieldArc: { name: '電弧屏障', paths: ['arc', 'shield'], effect: '護盾吸收傷害時，對機體周圍的敵人放電反擊，每 1.8 秒可觸發一次。' },
  intercept: { name: '震波攔截', paths: ['nova', 'shield'], effect: '爆發可清掉範圍內的首領飛彈。即使附近沒有敵人，也能對飛彈觸發。' },
  counterShot: { name: '破盾反擊', paths: ['shield', 'primary'], effect: '護盾破裂時蓄力，下一發普攻會貫穿目標，擊中直線後方的敵人。' },
  focusAllies: { name: '火力標記', paths: ['primary', 'summon'], effect: '普攻命中的敵人會成為友軍優先集火的目標。' },
  flankVolley: { name: '側翼齊射', paths: ['barrage', 'summon'], effect: '每三次普攻，最多兩輛裝甲車也朝目標發射破片。' },
  allyConduit: { name: '友軍接地', paths: ['arc', 'summon'], effect: '普攻觸發電弧時，一名友軍也會對身旁的敵人放電。' },
  twinNova: { name: '雙重震波', paths: ['nova', 'summon'], effect: '機體爆發時，離你最遠的友軍也會引爆一圈小震波。' },
  squadCover: { name: '協防護罩', paths: ['shield', 'summon'], effect: '機體護盾破裂時，友軍會獲得 1.5 秒的臨時護罩。' },
} as const

export type SynergyId = keyof typeof synergies

function buff(name: string, effect: string, amount: number, maxRank = buildRankLimit) {
  return { name, effect, amount, maxRank }
}

export const buildBuffs: Record<BuildId, Record<string, ReturnType<typeof buff>>> = {
  primary: {
    damage: buff('磁軌槍管', '普攻基礎傷害 +1。', 1),
    rate: buff('高速供彈', '縮短普攻間隔 12%。', .12),
    range: buff('測距鏡頭', '普攻鎖定距離 +18，友軍的活動範圍跟著擴大。', 18),
    crit: buff('同步瞄準', '普攻暴擊率 +12%。', .12),
    critDamage: buff('破裂彈芯', '普攻暴擊率 +5%，暴擊倍率 +0.40。', .4),
    execute: buff('終結指令', '對血量低於三成的目標增傷 25%。', .25),
    close: buff('近身校準', '普攻距離小於 65 時增傷 32%。', .32),
    far: buff('長程增壓', '普攻距離大於 105 時增傷 40%。', .4),
    healthy: buff('滿載穩壓', '機體血量至少八成時，普攻增傷 28%。', .28),
    opening: buff('首發超頻', '命中尚未受傷的敵人時增傷 38%。', .38),
  },
  barrage: {
    count: buff('分列彈匣', '每次普攻再多發射 1 顆彈幕子彈。', 1),
    damage: buff('重型彈頭', '每顆彈幕子彈基礎傷害 +1.2。', 1.2),
    speed: buff('線圈推進', '彈幕子彈的飛行速度提高 22%。', .22),
    reach: buff('延燃彈藥', '彈幕子彈的飛行距離提高 24%。', .24),
    pierce: buff('穿孔合金', '彈幕子彈多穿過 1 名敵人。', 1),
    focus: buff('收束導軌', '子彈散射角變窄 16%，提高集中火力。', .16),
    heavy: buff('破甲彈尖', '彈幕對重裝、精英與首領增傷 40%。', .4),
    splash: buff('爆裂彈殼', '子彈命中時會對附近敵人附帶 0.8 點爆裂傷害。', .8),
    follow: buff('補射機構', '每隔 3 次普攻多發射 2 顆子彈。', 2),
    cadence: buff('雙槽導輪', '縮短普攻間隔 8%，更常發射彈幕。', .08),
  },
  arc: {
    damage: buff('電弧變壓器', '每次電弧跳躍傷害 +1.5。', 1.5),
    jumps: buff('多段分流', '電弧可以多跳 1 名敵人。', 1),
    reach: buff('遠距導體', '電弧每次尋找敵人的距離 +20。', 20),
    growth: buff('串聯增壓', '電弧每跳一段，後續傷害多 0.65。', .65),
    boss: buff('高壓擊穿', '電弧對精英和首領增傷 38%。', .38),
    slow: buff('神經干擾', '電弧命中的敵人減速 12%，持續 2 秒。', .12),
    siphon: buff('回流電池', '用電弧擊破敵人時回復 0.5 機體。', .5),
    lead: buff('瞬時放電', '電弧第一跳額外造成 2 點傷害。', 2),
    scale: buff('電阻旁路', '每跳電弧附加普攻傷害的 28%。', .28),
    execute: buff('殘電收割', '對血量低於三成的目標，電弧增傷 35%。', .35),
  },
  nova: {
    radius: buff('磁場擴張', '爆發半徑 +16。', 16),
    cooldown: buff('電容快充', '爆發間隔縮短 12%。', .12),
    damage: buff('震波放大器', '爆發傷害 +2。', 2),
    knock: buff('斥力線圈', '爆發擊退距離 +14。', 14),
    elite: buff('共振破甲', '爆發對精英和首領增傷 40%。', .4),
    crowd: buff('密集感應', '同時命中至少三名敵人時增傷 30%。', .3),
    repair: buff('散熱回收', '爆發成功發動時修復 1.5 機體。', 1.5),
    guard: buff('脈衝隔離', '爆發效果期間減傷 15%。', .15),
    edge: buff('外圈共振', '距離達爆發半徑六成的敵人額外受傷 28%。', .28),
    reset: buff('同步觸發', '爆發後，下次普攻提早 0.12 秒。', .12),
  },
  shield: {
    capacity: buff('儲能外殼', '護盾容量 +12，取得時補滿。', 12),
    recharge: buff('快充電池', '脫離戰鬥後的護盾充能時間減少 0.45 秒。', .45),
    armor: buff('夾層合金', '持續減傷 7%。', .07),
    thorns: buff('反向高壓', '護盾存在時，貼身敵人每秒受到 2 點反傷。', 2),
    repair: buff('備援維修', '護盾充滿時同時修復 4 機體。', 4),
    speed: buff('相位推進', '護盾尚未破裂時，移動速度提高 8%。', .08),
    attack: buff('護盾供電', '護盾尚未破裂時，普攻增傷 18%。', .18),
    empty: buff('斷盾裝甲', '護盾耗盡時額外減傷 10%。', .1),
    kill: buff('殘骸回灌', '每次擊退敵人回充 2 點護盾。', 2),
    pulse: buff('穩定接地', '放電區和小怪技能傷害減少 16%。', .16),
  },
  summon: {
    hull: buff('重鑄機架', '一般友軍的生命上限增加 8，已在場的友軍也會補上這 8 點。', 8),
    damage: buff('回收武裝', '戰車和裝甲車的碰撞傷害、轟炸機的炸彈傷害增加 2。', 2),
    blastRadius: buff('擴散炸彈', '轟炸機的轟炸半徑增加 6 場地單位。', 6),
    speed: buff('疾行指令', '一般友軍的移動速度增加 16，更快趕到射程內的敵人身邊。', 16),
    reach: buff('延伸武器', '裝甲車與轟炸機的攻擊距離增加 16 場地單位，可打到普攻射程外的敵人。', 16),
    repair: buff('自癒零件', '一般友軍每秒恢復 0.8 點生命。', .8),
    cadence: buff('快速供彈迴路', '裝甲車射擊、轟炸機投彈與助戰首領開火的循環縮短 17%。', .17),
    armor: buff('護甲接合', '一般友軍受到的碰撞傷害降低 8%。', .08),
    inheritance: buff('共享火控', '裝甲車與助戰首領的彈幕會繼承已有的彈幕強化。啟用電弧後，命中也能觸發連鎖閃電。', 0, 1),
    commander: buff('首領契約', '隨機召喚一隻 100 HP 的助戰首領。被擊敗 20 秒後，同一隻首領會回到你身邊。占用一個友軍名額。', 0, 1),
  },
}

export function isBuildBuff(id: string): id is BuildBuffId {
  return id.includes(':')
}

const buffsById = new Map<BuildBuffId, ReturnType<typeof buff>>()
for (const path of Object.keys(buildBuffs) as BuildId[]) {
  for (const [key, definition] of Object.entries(buildBuffs[path])) buffsById.set(`${path}:${key}`, definition)
}

export function buffDefinition(id: BuildBuffId) {
  return buffsById.get(id)
}
