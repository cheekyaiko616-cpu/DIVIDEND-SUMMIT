// node tools/test_model.js  計算の単体試験（架空のデータ）。core の全ファイルを index.html の読み込み順に読む
const fs = require("fs"), vm = require("vm"), path = require("path");
const ctx = vm.createContext({ console, TextDecoder, TextEncoder });
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
[...html.matchAll(/<script src="(js\/core\/[^"]+)"/g)].forEach((m) => vm.runInContext(fs.readFileSync(path.join(__dirname, "..", m[1]), "utf8"), ctx));
let fail = 0;
const t = (name, code, want) => { const got = vm.runInContext(code, ctx); const ok = JSON.stringify(got) === JSON.stringify(want); if (!ok) { fail++; console.log("NG", name, got, "期待", want); } else console.log("OK", name); };
const S = `(()=>{const s=DEFAULT_STATE();s.holdings=[
 {id:"a",name:"A",type:"stock",account:"nisa_growth",shares:200,cost:600000,dps:100,benefit:5000,threshold:200,months:[6,12]},
 {id:"b",name:"B",type:"stock",account:"specific",shares:100,cost:340000,dps:145,benefit:0,threshold:0,months:[4,10]},
 {id:"c",name:"C",type:"index",account:"nisa_tsumitate",shares:1,cost:480000,dps:0,benefit:0,threshold:0,months:[]}];return s;})()`;
