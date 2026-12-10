# 中药学习宝典

纯前端、零依赖的中药学习工具（手机 + 桌面双端），含中药速记、经方、配伍禁忌、拓展典籍药、中药鉴别、针灸穴位、背诵、脉诊速记、时辰节气宜忌、危急推断等模块。双击 HTML 即可运行。

- 仓库：https://github.com/chenzhanyi/zhongyao-xuexi-baodian
- 部署：Cloudflare Worker 托管，**push 到 `main` 即自动部署**（GitHub Pages 未开启）
- 推代码如直连超时，走本机代理：`https_proxy=http://127.0.0.1:7897 git push origin main`
  （若报 `HTTP2 framing layer` / `Empty reply from server`，加 `-c http.version=HTTP/1.1`）
- 最后更新：2026-12-10

**改完代码或数据，先跑一次 `node check_all.js`**（见第七节）。

---

## 一、文件结构

| 文件 | 说明 |
|---|---|
| `index.html` | 入口选择页（手机版 / 桌面版 / 纲目阅读版）；PWA standalone 启动时直接跳手机版 |
| `中药学习宝典.html` | **手机版主程序**（单文件，内联全部 JS/CSS） |
| `web.html` | **桌面版**（侧栏布局，纯浏览，无背诵/收藏） |
| `本草纲目-阅读版.html` | 《本草纲目》全文独立阅读版（5.7MB，未纳入数据校对） |
| `tcm-data.js` | 核心数据：305 味 `HERBS`、20 首 `FORMULAS`、禁忌 `TABOOS`、分类 `CATEGORIES`、沈常用 `SHEN_COMMON`(139)、别名 `ALIAS`（两版共享） |
| `bencao.js` | `BENCAO`：主库 305 味的本草详注（`sn` 神农本草经 / `gm.{w 气味,z 主治,m,p,j,s}`） |
| `benbei.js` | `BEIBAO`：本草备要原文 478 条 `{o:原书药名, c:原文, g:分类}` |
| `fufang_bencao.js` | `FUFANG`：本草纲目附方 518 条（值 = 附方正文字符串） |
| `kuozhan.js` | `KZ`：拓展典籍药 601 条 `{o:[原书药名], src:[来源], d:详注}`（纲目=附方、备要=正文，按需懒加载） |
| `data_idx.js` | `BENCAO_IDX` / `KZ_IDX` / `FUFANG_IDX` / `BEIBAO_IDX`：轻量同步索引（~9KB br），供首屏计数/按钮/搜索即时渲染 |
| `jianbie_idx.js` | `JBI_IDX`(358 味有鉴别) + `JBI_EXTRA_IDX`(637 味附加药名)。纯索引，体积小，两版**同步加载** |
| `jianbie.js` | `JBI`：站点已有药（教材+拓展典籍）的鉴别全文 358 条（320KB，**首次点「鉴别」时懒加载**） |
| `jianbie_extra.js` | `JBI_EXTRA`：站点未收药材 637 条 `{a别名,s性味,f功效,y用法,d鉴别}`（632KB，展开附加分类卡时懒加载） |
| `xuewei/xuewei.js` | `XUEWEI`：十四经 358 穴（355 有体表图）`{n,m,py,src,img,cap,dw,jp,zz,cz,pw,bz}` |
| `gen_data.py` | 数据校对生成器：从源文本重新抽取 kuozhan/fufang/benbei 内容 |
| `gen_jianbie.py` | 鉴别数据生成器：从开源数据集抽取 jianbie_idx / jianbie / jianbie_extra |
| `audit_collation.py` | 校对审计：把上面 4 个数据文件与源文本逐段比对（kuozhan 602/602、fufang 518/518、benbei 478/478 全 OK；bencao 的 `gm` 是人工策展摘要，不参与逐字比对） |
| `check_all.js` | **一键自检**：语法 + 两版一致性 + 数据残留 + 索引一致性（详见第七节） |
| `fix_bencao.py`、`parse_shennong.py` | 一次性脚本（bencao 修复、神农解析），留档，不参与运行时 |
| `018-本草备要.txt`、`本草典籍参考/` | 源文本语料（纲目分卷 66 个 txt、备要、神农本草经），仅作参考与再生成用，**不进运行时** |
| `第一批/第二批/第三批中药*.xls`、`中药三批合并去重表.xlsx` | 采购原始数据（含单价），被 `.gitignore` 排除，不进仓库 |

