#!/usr/bin/env node
// ============================================================
// 一键自检 check_all.js —— 改完代码或数据后跑一次：node check_all.js
//
//   1) 数据 JS 语法
//   2) 两个 HTML 的内联脚本语法（手机版/桌面版/入口页）
//   3) 两版共用常量与 localStorage key 一致性
//      手机版与桌面版各自维护一份重复常量（十二时辰、五行、28 脉、十问歌…），
//      并共用同一批 localStorage 键。改一侧忘另一侧不会有任何报错，
//      只会让两端记录对不上——所以这里逐条比对。
//   4) 数据残留扫描（HTML 标签 / 具名实体）
//      源文数字化时丢了开始标签只余 </span>，数据集里有 &mu; 等具名实体，
//      这两类都曾漏进数据并以字面量显示在页面上，故此做回归检查。
//   5) 各库条数与索引一致性（异常增减时提醒）
//
// 退出码：全部通过 0，有问题 1（可直接用于 CI）。
// ============================================================

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

const DATA_JS = ['tcm-data.js', 'bencao.js', 'benbei.js', 'fufang_bencao.js', 'kuozhan.js',
                 'aliases.js', 'jianbie_idx.js', 'jianbie.js', 'jianbie_extra.js', 'data_idx.js', 'xuewei/xuewei.js'];
const HTMLS = ['中药学习宝典.html', 'web.html', 'index.html'];
const MOBILE = '中药学习宝典.html';
const DESKTOP = 'web.html';

let failed = 0;
const head = t => console.log('\n' + t);
const ok   = t => console.log('  ✓ ' + t);
const bad  = t => { failed++; console.log('  ✗ ' + t); };
const info = t => console.log('    ' + t);

// ---------- 1) 数据 JS 语法 ----------
head('[1/5] 数据 JS 语法');
for (const f of DATA_JS) {
  try { new vm.Script(read(f), { filename: f }); }
  catch (e) { bad(`${f}: ${e.message}`); }
}
if (!failed) ok(`${DATA_JS.length} 个数据文件语法通过`);

// ---------- 2) HTML 内联脚本语法 ----------
head('[2/5] HTML 内联脚本语法');
let inlineCount = 0;
for (const f of HTMLS) {
  const html = read(f);
  const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
  let m, i = 0;
  while ((m = re.exec(html))) {
    i++; inlineCount++;
    const line = html.slice(0, m.index).split('\n').length;
    try { new vm.Script(m[1], { filename: `${f}#inline${i}` }); }
    catch (e) { bad(`${f} 内联脚本#${i}（起始行 ${line}）: ${e.message}`); }
  }
}
ok(`${inlineCount} 段内联脚本语法通过`);

// ---------- 3) 两版共用常量与存储键一致性 ----------
head('[3/5] 手机版 / 桌面版 一致性');