t("年間手取り(NISA非課税+特定)", `Math.round(annualTotal(${S}))`, Math.round(20000 + 14500 * 0.79685));
t("NISA課税設定", `(()=>{const s=${S};s.goal.nisaTaxFree=false;return Math.round(annualTotal(s))})()`, Math.round(20000 * 0.79685 + 14500 * 0.79685));
t("優待を合算", `(()=>{const s=${S};s.goal.benefit=true;return Math.round(annualTotal(s))})()`, Math.round(20000 + 14500 * 0.79685 + 5000));
t("優待の合計（条件を満たす分）", `benefitTotal(${S})`, 5000);
t("優待の合計：必要株数に届かなければ0", `(()=>{const s=${S};s.holdings[0].shares=100;return benefitTotal(s)})()`, 0);
t("配当除外：年間配当から外れる", `(()=>{const s=${S};s.holdings[0].nodiv=true;return Math.round(annualTotal(s))})()`, Math.round(14500 * 0.79685));
t("配当除外：優待も外れる", `(()=>{const s=${S};s.goal.benefit=true;s.holdings[0].nodiv=true;return [benefitTotal(s), Math.round(annualTotal(s))]})()`, [0, Math.round(14500 * 0.79685)]);
t("配当除外：分析の対象（filterList）から外れる", `(()=>{const s=${S};s.holdings[0].nodiv=true;return filterList(s,"all").map((h)=>h.id)})()`, ["b", "c"]);
t("更新日：15日以降はその月の15日", `updateDay("2026-12-15")`, "2026-12-15");
t("更新日：14日までは前の月の15日", `updateDay("2026-12-14")`, "2026-11-15");
t("更新日：年をまたぐ", `updateDay("2026-01-03")`, "2025-12-15");
t("優先度：既定は中・不正な値は中に直る", `[cleanHolding({}).prio, cleanHolding({prio:1}).prio, cleanHolding({prio:3}).prio, cleanHolding({prio:9}).prio]`, [2, 1, 3, 2]);
t("単価：古い形（合計額）から取得単価・現在値に直る", `(()=>{const h=cleanHolding({shares:10,cost:1000,value:1200});return [h.avg,h.price,h.cost,h.value]})()`, [100, 120, 1000, 1200]);
t("単価：投信は1万口あたり（取得額÷口数×1万）", `(()=>{const h=cleanHolding({type:"index",shares:480000,cost:480000,value:576000});return [h.avg,h.price,h.cost,h.value]})()`, [10000, 12000, 480000, 576000]);
t("単価：保有数を変えると取得額・評価額・損益が単価の通りに変わる", `(()=>{const h=cleanHolding({shares:10,avg:100,price:120});h.shares=20;syncTotals(h);return [h.cost,h.value,h.value-h.cost]})()`, [2000, 2400, 400]);
t("単価：現在値が空なら評価額は0（未入力）", `(()=>{const h=cleanHolding({shares:10,avg:100});return [h.value,holdingValue(h)]})()`, [0, 1000]);
t("単価：買い増しの記録で平均の取得単価に直る", `(()=>{const s=DEFAULT_STATE();s.holdings=[cleanHolding({id:"a",shares:10,avg:100,price:120})];applyLog(s,{hid:"a",amount:2000,shares:10},1);const h=s.holdings[0];return [h.shares,h.avg,h.cost,h.value]})()`, [20, 150, 3000, 2400]);
t("単価：記録を取り消すと元の単価に戻る", `(()=>{const s=DEFAULT_STATE();s.holdings=[cleanHolding({id:"a",shares:10,avg:100,price:120})];const l={hid:"a",amount:2000,shares:10};applyLog(s,l,1);applyLog(s,l,-1);const h=s.holdings[0];return [h.shares,h.avg,h.cost]})()`, [10, 100, 1000]);
t("単価：保存の点検をもう一度通しても同じ", `(()=>{const h=cleanHolding({shares:7,cost:1000,value:1300});return JSON.stringify(cleanHolding(h))===JSON.stringify(h)})()`, true);
t("配当除外：保存の点検で残る・既定は含める", `(()=>{const s=${S};s.holdings[0].nodiv=true;const r=sanitize(JSON.parse(JSON.stringify(s)));return [r.holdings[0].nodiv, r.holdings[1].nodiv]})()`, [true, false]);
t("1年前の配当：その後の買付分を引く", `(()=>{const s=${S};s.logs=[{id:"l1",month:addMonths(monthStr(),-2),hid:"b",amount:100000,shares:50}];return Math.round(annualAt(s,addMonths(monthStr(),-12)))})()`, Math.round(20000 + 14500 * 0.79685 - 50 * 145 * 0.79685));
t("達成率", `Math.round(progress(${S})*10)/10`, Math.round((20000 + 14500 * 0.79685) / 120000 * 1000) / 10);
t("次の合目は3合目", `nextMilestone(${S}).n`, 3);
t("NISA使用額", `nisaUsed(${S}).total`, 1080000);
t("コア比率", `Math.round(coreRatio(${S}).corePct)`, 34);
t("月別カレンダー6月", `Math.round(monthlyOf(${S}.holdings,${S}.goal,true)[5])`, 10000);
t("記録の反映と取消", `(()=>{const s=${S};const l={hid:"a",amount:30000,shares:10};applyLog(s,l,1);const a=s.holdings[0].shares;applyLog(s,l,-1);return [a,s.holdings[0].shares,s.holdings[0].cost]})()`, [210, 200, 600000]);
t("今月の登山", `(()=>{const s=${S};s.logs=[{month:"2026-11",hid:"a",shares:10,amount:30000}];return Math.round(monthClimb(s,"2026-11").yen)})()`, 1000);
t("到達予測は数値", `typeof forecastMonths(${S})`, "number");
t("株がなければ予測不可", `(()=>{const s=DEFAULT_STATE();return forecastMonths(s)})()`, null);
t("到達済みは0", `(()=>{const s=${S};s.goal.monthly=100;return forecastMonths(s)})()`, 0);
t("月の加算", `addMonths("2026-11",3)`, "2027-02");
t("壊れたデータの復元", `sanitize({holdings:[{name:"x",account:"zzz",shares:"-5"}],goal:null}).holdings[0].account`, "nisa_growth");