站点药品总数 **1543 味** = 教材 305 + 拓展典籍药 601 + 文献附加药 637（三者互不重名）。

## 二、脚本加载顺序（关键约定）

手机版与桌面版首屏仅同步加载 4 个轻量文件（约 70KB Brotli），其余大库按需懒加载：

```
aliases.js → tcm-data.js → jianbie_idx.js → data_idx.js          （首屏同步加载）
→ bencao.js                                                       （首屏空闲预热 / 点击本草懒加载）
→ kuozhan.js / fufang_bencao.js / benbei.js / xuewei/xuewei.js    （展开/切页/点击时按需懒加载）
→ jianbie.js / jianbie_extra.js                                   （点击鉴别/展开附加分类时懒加载）
```

`tcm-data.js` 的 `HERBS/FORMULAS` 用 `const` 声明且 UI 立即使用，**必须最后加载**（TDZ 陷阱）；改顺序会导致白屏。

**同类 TDZ 陷阱不止这一处**：任何被启动期代码引用的 `const`/`let` 都不能声明在使用点之后。`let store = loadStore()` 就跑在最前面，所以 `loadStore()` 依赖的东西必须建在函数内部而非模块级——2026-09 修 bug 时踩过一次（`const STORE_DEFAULT` 写在 `loadStore()` 调用之后，整页白屏），`node --check` 查不出，只有真跑才暴露。

## 三、显示层约定

- 数据内换行用 `\n`；`.ben-note`、`.ffbody`、`.xw-field .v` 等正文容器已加 `white-space:pre-line`。**新加正文容器记得补**，否则换行会被压成空格（`.ffbody` 就漏过一次）
- 所有数据注入 `innerHTML` 的位置必须经 `esc()` 转义（两个 HTML 都内置 `esc()`；web 另有 `htmlAttr()` 用于属性）。手机版纲目附方页签曾直接拼 `FUFANG[k]` 未转义
- 折叠面板统一用 `toggleCat(this)`（.cat-card > .cat-head + .cat-body 结构）：打开时 `max-height:none` 动态高度，收起动画归零——**不要**恢复写死 max-height 的做法（曾因此截断 604 条典籍药列表）
- 长列表分批渲染 + 「加载更多」按钮，**不要硬 `slice` 截断**：手机版 `kzLoadMore`（拓展典籍药，每批 60）、`jbExtraLoadMore`（文献附加药，每批 60）、`ffLoadMore`（纲目附方，首批 400）。桌面版一次性渲染但上限须覆盖全量——纲目附方与备要 600、拓展典籍药与文献附加药 1200

## 四、功能地图

### 手机版（中药学习宝典.html）

- **四页签**：中药 / 经方 / 禁忌 / 我的（`switchPage(page)`，页面 `#page-*`；`pulse`/`time`/`crisis`/`xuewei` 四个子页的导航高亮映射到"我的"）
- **搜索**：`doSearch()` 写入 `#srContent`，覆盖 7 个数据源——教材药 HERBS、经方 FORMULAS、禁忌 TABOOS、拓展典籍药 KZ（含正文）、文献附加药 JBI_EXTRA_IDX、**本草纲目附方 FUFANG**、**本草备要 BEIBAO**（后两者按药名索引，不检索正文）。每类最多列 20 条，其余给"还有 N 味"提示
- **中药页**：顶部古今药名差异警示框（马钱子/番木鳖）；分类手风琴 `#catList`；沈常用筛选（开启时只显示 139 味，拓展典籍药与文献附加药两张卡一并隐藏）；本草详注弹窗 `benModal`（`openBencao`/`bencaoHTML` 拼神农+纲目+附方+相关经方+备要）；「🔍 鉴别」按钮
- **拓展典籍药**：`renderHerbs()` 内按 `kzList` 分批渲染，每批 60 条由 `kzLoadMore()` 追加
- **其他文献附加分类**：`ensureJbExtra()` 展开时懒加载 `jianbie_extra.js`，`jbExtraLoadMore()` 每批 60 条
- **经方页**：经典经方 / 纲目附方 / 本草备要 三页签（`fMode`）
- **背诵**：`openRecite`/`buildReciteItems`/`renderReciteCard`，localStorage 记录收藏/已掌握/连续天数（连续天数按**本地日历日**计算，不是 UTC）
- **回到顶部浮球**：`#toTopBall`（滚动 >300px 显示，`toTop()`）