// 从源码里抠出 `const NAME = [...]` / `{...}` 的完整字面量
function extract(src, name) {
  const m = new RegExp('const\\s+' + name + '\\s*=').exec(src);
  if (!m) return null;
  let i = m.index + m[0].length, depth = 0, started = false;
  for (; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      const q = c; i++;
      while (i < src.length && src[i] !== q) { if (src[i] === '\\') i++; i++; }
      continue;
    }
    if (c === '[' || c === '{' || c === '(') { depth++; started = true; }
    else if (c === ']' || c === '}' || c === ')') depth--;
    if (started && depth === 0) return src.slice(m.index + m[0].length, i + 1);
  }
  return null;
}
const norm = s => s == null ? null : s.replace(/\s+/g, '').replace(/'/g, '"');

const mobileSrc = read(MOBILE), desktopSrc = read(DESKTOP);
const PAIRS = [
  ['TM_SHICHEN', 'W_SHICHEN'], ['TM_TERMS', 'W_TERMS'], ['TM_LI', 'W_LI'], ['TM_TERM_TABOO', 'W_TERM_TABOO'],
  ['CZ_GAN', 'W_GAN'], ['CZ_ZHI', 'W_ZHI'], ['CZ_GAN_EL', 'W_GAN_EL'], ['CZ_ZHI_EL', 'W_ZHI_EL'],
  ['CZ_EL_COLOR', 'W_EL_COLOR'], ['CZ_EL_CRISIS', 'W_EL_CRISIS'], ['CZ_CRISIS_EL', 'W_CRISIS_EL'],
  ['CZ_ORGAN_EL', 'W_ORGAN_EL'],
  ['PULSE_GROUPS', 'WP_GROUPS'], ['PULSE_PARTS', 'WP_PARTS'], ['PULSE_LAYERS', 'WP_LAYERS'],
  ['PULSE_FORCES', 'WP_FORCES'], ['PULSE_BASE', 'WP_BASE'], ['PULSE_COMP', 'WP_COMP'],
  ['compBases', 'wpCompBases'], ['compForce', 'wpCompForce'],
  ['WEN_ITEMS', 'WP_WEN'], ['WEN_TEXT', 'WP_WENTEXT'],
  ['WEN_ITEMS_EXT', 'WP_WENEXT'], ['WEN_TEXT_EXT', 'WP_WENTEXTEXT'],
];
let pairBad = 0;
for (const [a, b] of PAIRS) {
  const va = norm(extract(mobileSrc, a)), vb = norm(extract(desktopSrc, b));
  if (va === null || vb === null) { bad(`${a} / ${b} 未找到（手机版=${va !== null}，桌面版=${vb !== null}）`); pairBad++; }
  else if (va !== vb) { bad(`${a} != ${b}（两版取值不一致）`); pairBad++; }
}
if (!pairBad) ok(`${PAIRS.length} 组共用常量逐字一致`);

// 个人禁忌时段：手机版写在 tmTick 内部，桌面版是模块级常量，取值须相同
const mPers = /const TM_PERSONAL=\[([\s\S]*?)\];/.exec(mobileSrc);
const wPers = extract(desktopSrc, 'W_PERSONAL');
if (!mPers || !wPers) bad('TM_PERSONAL / W_PERSONAL 未找到');
else if (norm(mPers[1]) !== norm(wPers).slice(1, -1)) bad('TM_PERSONAL != W_PERSONAL（两版取值不一致）');
else ok('个人禁忌时段 TM_PERSONAL == W_PERSONAL');

// 共用的记录类存储键两版都要读写；tcm_learning_progress 为手机版背诵专用，桌面版不参与
const SHARED_KEYS = ['tcm_pulse_sel', 'tcm_pulse_force', 'tcm_pulse_note', 'tcm_pulse_side',
                     'tcm_wen_sel', 'tcm_wen_text', 'tcm_wen_person', 'tcm_wen_age'];
const missM = SHARED_KEYS.filter(k => !mobileSrc.includes(k));
const missW = SHARED_KEYS.filter(k => !desktopSrc.includes(k));
if (missM.length) bad(`手机版缺少共用存储键: ${missM.join('、')}`);
if (missW.length) bad(`桌面版缺少共用存储键: ${missW.join('、')}`);
if (!missM.length && !missW.length) ok(`${SHARED_KEYS.length} 个共用存储键两版均覆盖`);

// ---------- 载入数据（供 4/5 节使用）----------
function loadData() {
  const src = DATA_JS.map(read).join('\n');
  return new Function(src + `
    return {HERBS,FORMULAS,TABOOS,CATEGORIES,SHEN_COMMON,KZ,FUFANG,BEIBAO,BENCAO,ALIAS,
            JBI,JBI_IDX,JBI_EXTRA,JBI_EXTRA_IDX,BENCAO_IDX,KZ_IDX,FUFANG_IDX,BEIBAO_IDX,XUEWEI};`)();
}
let D;
try { D = loadData(); }
catch (e) { bad(`数据加载失败: ${e.message}`); console.log('\n自检未通过。'); process.exit(1); }

// ---------- 4) 数据残留扫描 ----------
head('[4/5] 数据残留扫描');
const FIELDS = [];
const walk = (tag, o) => {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === 'string') FIELDS.push([`${tag}.${k}`, v]);
    else if (Array.isArray(v)) v.forEach((x, i) => { if (typeof x === 'string') FIELDS.push([`${tag}.${k}[${i}]`, x]); });
    else if (v && typeof v === 'object') walk(`${tag}.${k}`, v);
  }
};
['FUFANG', 'KZ', 'BEIBAO', 'JBI', 'JBI_EXTRA', 'BENCAO'].forEach(k => walk(k, D[k]));
D.HERBS.forEach(h => h.forEach((v, i) => { if (typeof v === 'string') FIELDS.push([`HERBS.${h[0]}[${i}]`, v]); }));
D.XUEWEI.forEach(x => Object.keys(x).forEach(k => { if (typeof x[k] === 'string') FIELDS.push([`XUEWEI.${x.n}.${k}`, x[k]]); }));

const TAG_RE = /<\/?[A-Za-z][A-Za-z0-9]*(?:\s[^<>]*)?\/?>/;
const ENT_RE = /&[A-Za-z][A-Za-z0-9]{1,7};/;
const MIS_RE = /浓朴|锻石|野狼|香港脚|复盆|旋复|\bKT\b|med126\.com/;
const scan = (re, label) => {
  const hits = FIELDS.filter(([, v]) => re.test(v));
  if (hits.length) {
    bad(`${label} ${hits.length} 处`);
    hits.slice(0, 10).forEach(([k, v]) => info(`${k}: ${JSON.stringify(v.slice(0, 60))}`));
    if (hits.length > 10) info(`…还有 ${hits.length - 10} 处`);
  } else ok(`未发现${label}`);
  return hits.length;
};
let residue = 0;
residue += scan(TAG_RE, 'HTML 标签残留');
residue += scan(ENT_RE, '具名实体残留');
residue += scan(MIS_RE, '繁简误转/占位符/广告残留');
info(`共扫描 ${FIELDS.length} 个正文字段`);