const L = `(()=>{const s=${S};s.holdings[0].market="jp";s.holdings[0].sector="銀行";s.holdings[0].value=700000;s.holdings[1].market="us";s.holdings[1].sector="住宅";s.holdings[2].market="fund";return s})()`;
t("市場の絞り込み", `filterList(${L},"us").length`, 1);
t("税引前の年間配当", `summary(${L}.holdings,${L}.goal,"cost",false).annual`, 34500);
t("年利(評価額基準)", `Math.round(summary(${L}.holdings,${L}.goal,"value",true).yieldPct*100)/100`, Math.round((20000 + 14500 * 0.79685) / (700000 + 340000 + 480000) * 10000) / 100);
t("評価額が空なら取得額", `holdingValue(${L}.holdings[1])`, 340000);
t("カテゴリ別の分け方", `distribution(${L}.holdings,${L}.goal,"cat","cost",true).map(x=>x.label)`, ["日本", "米国"]);
t("投信だけの絞り込みでも、円チャートに銘柄が出る（評価額の割合）", `distribution(filterList(${L},"fund"),${L}.goal,"name","value",true).map(x=>x.label)`, ["C"]);
t("投信だけの絞り込み：カテゴリも出る", `distribution(filterList(${L},"fund"),${L}.goal,"cat","cost",true).map(x=>x.label)`, ["投信"]);
t("利回り帯に投信(0%)を含む", `distribution(${L}.holdings,${L}.goal,"yield","cost",true).map(x=>x.label)[0]`, "0.0〜0.5%");
t("ツリーマップの面積合計", `Math.round(treemap(distribution(${L}.holdings,${L}.goal,"name","cost",true),0,0,320,260,true).reduce((a,r)=>a+r.w*r.h,0))`, 320 * 260);
t("過去の配当の逆算", `(()=>{const s=${S};s.logs=[{month:"2026-11",hid:"a",shares:10,amount:30000}];return [Math.round(annualAt(s,"2026-10")),Math.round(annualAt(s,"2026-11"))]})()`, [Math.round(20000 + 14500 * 0.79685 - 1000), Math.round(20000 + 14500 * 0.79685)]);
t("計画線の途中", `(()=>{const s=${S};s.goal.start="2026-01";s.goal.deadline="2027-12";s.logs=[{month:"2026-01",hid:"a",shares:0,amount:0}];const a0=annualAt(s,"2025-12"),T=targetAnnual(s);return Math.abs(planAt(s,"2026-12")-(a0+(T-a0)*12/24))<1})()`, true);
t("達成月なしは計画なし", `planAt(${S},"2026-11")`, null);
t("到達点は10個・10%刻み", `MILESTONES.map(m=>m.p).join()`, "10,20,30,40,50,60,70,80,90,100");
t("到達点の金額は目標から自動", `(()=>{const s=${S};s.goal.monthly=20000;return milestoneTable(s).map(r=>Math.round(r.annual))[2]})()`, 72000);
t("達成済みの到達点に月が入る", `(()=>{const s=${S};s.goal.monthly=10000;s.goal.start="2026-01";s.logs=[];const r=milestoneTable(s);return [r.filter(x=>x.done).length>0,r.filter(x=>x.done).every(x=>/^\\d{4}-\\d{2}$/.test(x.reached))]})()`, [true, true]);
t("未達の到達点に予測の月", `(()=>{const s=${S};const r=milestoneTable(s).filter(x=>!x.done);return r.length>0&&r.every(x=>/^\\d{4}-\\d{2}$/.test(x.eta))})()`, true);