### 桌面版（web.html）

侧栏分类 + 卡片网格。中药/经方/禁忌三个模块 + 四个学习工具（脉诊/穴位/时辰/危急）。搜索框 `#q` 覆盖当前模块；选中分类后关键词仍生效，拓展典籍药与文献附加药的命中照常展示。

### 学习工具（两版都有，手机版入口在"我的 → 学习工具"）

- **脉诊速记**：见下节
- **时辰节气 · 宜忌**：`TM_SHICHEN` 十二时辰当令经络 + 人神部位；二十四节气按太阳黄经实时推算（`tmSolarLongitude`）；《千金》八节经络禁忌与四季末十八日；陈族用四个固定禁推拿时段
- **危急推断**：内经五行传变，日干支（1900-01-01 锚定甲戌日）+ 五行时，推"死于所不胜"
- **针灸穴位**：十四经 358 穴，按经分组 / 搜穴名拼音主治，体表图走 `img.9yzs.cn` 图床，点击放大

## 五、脉诊速记模块

页面 `#page-pulse`（桌面版 `renderWebPulse`），核心数据结构与函数：

- `PULSE_PARTS` 六部（左寸心/左关肝/左尺肾/右寸肺/右关脾/右尺命门）× `PULSE_LAYERS` 三层（浮/中/沉）
- **每层选脉**：弹出底部面板 `#pulsePickPanel`
  - `PULSE_BASE` 17 个基础脉 chip（可多选组合成相兼脉，如弦+滑）
  - `PULSE_COMP` 10 个复合脉 chip（点选**自动勾选** `compBases` 基础脉并带出 `compForce` 力度，如洪→浮+大+有力）；
    **取消复合脉时会一并撤销它带出的基础脉与力度**（仍被其它复合脉覆盖的保留），否则会残留成"浮、大（有力）"写进报告
  - `PULSE_FORCES` 力度三 chip（有力/中等/无力，单选互斥）
- **十问歌**：`WEN_ITEMS`（8 组 chips，头身带引经药注释、胸腹带痞满注释）+ `WEN_ITEMS_EXT`（妇女·月经/带下/胎产、小儿·惊风/积食/疫苗，两组为折叠卡）；`WEN_TEXT`（旧病/起因）+ `WEN_TEXT_EXT`（孕产史/小儿发育文本）；"对象"（男/女/小儿，联动展开妇女/小儿折叠组）与"年龄"（儿童<14/青少年14-18/成年18-59/老年≥60，选儿童或青少年附剂量折算提示）、"左右脉力"
- **报告**：`genPulseReport()` 生成 `pulseReportText`——六部（未记录层不显示）+ 对象/年龄/左右脉力 + `—— 十问 ——` + 备注 + 免责声明；`copyPulseReport()` 一键复制
- **复位**：`resetPulseAll()` 清空全部（含十问、对象、年龄、脉力、本地存储）
- 选脉/力度/十问均即时写入 localStorage（key 见下节）

## 六、localStorage Key 清单

| Key | 内容 |
|---|---|
| `tcm_learning_progress` | 学习进度（收藏/已掌握/设置/连续天数，`STORE_KEY`）。**仅手机版使用**，桌面版无背诵功能 |
| `tcm_pulse_sel` | 六部×三层选脉，`{部:{层:[脉名,...]}}`（数组，支持相兼脉） |
| `tcm_pulse_force` | 每层力度 `{部:{层:'有力'}}` |
| `tcm_pulse_note` | 脉诊备注 |
| `tcm_pulse_side` | 左右脉力（左手强/右手强/两手相当） |
| `tcm_wen_sel` | 十问 chips 选择 `{组:[选项,...]}` |
| `tcm_wen_text` | 旧病/起因/孕产史/小儿发育文本 |
| `tcm_wen_person` | 对象（男/女/小儿） |
| `tcm_wen_age` | 年龄（儿童/青少年/成年/老年） |

除 `tcm_learning_progress` 外均为**两版共用**——手机版记的脉诊报告，桌面版打开能看到，反之亦然。改动任一侧的存储形状必须同步另一侧。

