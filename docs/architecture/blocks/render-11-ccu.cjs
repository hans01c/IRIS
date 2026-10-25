// CCU proposal: no extra product/result bank; common clock, single accumulator.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="1330" viewBox="0 0 1900 1330"><title>11 Single CCU: popcount, bit significance, signed accumulation and held DOMEM writeback</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1900" height="1330" fill="white"/><rect x="255" y="175" width="1260" height="875" fill="#e9fff2" stroke="#008000" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18,fill='#8bf2bc',stroke='#008000'){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y,k='data'){a.push(`<circle cx="${x}" cy="${y}" r="4" fill="${C[k]}"/>`);}
txt(950,36,['11 · CCU × 1 — sixteen bit products → count → significance → signed accumulation'],27,true,'middle');
txt(950,70,['One signed32 accumulator. 64 accepted updates / dot product. Bias / ReLU / requantization remain downstream.'],20,false,'middle');
txt(25,110,['Green: data   Blue: bit indices / selection   Red: control   Black: clock / events. Original CCU fill retained.'],17);
txt(275,203,['Original CCU boundary — all arithmetic combinational except ACC_REG32'],19,true);
// Popcount tree expanded by level: all four stages are connected, not pipeline registers.
box(440,265,450,65,['Level 1: 8 × 2-bit pair sums'],false,18);
box(480,375,370,65,['Level 2: 4 × 3-bit sums'],false,18);
box(520,485,290,65,['Level 3: 2 × 4-bit sums'],false,18);
box(555,595,220,65,['Level 4: count[4:0]'],false,18);
wire([[20,285],[440,285]],'data',['ci_prod_data[15:0] ← held CI DATA','Already normalized AND products'],20,239);
wire([[665,330],[665,375]],'data',['8 × 2'],700,361);
wire([[665,440],[665,485]],'data',['4 × 3'],700,470);
wire([[665,550],[665,595]],'data',['2 × 4'],700,579);
// Significance path alongside tree, then meets count below it.
box(1020,265,270,85,['4-bit p + q','shift_amt = 0…14'],false,18);
wire([[970,210],[1100,210],[1100,265]],'address',['p[2:0], q[2:0] ← AGU','Hold until mac_fire'],970,135);
box(485,725,360,95,['Zero-extend count to32 bits','Left shift by shift_amt','delta = count × 2^(p+q)'],false,18);
wire([[665,660],[665,725]],'data',['count0…16 (needs5 bits)'],790,613);
wire([[1155,350],[1155,680],[800,680],[800,725]],'address',['shift_amt[3:0]'],1040,640);
// Add/sub has accumulator feedback from below; no unconditional doubling of accumulator.
a.push('<path d="M940 720L1000 720L1095 780L1000 840L940 840L965 780Z" fill="#8bf2bc" stroke="#008000" stroke-width="2"/>');
txt(1015,785,['+ / −'],26,true,'middle');
wire([[845,770],[940,750]],'data',['delta32'],860,730);
wire([[1400,550],[1015,550],[1015,720]],'control',['ccu_sub ← controller via CI; 1 only for q7'],1025,526);
// Explicit 3-choice next-value mux.
a.push('<path d="M1170 710L1260 735L1260 895L1170 920Z" fill="#8bf2bc" stroke="#008000" stroke-width="2"/>');
txt(1215,798,['D','MUX'],19,true,'middle');
wire([[1095,780],[1170,780]],'data');
wire([[1100,720],[1170,735]],'data',['ZERO32'],1075,713);
box(1320,745,140,125,['ACC_REG','signed32','D → Q'],true,18);
wire([[1260,780],[1320,780]],'data');
wire([[1460,795],[1495,795],[1495,970],[910,970],[910,815],[940,815]],'data',['ACC feedback32'],960,956);
dot(1495,795);dot(1495,970);
wire([[1495,970],[1495,1010],[1120,1010],[1120,880],[1170,880]],'data',['Hold Q32'],1150,998);
// Handshake/control box has no added state. Outputs reach mux, controller and CI ready route.
box(270,400,200,155,['Acceptance / D control','ready = run & mac_en','                 & !acc_clear','fire = valid & ready','clear > fire > hold'],false,15);
wire([[20,445],[270,445]],'control',['ci_prod_valid, mac_en','acc_clear, TEST_SCAN, RST_N'],20,392);
wire([[370,555],[370,695],[1215,695],[1215,722]],'control',['D select ← clear / mac_fire / hold'],285,675);
wire([[270,500],[240,500],[240,610],[20,610]],'status',['ccu_prod_ready → CI / controller','mac_fire → controller / AGU'],20,644);
// Clock reaches physical clock triangle; reset/clear act through D control above.
wire([[20,1140],[1360,1140],[1360,870]],'status',['CLK → ACC register; no generated clock'],20,1125);
wire([[1495,795],[1570,795]],'data',['ccu_acc[31:0]'],1500,680);
// Existing downstream functions retain their original parent ownership/fills.
box(1570,705,305,160,['Existing CI half select','half_sel0: ACC[15:0]','half_sel1: ACC[31:16]','Capture → DATA16','→ B08 → DOMEM write'],false,18,'#d0b9f7','#7040dd');
wire([[1720,600],[1720,705]],'control',['half_sel ← controller'],1525,580);
wire([[1720,865],[1720,935]],'data',['write_word16'],1740,908);
box(1570,935,305,75,['Existing DOMEM16 × 16','rows2s / 2s+1'],false,18,'#d0b9f7','#7040dd');
txt(1520,265,['Hold ACC through both writes.','Low capture: earliest E+1,','after last update at edgeE.','Commit only after successful','physical high-word completion.'],18);
txt(1520,1060,['Final readback: DOMEM → CI → postprocess.','Old-sum → CCU continuation is deferred.','No duplicate result / product register.'],17);
box(255,1180,1225,75,['One dot: clear → 64 accepted updates → hold → low write → high write → commit','User-confirmed implementation: synthesized Verilog CCU. Custom16T full-adder layout is deferred.'],false,17);
txt(25,1305,['Sources: without_security.docx §§5–6,8; getPDF.jsp.pdf §III-B/Figs8–9 (journal1503–1504/PDF4–5); team ccu.js (older128-bit plan); blocks03/04/07/10. No RTL/EDA results claimed.'],16);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'11-ccu-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'11-ccu-v1.png')).then(()=>console.log('Rendered CCU SVG / PNG'));