// ===== SBI証券CSVの取り込み =====
const csvU = JSON.stringify(fs.readFileSync(path.join(__dirname, "sample_sbi.csv"), "utf8"));
const csvB = [...fs.readFileSync(path.join(__dirname, "sample_sbi_sjis.csv"))];
t("CSV：10銘柄を読む（合計の行は除く）", `parseSbiCsv(${csvU}).rows.length`, 10);
t("CSV：株の中身（コード・名前の全角を直す・取得額・評価額）", `(()=>{const r=parseSbiCsv(${csvU}).rows[1];return [r.ticker,r.name,r.shares,r.cost,r.value,r.account,r.market,r.type]})()`, ["8593", "三菱HCキャピタル", 100, 129200, 129100, "nisa_growth", "jp", "stock"]);
t("CSV：小数の評価額は丸める", `parseSbiCsv(${csvU}).rows[2].value`, 878);
t("CSV：投信は「口」を外し、種類=インデックス・市場=投信", `(()=>{const r=parseSbiCsv(${csvU}).rows[6];return [r.name,r.shares,r.type,r.market,r.ticker,r.cost,r.value]})()`, ["eMAXIS Slim 全世界株式(オール・カントリー)", 11221, "index", "fund", "", 42800, 39878]);
t("CSV：つみたて枠の区分", `parseSbiCsv(${csvU}).rows[9].account`, "nisa_tsumitate");
t("CSV：警告なし", `parseSbiCsv(${csvU}).warnings.length`, 0);
t("CSV：Shift_JISでも同じ結果", `JSON.stringify(parseSbiCsv(decodeCsv(new Uint8Array(${JSON.stringify(csvB)}))).rows)===JSON.stringify(parseSbiCsv(${csvU}).rows)`, true);
t("CSV：UTF-8（BOMつき）も読む", `parseSbiCsv(decodeCsv(new TextEncoder().encode("\uFEFF"+${csvU}))).rows.length`, 10);
t("CSV：関係ないファイルはエラー", `parseSbiCsv("a,b\\n1,2").error`, "保有証券の表が見つかりません");
t("CSV：空のファイルはエラー", `parseSbiCsv("").rows.length`, 0);
t("CSV：知らない表は飛ばして注意を出す", `parseSbiCsv("債券（特定預り）\\n銘柄名称,保有株数\\nx,1\\n").warnings[0]`, "読めない表を飛ばしました：債券(特定預り)");
t("CSV：知らない口座は特定口座＋注意", `(()=>{const r=parseSbiCsv("株式（一般預り）\\n銘柄コード,銘柄名称,保有株数,取得金額,評価額\\n1111,テスト,1,100,200\\n");return [r.rows[0].account,r.warnings.length]})()`, ["specific", 1]);
t("CSV：引用符つきのカンマ入り数値", `parseSbiCsv('株式（特定預り）\\n銘柄コード,銘柄名称,保有株数,取得金額,評価額\\n1111,"テスト,社",1000,"1,200","1,300"\\n').rows[0].cost`, 1200);
t("CSV：列が足りない行は飛ばして注意", `(()=>{const r=parseSbiCsv("株式（特定預り）\\n銘柄コード,銘柄名称,保有株数\\n1111,テスト,1\\n");return [r.rows.length,r.warnings.length]})()`, [0, 1]);
const PL = `(()=>{const s=${S};s.holdings[0].ticker="8316";s.holdings[0].account="nisa_growth";s.holdings[0].name="三井住友";s.holdings[0].months=[6];return s})()`;
t("取り込み：コード＋口座で照合（更新1・新規9）", `(()=>{const s=${PL};const p=planImport(s,parseSbiCsv(${csvU}).rows);return [p.updated,p.added]})()`, [1, 9]);
t("取り込み：更新は数・取得額・評価額だけ（配当・配当月は残る）", `(()=>{const s=${PL};applyImport(s,planImport(s,parseSbiCsv(${csvU}).rows));const h=s.holdings[0];return [h.shares,h.cost,h.value,h.dps,h.months.join()]})()`, [4, 11744, 11964, 100, "6"]);
t("取り込み：新規の株は配当0・投信はインデックス", `(()=>{const s=DEFAULT_STATE();applyImport(s,planImport(s,parseSbiCsv(${csvU}).rows));return [s.holdings.length,s.holdings.filter(h=>h.type==="stock").every(h=>h.dps===0),s.holdings.filter(h=>h.type==="index").length]})()`, [10, true, 4]);
t("取り込み：2回続けても増えない（同じ銘柄は更新）", `(()=>{const s=DEFAULT_STATE();applyImport(s,planImport(s,parseSbiCsv(${csvU}).rows));applyImport(s,planImport(s,parseSbiCsv(${csvU}).rows));return s.holdings.length})()`, 10);
t("取り込み：名前の違う手入力の投信は照合しない（重複させず新規扱い）", `(()=>{const s=${PL};const p=planImport(s,parseSbiCsv(${csvU}).rows);return p.items.filter(x=>x.row.type==="index"&&x.match).length})()`, 0);
t("取り込み：上限200件を超えない", `(()=>{const s=DEFAULT_STATE();for(let i=0;i<199;i++)s.holdings.push(cleanHolding({name:"n"+i}));const over=applyImport(s,planImport(s,parseSbiCsv(${csvU}).rows));return [s.holdings.length,over]})()`, [200, 9]);