## 七、自检与数据校对工具

### 一键自检（改完代码/数据必跑）

```bash
node check_all.js        # 全部通过退出码 0，有问题退出码 1（可直接用于 CI）
```

五项检查：

1. 10 个数据 JS 的语法
2. 3 个 HTML 的内联脚本语法（不用再手工贴到控制台验证）
3. **两版共用常量与 localStorage key 一致性**——手机版与桌面版各自维护一份约 500 行重复常量（十二时辰、五行、28 脉、十问歌…）并共用同一批存储键，改一侧忘另一侧不会报任何错，只会让两端记录对不上，故逐条比对
4. **数据残留扫描**——HTML 标签（`</span>` 等）与具名实体（`&mu;` 等），这两类都是源文数字化的产物，曾漏进数据并以字面量显示在页面上
5. 条数与索引一致性（`JBI`↔`JBI_IDX`、`BENCAO`/`ALIAS` 键集 == `HERBS` 名集、药名不含引号尖括号等）

### 数据校对（重抽数据后）

```bash
python3 gen_data.py                # dry-run，只报告会改哪些条目（强烈建议先跑）
python3 gen_data.py --apply        # 写出 kuozhan.js / fufang_bencao.js / benbei.js
python3 gen_jianbie.py             # 重新生成 jianbie_idx.js / jianbie.js / jianbie_extra.js
python3 audit_collation.py         # 与源文本逐段比对（可加 kz|bencao|fufang|benbei 只跑一个）
```

- 源文本格式（两种标记并存，`load_gangmu()` 自动识别）：
  - 格式 A（如草之一）：`== 药名 ==` 为条目、`=== 節名 ===` 为小节
  - 格式 B（如草之二）：`== 卷标题 ==`、`=== 药名 ===` 为条目、【節名】为小节
  - 备要：`<篇名>X` + `内容：Y` 分条；`\x…\x` 为异名标记；硬换行为折行
- `gen_data.py`：`clean_text()` 流水线 = 源文补缺（`FIX_TXT`，繁体阶段）→ wiki 标记清洗 → **具名实体解码** → **孤立 HTML 标签清除** → 异名转（…）→ 段落/硬换行还原 → OpenCC 繁转简 + `VARIANT_PAIRS` 补充映射；`gangmu_fufang()` 抽取条内全部【附方】段
- Python 依赖：`opencc-python-reimplemented`（仅工具用，网页零依赖）

> **踩过的坑：审计工具与生成器共用盲区**
> `audit_collation.py` 的 `norm()` 一度与 `clean_text()` 一样没有 HTML 标签规则。数据侧和源文侧**都带** `</span>`，相似度比对照样通过——所以"602/602、518/518 全 OK"完全掩盖了 5 处 `</span>` 残留。
> **`audit_collation.py` 验证的是"数据与源文一致"，不是"数据干净"**。给 `clean_text()` 加清洗规则时，`norm()` 必须同步加同样规则，否则要么两边一起脏（查不出），要么数据侧干净了反而被误判为不一致。

### 已知遗留

- `本草典籍参考/` 源 txt 本身仍有零星数字化缺字（抽取时由 `FIX_TXT` 修正，源文件未回写）
- `本草纲目-阅读版.html` 未纳入校对
- `bencao.js` 的 `gm` 字段是人工策展的现代摘要（非原文），故不参与 `audit_collation.py` 逐字比对
- 穴位缺体表图 3 个：鱼际、足三里、囟会

## 八、开发注意事项

- 数据文件都是纯数据（`const XXX = {...};`），无辅助函数；工具函数在各自 HTML 内联脚本里
- 手机版页面都放在 `.app` 容器**内部**（曾有把 page 插到容器外导致整屏留白的事故）
- 弹层（`benModal`/`ffModal`/`xwModal`/`zoomBox`）打开时调 `scrollLock()` 锁定背景滚动；安卓 App 另需 `NativeBridge.setOverlayOpen(true)` 禁下拉刷新，否则 WebView 会拦截弹层内滑动
- 改完建议跑：`node check_all.js` → `python3 audit_collation.py`（如重抽了数据）
- 提交信息用中文描述；仓库历史均以功能为单位小步提交