// ---------- 5) 条数与索引一致性 ----------
head('[5/5] 条数与索引一致性');
const n = o => Array.isArray(o) ? o.length : Object.keys(o).length;
const counts = {
  HERBS: n(D.HERBS), 经方: n(D.FORMULAS), 沈常用: D.SHEN_COMMON.size, KZ: n(D.KZ), FUFANG: n(D.FUFANG),
  BEIBAO: n(D.BEIBAO), BENCAO: n(D.BENCAO), ALIAS: n(D.ALIAS),
  JBI: n(D.JBI), JBI_IDX: n(D.JBI_IDX), JBI_EXTRA: n(D.JBI_EXTRA), JBI_EXTRA_IDX: D.JBI_EXTRA_IDX.length,
  XUEWEI: n(D.XUEWEI),
};
info(Object.entries(counts).map(([k, v]) => `${k}=${v}`).join('  '));

const inv = [
  ['JBI 与 JBI_IDX 键数一致', n(D.JBI) === n(D.JBI_IDX)],
  ['JBI_EXTRA 与 JBI_EXTRA_IDX 键数一致', n(D.JBI_EXTRA) === D.JBI_EXTRA_IDX.length],
  ['JBI 键集 == JBI_IDX 键集', JSON.stringify(Object.keys(D.JBI).sort()) === JSON.stringify(Object.keys(D.JBI_IDX).sort())],
  ['BENCAO 键集 == HERBS 名集', JSON.stringify(Object.keys(D.BENCAO).sort()) === JSON.stringify(D.HERBS.map(h => h[0]).sort())],
  ['ALIAS 键集 == HERBS 名集', JSON.stringify(Object.keys(D.ALIAS).sort()) === JSON.stringify(D.HERBS.map(h => h[0]).sort())],
  ['BENCAO_IDX 与 BENCAO 键集一致', JSON.stringify(Object.keys(D.BENCAO_IDX)) === JSON.stringify(Object.keys(D.BENCAO))],
  ['KZ_IDX 与 KZ 键集一致', JSON.stringify(Object.keys(D.KZ_IDX)) === JSON.stringify(Object.keys(D.KZ))],
  ['FUFANG_IDX 与 FUFANG 键集一致', JSON.stringify(D.FUFANG_IDX) === JSON.stringify(Object.keys(D.FUFANG))],
  ['BEIBAO_IDX 与 BEIBAO 键集一致', JSON.stringify(Object.keys(D.BEIBAO_IDX)) === JSON.stringify(Object.keys(D.BEIBAO))],
];
// 索引与正文键集必须同序（渲染期靠 JBI_IDX 同步判定"鉴别"按钮显隐）
inv.push(['JBI 与 JBI_IDX 键顺序一致', JSON.stringify(Object.keys(D.JBI)) === JSON.stringify(Object.keys(D.JBI_IDX))]);
// 配伍禁忌与妊娠禁忌一致性检查
const byName = Object.fromEntries(D.HERBS.map(h => [h[0], h]));
const fSet = new Set(D.TABOOS.pregnancy.forbidden);
const cSet = new Set(D.TABOOS.pregnancy.caution);
const pregBad = D.HERBS.filter(h => (fSet.has(h[0]) && h[9].pregnancy !== 'forbidden') || (cSet.has(h[0]) && h[9].pregnancy !== 'caution')).map(h => h[0]);
const invBad = [];
for (const h of D.HERBS) {
  for (const x of (h[9].eighteenInverse || [])) {
    if (byName[x] && !(byName[x][9].eighteenInverse || []).includes(h[0]) && h[0] !== '炙甘草' && h[0] !== '红参须') {
      invBad.push(`${h[0]}->${x}`);
    }
  }
}
inv.push(['妊娠禁忌 HERBS 与 TABOOS 一致', pregBad.length === 0]);
inv.push(['十八反库内药材双向对称', invBad.length === 0]);
for (const [label, pass] of inv) pass ? ok(label) : bad(label);

// 药名不得含会破坏内联 onclick / data-n 的字符
const NAMES = [...D.HERBS.map(h => h[0]), ...Object.keys(D.KZ), ...Object.keys(D.BEIBAO),
               ...Object.keys(D.FUFANG), ...D.JBI_EXTRA_IDX];
const dirty = NAMES.filter(x => /['"<>&\\]/.test(x));
dirty.length ? bad(`药名含危险字符: ${dirty.slice(0, 5).join('、')}`) : ok(`${NAMES.length} 个药名无引号/尖括号/反斜杠`);

// ---------- 汇总 ----------
console.log('');
if (failed) { console.log(`自检未通过：${failed} 项有问题。`); process.exit(1); }
console.log('自检通过。');