// ===== 配当の月・売却済み・評価額の古さ =====
t("今月と来月の配当（月は1〜12・多い順）", `dueOf(${S}.holdings,${S}.goal,6).map(x=>[x.h.id,Math.round(x.amt)])`, [["a", 10000]]);
t("配当月のない銘柄は出ない", `dueOf(${S}.holdings,${S}.goal,5).length`, 0);
t("1回あたり＝年間÷配当月の数（特定口座は税引後）", `Math.round(dueOf(${S}.holdings,${S}.goal,4)[0].amt)`, Math.round(14500 * 0.79685 / 2));
t("税引前の金額も出せる", `dueOf(${S}.holdings,${S}.goal,4,false)[0].amt`, 7250);
t("売却済み（保有0）は配当も優待も0", `(()=>{const s=${S};s.goal.benefit=true;s.holdings[0].shares=0;return divOf(s.holdings[0],s.goal,true)})()`, 0);
t("売却済みは今月の配当に出ない", `(()=>{const s=${S};s.holdings[0].shares=0;return dueOf(s.holdings,s.goal,6).length})()`, 0);
t("売却済みは絞り込みの一覧から外れる", `(()=>{const s=${L};s.holdings[0].shares=0;return filterList(s,"all").length})()`, 2);
t("評価額が古い日数（日付なし＝不明は0）", `(()=>{const h={value:1000,valueAt:""};return valueStale(h)})()`, 0);
t("評価額が空なら古さは見ない", `valueStale({value:0,valueAt:"2020-01-01"})`, 0);
t("評価額の日付つきなら日数が出る", `valueStale({value:1000,valueAt:"2020-01-01"})>1000`, true);
t("評価額の日付は壊れた値を空にする", `cleanHolding({valueAt:"abc"}).valueAt`, "");
t("今月は1〜12", `(()=>{const m=thisMon();return m>=1&&m<=12})()`, true);

// ===== 評価額の記録・前回比・推移 =====
const H0 = `(()=>{const s=DEFAULT_STATE();s.holdings=[cleanHolding({id:"a",name:"A",shares:10,cost:1000,value:1200}),cleanHolding({id:"b",name:"B",shares:5,cost:500,value:400,market:"us"})];return s})()`;
const OLD = `{d:"2020-01-01",i:{a:[1000,900],b:[500,500]}}`;
t("記録：最初の保存で1件（評価額と取得額）", `(()=>{const s=${H0};takeSnapshot(s);return [s.history.length,JSON.stringify(s.history[0].i)]})()`, [1, '{"a":[1200,1000],"b":[400,500]}']);
t("記録：評価額が空なら取得額で記録", `(()=>{const s=DEFAULT_STATE();s.holdings=[cleanHolding({id:"x",shares:1,cost:700})];takeSnapshot(s);return s.history[0].i.x})()`, [700, 700]);
t("記録：同じ中身なら増えない", `(()=>{const s=${H0};takeSnapshot(s);takeSnapshot(s);return s.history.length})()`, 1);
t("記録：別の日に変われば増える", `(()=>{const s=${H0};s.history.push(${OLD});takeSnapshot(s);return [s.history.length,s.history[1].d===todayStr()]})()`, [2, true]);
t("記録：同じ日に変われば書き換える", `(()=>{const s=${H0};takeSnapshot(s);s.holdings[0].value=1500;takeSnapshot(s);return [s.history.length,s.history[0].i.a[0]]})()`, [1, 1500]);
t("記録：別の日でも同じ中身なら増やさない", `(()=>{const s=${H0};takeSnapshot(s);s.history[0].d="2020-01-01";takeSnapshot(s);return s.history.length})()`, 1);
t("記録：売却済み（保有0）は入れない", `(()=>{const s=${H0};s.holdings[1].shares=0;takeSnapshot(s);return Object.keys(s.history[0].i)})()`, ["a"]);
t("記録：銘柄がなければ記録しない", `(()=>{const s=DEFAULT_STATE();takeSnapshot(s);return s.history.length})()`, 0);
t("記録：上限を超えたら古いものから消える", `(()=>{const s=${H0};for(let i=0;i<250;i++)s.history.push({d:"2020-01-01",i:{a:[i,i]}});takeSnapshot(s);return [s.history.length,s.history[s.history.length-1].d===todayStr()]})()`, [240, true]);
t("前回比：記録が1件ならnull", `(()=>{const s=${H0};takeSnapshot(s);return compare(s)})()`, null);
t("前回比：評価額・取得額・損益・銘柄別", `(()=>{const s=${H0};s.history.push(${OLD});takeSnapshot(s);const c=compare(s);return [c.since,c.dv,c.dc,c.dp,c.items.a.dv,c.items.b.dv,Math.round(c.dvPct*10)/10]})()`, ["2020-01-01", 100, 100, 0, 200, -100, 6.7]);
t("前回比：買い増しは評価額に出るが、損益には出ない", `(()=>{const s=DEFAULT_STATE();s.holdings=[cleanHolding({id:"a",shares:10,cost:1000,value:1200})];takeSnapshot(s);s.history[0].d="2020-01-01";s.holdings[0].value=1500;s.holdings[0].cost=1300;takeSnapshot(s);const c=compare(s);return [c.dv,c.dc,c.dp]})()`, [300, 300, 0]);
t("前回比：新しく入った銘柄は銘柄別に出さない", `(()=>{const s=${H0};s.history.push({d:"2020-01-01",i:{a:[1000,900]}});takeSnapshot(s);return Object.keys(compare(s).items)})()`, ["a"]);
t("推移：全体", `(()=>{const s=${H0};s.history.push(${OLD});takeSnapshot(s);return series(s,"all").map(p=>[p.v,p.c])})()`, [[1500, 1400], [1600, 1500]]);
t("推移：市場で絞る（米国はBだけ）", `(()=>{const s=${H0};s.history.push(${OLD});takeSnapshot(s);return series(s,"us").map(p=>[p.v,p.c])})()`, [[500, 500], [400, 500]]);
t("点検：壊れた履歴は捨て、数は整える", `(()=>{const s=sanitize({history:[{d:"x",i:{}},{d:"2020-01-01",i:{"__proto__":[1,2],"a":[1.6,"x"],"b":5,"c d":[1,1]}},null,{d:"2020-01-02"}]});return [s.history.length,Object.keys(s.history[0].i),s.history[0].i.a,({}).x]})()`, [1, ["a"], [2, 0], null].slice(0, 3).concat([undefined]));
t("点検：履歴は2回通しても同じ", `(()=>{const s=${H0};s.history.push(${OLD});takeSnapshot(s);return JSON.stringify(sanitize(JSON.parse(JSON.stringify(s)))) === JSON.stringify(s)})()`, true);
t("点検：履歴がない古い保存データも読める", `sanitize({holdings:[],goal:{}}).history.length`, 0);
t("表示：月日", `[mdStr("2026-01-05"),mdStr("2026-12-25")]`, ["1/5", "12/25"]);
t("表示：増減の符号", `[sgn(1200),sgn(-300),sgn(0),sgn(0.4),dcls(5),dcls(-5),dcls(0)]`, ["+1,200円", "−300円", "±0円", "±0円", "up", "dn", ""]);
t("取り込み：評価額の増減（今の評価額がある銘柄だけ）", `(()=>{const s=${PL};s.holdings[0].value=10000;const p=planImport(s,parseSbiCsv(${csvU}).rows);return [p.dvCount,p.dv,p.items.find(x=>x.match).dv]})()`, [1, 1964, 1964]);
t("取り込み：今の評価額が空なら増減は出さない", `(()=>{const s=${PL};s.holdings[0].value=0;const p=planImport(s,parseSbiCsv(${csvU}).rows);return [p.dvCount,p.items.find(x=>x.match).dv]})()`, [0, null]);
console.log(fail ? fail + "件失敗" : "全部成功"); process.exit(fail ? 1 : 0);
