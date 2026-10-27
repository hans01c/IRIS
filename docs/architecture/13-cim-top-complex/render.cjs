// Editable CIM integration template. NOT a transistor schematic or implemented RTL.
// Edit BLOCKS for box positions/text/ports; edit WIRES for connections.
// Website geometry/owner colours are retained; security is outside the current scope.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES, 'sharp') : 'sharp');
const W = 2500, H = 2370;
const COLORS = {
  alex: ['#f8edcb', '#946b08'], irene: ['#f8e0cf', '#b85418'],
  ana: ['#d6ede0', '#1f7a54'], hans: ['#e7e0f6', '#6a4db3'],
  jiawei: ['#d8e5f6', '#2a60aa'], mix: ['#eeeeee', '#64748b']
};
const INK = '#172b3a', DATA = '#21805a', CTRL = '#2a60aa', TIMING = '#8358b4';

// A group heading is followed by signal labels. [n:0] is a bus, (1) is one wire.
// Matching bracketed net labels denote connected nets; not extra hardware blocks.
const BLOCKS = [
  {id:'weight-sram', x:110,y:350,w:370,h:340, owner:'alex', title:'Weight SRAM', sub:'32 × 16 bits · 8T · Alex', groups:[
    ['INPUTS', ['ws_wdata[15:0]  ← LOAD', 'ws_addr[4:0]  ← WS', 'ws_rd_en / ws_wr_en (1 each)', 'WS_TIMING*  ← pulse generator']],
    ['OUTPUT', ['ws_rdata[15:0] → weight driver']],
    ['STORAGE', ['row = 8·j + q; normal SRAM mode']]
  ]},
  {id:'wl-driver', x:590,y:350,w:280,h:380, owner:'irene', title:'Weight driver', sub:'16-bit hold + drive · Irene', groups:[
    ['INPUTS', ['ws_rdata[15:0]', 'wdrv_load (1)  ← WD', 'CLK (1)']],
    ['OUTPUT', ['wl_w[15:0] → DAMEM']],
    ['OPERATION', ['Rising CLK + enable:', 'capture; otherwise hold.', 'Each line drives 16 cells.']]
  ]},
  {id:'damem', x:980,y:350,w:600,h:390, owner:'irene', title:'DAMEM 16 × 16', sub:'256 × 9T cells: 6T store + 3T NAND · Irene', groups:[
    ['INPUTS', ['da_wdata[15:0] ← LOAD; wl_w[15:0]', 'DA: da_addr[3:0], da_be[1:0],', 'da_wr_en (1), da_en (1)', 'DA_TIMING*; da_pre / da_eval* only if needed']],
    ['OUTPUT', ['dout[255:0] → Group MUX; raw NAND polarity']],
    ['INSIDE THIS MACRO', ['Write decoder + BL/BLB drivers + 9T array.', 'Row k = {x[1][k], x[0][k]}; all rows compute.', 'No direct free-running clock or SRAM reset.']]
  ]},
  {id:'group-mux', x:980,y:835,w:600,h:180, owner:'mix', title:'Group MUX', sub:'128 × MUX2 · Irene + Ana', groups:[
    ['INPUTS → OUTPUT', ['dout[255:0], grp_sel (1) ← MX', '→ ccu_in[127:0] = sixteen 8-bit NAND words']]
  ]},
  {id:'ccu', x:980,y:1110,w:600,h:370, owner:'ana', title:'CCU', sub:'One adder tree + one 32-bit accumulator · Ana', groups:[
    ['INPUTS', ['ccu_in[127:0]; CLK (1), RST_N (1)', 'CC: ccu_en / ccu_first / ccu_sub / ccu_fin (1 each)', 'x_signed (1), fin_const[31:0] ← configuration', 'psum_en=0; psum_in[31:0]=0 for K=16']],
    ['OUTPUTS', ['result[31:0] → writeback; ccu_valid (1) → sequencer']],
    ['ARITHMETIC', ['16 words → 13-bit sum → A = 2A ± S → A + C', 'U8/S8 baseline: x_signed=0; C=−4080.']]
  ]},
  {id:'domem', x:980,y:1660,w:600,h:330, owner:'hans', title:'DOMEM 16 × 16', sub:'8T dual-port result storage · Hans', groups:[
    ['INPUTS', ['dm_wdata[15:0], dm_we (1), dm_waddr[3:0]', 'dm_re (1), dm_raddr[3:0] ← DM; DM_TIMING*']],
    ['OUTPUT', ['dm_rdata[15:0] → sequencer / post-processing']],
    ['PACKING', ['row = 2·(4·g + j) + h; h=0: low half, h=1: high']]
  ]},
  {id:'pulse-gen', x:110,y:1180,w:600,h:390, owner:'hans', title:'Pulse / phase generator', sub:'Memory timing support · Hans', groups:[
    ['INPUTS', ['CLK (1), RST_N (1)†', 'PG: selected read / write / compute request*', 'pg_trim[8:0]*: website delay-chain option']],
    ['OUTPUTS — TARGET-QUALIFIED*', ['WS_TIMING: PRE / SAE / WE → Weight SRAM', 'DA_TIMING: WE; optional PRE / EVAL → DAMEM', 'DM_TIMING: PRE / SAE / WE → DOMEM']],
    ['MVP IMPLEMENTATION', ['Clock-counted phases first; exact phases TBD.', 'These are control strobes, not new clocks.']]
  ]},
  {id:'result-buffer', x:110,y:1705,w:600,h:270, owner:'hans', optional:true, title:'Optional result buffer', sub:'Website improvement · 2 × 32 bits · Hans', groups:[
    ['INPUTS → OUTPUTS', ['result[31:0], ccu_valid (1), result_slot[3:0]', 'CLK / RST_N† → dm_wdata[15:0], dm_waddr[3:0],', 'dm_we (1); rb_full / rb_empty (1 each) → sequencer']],
    ['ALTERNATIVE BUILD', ['Replaces direct writeback; not enabled in this MVP.']]
  ]},
  {id:'sequencer', x:1810,y:350,w:580,h:775, owner:'jiawei', title:'Sequencer + post-processing', sub:'Existing website grouping · Jiawei', groups:[
    ['INPUTS', ['CLK / RST_N / TEST (1 each)', 'cmd_* (1 each); configuration ← SPI / CSR', 'ccu_valid (1); dm_rdata[15:0]', 'Optional: rb_full / rb_empty (1 each)']],
    ['CONTROL OUTPUTS — SEPARATE NETS', ['WS: ws_addr[4:0], ws_rd_en, ws_wr_en', 'WD: wdrv_load (1)', 'DA: da_addr[3:0], da_be[1:0], da_wr_en, da_en', 'MX: grp_sel (1)', 'CC: ccu_en, ccu_first, ccu_sub, ccu_fin', 'DM: dm_we, dm_waddr[3:0], dm_re, dm_raddr[3:0]', 'PG: selected memory operation / timing request*', 'half_sel (1)† → direct writeback selection']],
    ['RESULT / STATUS OUTPUTS', ['seq_busy / seq_done (1 each) → SPI status', 'dout[15:0], dout_valid (1) → SPI output stream†']],
    ['INTERNAL WEBSITE FUNCTIONS', ['j, q, g loops; ReLU / requant / output FIFO.', 'compute_en (1) qualifies DA / CC enables†.', 'weight_valid (1): load-complete metadata†.', 'relu_en (1), rq_mult[15:0], rq_shift[4:0],', 'out_fmt (1); ofifo_push / ofifo_full (1 each).', 'Raw INT32 first; FIFO depth / backpressure TBD.']]
  ]},
  {id:'spi', x:1810,y:1370,w:580,h:440, owner:'jiawei', title:'SPI + configuration registers', sub:'Off-chip testbench interface · Jiawei', groups:[
    ['EXTERNAL INPUTS / OUTPUTS', ['IN: SCLK / CS_N / MOSI (1 each)', 'IN: CLK / RST_N (1 each)', 'OUT: MISO / DONE (1 each)']],
    ['CORE OUTPUTS', ['cmd_* (1 each) → sequencer', 'din[15:0], din_valid (1) → LOAD channel†', 'x_signed (1), fin_const[31:0] → CCU', 'relu_en, rq_mult[15:0], rq_shift[4:0], out_fmt', 'pg_trim[8:0]* → optional pulse trim']],
    ['CORE INPUTS', ['seq_busy / seq_done (1 each); dout[15:0], dout_valid', 'Clock-domain crossing + read pacing: TBD.']]
  ]}
];

// Geometry deliberately follows site/app.js GEO: weights -> driver -> DAMEM;
// MUX, CCU, DOMEM below DAMEM; sequencer/SPI on right; pulse support bottom-left.
// Named nets WS,WD,... connect matching endpoint labels. They are not shared wires.
const WIRES = [
  {p:[[480,545],[590,545]], c:DATA, label:'16', at:[528,529]},
  {p:[[870,545],[980,545]], c:DATA, label:'16', at:[920,529]},
  {p:[[1280,740],[1280,835]], c:DATA, label:'dout[255:0]', at:[1298,784]},
  {p:[[1280,1015],[1280,1110]], c:DATA, label:'ccu_in[127:0]', at:[1298,1057]},
  {p:[[1280,1480],[1280,1510]], c:DATA, label:'result[31:0]', at:[1300,1500]},
  {p:[[1280,1625],[1280,1660]], c:DATA, label:'dm_wdata[15:0]', at:[1300,1650]},
  {p:[[1580,1850],[1740,1850],[1740,525],[1810,525]], c:DATA, label:'dm_rdata[15:0]', at:[1595,1880]},
  {p:[[1580,1385],[1700,1385],[1700,500],[1810,500]], c:CTRL, label:'ccu_valid (1)', at:[1598,1415]},
  {p:[[2130,1370],[2130,1245],[2130,1125]], c:CTRL, label:'cmd_* / configuration', at:[2148,1300]},
  {p:[[1940,1125],[1940,1280],[1940,1370]], c:DATA, label:'result stream† / status', at:[1665,1245]},
  {p:[[2390,1555],[2460,1555],[2460,255],[300,255]], c:DATA, label:'LOAD: din[15:0] + din_valid (1)†; selected writes only', at:[1130,238]},
  {p:[[300,255],[300,350]], c:DATA, label:'ws_wdata[15:0]', at:[120,305]},
  {p:[[1200,255],[1200,350]], c:DATA, label:'da_wdata[15:0]', at:[1230,305]},
  {p:[[110,1360],[70,1360],[70,625],[110,625]], c:TIMING, label:'WS_TIMING*', at:[120,1128]},
  {p:[[650,1180],[650,795],[1135,795],[1135,740]], c:TIMING, label:'DA_TIMING* (pre/eval conditional)', at:[665,780]},
  {p:[[710,1500],[825,1500],[825,2010],[1100,2010],[1100,1990]], c:TIMING, label:'DM_TIMING*', at:[110,2007]},
  {p:[[2040,2055],[2040,1810]], c:INK, label:'SCLK / CS_N / MOSI (1 each)', at:[1740,2020]},
  {p:[[2230,1810],[2230,2055]], c:INK, label:'MISO / DONE (1 each)', at:[2248,1960]},
  // Dashed alternatives: compile-time option, not simultaneous electrical drivers.
  {p:[[980,1415],[790,1415],[790,1735],[710,1735]], c:'#8993a3', dash:true},
  {p:[[710,1875],[890,1875],[890,1765],[980,1765]], c:'#8993a3', dash:true, label:'alternative only', at:[735,1905]}
];

const out=[];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function text(x,y,t,size=20,weight=400,color=INK,anchor='start') {
  out.push(`<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${esc(t)}</text>`);
}
function rect(x,y,w,h,fill,stroke='#b8c4ce',dash=false,rx=7) {
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="2"${dash?' stroke-dasharray="9 6"':''}/>`);
}
function wire(p,c=DATA,dash=false,arrow=true) {
  out.push(`<polyline points="${p.map(x=>x.join(',')).join(' ')}" fill="none" stroke="${c}" stroke-width="${c===DATA?3.5:2.4}" stroke-linejoin="round"${dash?' stroke-dasharray="8 6"':''}${arrow?` marker-end="url(#m${c.slice(1)})"`:''}/>`);
}
function tag(x,y,label,side='left') {
  const w=label.length*11+18;
  rect(x,y-18,w,27,'white',CTRL,false,3);
  text(x+9,y+2,label,18,700,CTRL);
  wire(side==='left'?[[x+w,y-5],[x+w+18,y-5]]:[[x-18,y-5],[x,y-5]],CTRL,false,false);
}
function topTag(bid, offset, label) {
  const b=BLOCKS.find(b=>b.id===bid), x=b.x+offset, w=label.length*11+18;
  rect(x,b.y-37,w,26,'white',CTRL,false,3);
  text(x+9,b.y-18,label,18,700,CTRL);
  wire([[x+w/2,b.y-11],[x+w/2,b.y]],CTRL,false,false);
}
function block(b) {
  const [fill,stroke]=COLORS[b.owner];
  rect(b.x,b.y,b.w,b.h,b.optional?'#faf8fd':fill,stroke,b.optional);
  text(b.x+18,b.y+33,b.title,27,700,stroke);
  text(b.x+18,b.y+58,b.sub,18,400,stroke);
  let y=b.y+87;
  for (const [heading,lines] of b.groups) {
    text(b.x+18,y,heading,16,700,stroke); y+=25;
    for(const line of lines) {text(b.x+18,y,line,19);y+=25;}
    y+=12;
  }
  if(y-12>b.y+b.h+8)throw Error(`${b.id}: text exceeds block (${y}, ${b.y+b.h})`);
}
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="title desc">`);
out.push('<title id="title">13 — Website-based CIM complex block diagram and interface template</title><desc id="desc">CIM-only integration template following the team index.html. All block ports, widths, control bundles, clock and reset recipients are shown. Optional and proposed interfaces are labelled. This is not a verified circuit.</desc><defs>');
for(const c of new Set([DATA,CTRL,TIMING,INK,'#8993a3']))out.push(`<marker id="m${c.slice(1)}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
out.push('</defs><rect width="2500" height="2370" fill="white"/>');
text(65,53,'CIM complex reference — historical wrapper',37,700);
text(65,91,'Workload: X[2][16] × W[16][4] → eight INT32 results · U8 activations / S8 weights · K = 16',25);
text(65,124,'Historical wrapper only. Current shared-clock serial / widened CI integration is shown in cim-block-diagram.',20,400,'#526777');
rect(35,150,2390,1870,'#fff','#64748b',false,15);
text(60,181,'PADFRAME / CHIP BOUNDARY · Hans',18,700);
text(750,181,'Shared nets: CLK → SPI, sequencer, weight driver, CCU, phase generator; RST_N → control / state, not SRAM contents.',20);
text(750,210,'Power: VDD/VSS_CIM → custom macros; VDD/VSS_DIG → logic; VDDIO/VSSIO → I/O. Supply compatibility remains TBD.',19);
text(110,225,'CIM DATA PATH · website placement',19,700,'#6e4b25');
text(1810,328,'DIGITAL CONTROL / HOST INTERFACE',19,700,CTRL);

// Wires precede boxes so crossings are visible in the corridors, not over text.
for(const w of WIRES)wire(w.p,w.c,w.dash);
for(const b of BLOCKS)block(b);
for(const w of WIRES)if(w.label)text(...w.at,w.label,19,500,w.c);

// Common control-net connectors. Same labels at each endpoint = connected nets.
// Labels group DIFFERENT wires for readability; they do not short those wires.
topTag('weight-sram',280,'WS'); topTag('wl-driver',170,'WD'); topTag('damem',505,'DA');
topTag('group-mux',505,'MX'); topTag('ccu',505,'CC'); topTag('domem',505,'DM');
topTag('pulse-gen',490,'PG');
['WS','WD','DA','MX','CC','DM','PG'].forEach((label,i)=>tag(1750,599+i*25,label,'left'));
text(1810,1170,'[WS] [WD] [DA] [MX] [CC] [DM] [PG]',20,700,CTRL);
text(1810,1200,'Matching tags connect the listed separate control nets.',19,400,CTRL);

// Width conversion is an implementation detail inside existing sequencer wiring.
rect(1030,1510,500,115,'#eeeeee','#64748b',true);
text(1280,1540,'Direct writeback †',23,700,INK,'middle');
text(1280,1567,'Inside sequencer: h-controlled half selection',19,400,INK,'middle');
text(1280,1595,'dm_wdata = result[16·h +: 16]; hold result',20,400,INK,'middle');
tag(1500,1535,'half_sel†','right');

// Explicit configuration nets; no hidden configuration or timing controller added.
tag(755,1315,'CSR.CCU','left');
wire([[867,1310],[980,1310]],CTRL);
text(755,1351,'x_signed / fin_const',17,400,CTRL);
topTag('pulse-gen',110,'CSR.PG*');
text(1810,1932,'[CSR.CCU] x_signed / fin_const; [CSR.PG*] pg_trim',19,700,CTRL);
text(110,1605,'Same-name nets are connected; crossings without a dot are not.',19,400,'#526777');
text(110,1635,'Decoder / bitlines / sense and write circuitry stay inside each macro.',19,400,'#526777');
text(110,1665,'Dashed buffer path replaces direct writeback; never two write drivers.',19,400,'#526777');
text(1810,1845,'Post-processing and output FIFO remain inside the website’s',19);
text(1810,1873,'sequencer grouping; their internal handshakes still need definition.',19);
text(1810,1901,'SCLK appears only at SPI. CDC implementation is not yet agreed.',19,700,CTRL);

rect(65,2055,2360,105,'#f3f6fa','#64748b');
text(90,2087,'EXTERNAL PINS / TESTBENCH',22,700);
text(90,2119,'IN: CLK, RST_N, TEST; SCLK, CS_N, MOSI (all 1 bit)     OUT: MISO, DONE (1 bit each)',24);
text(90,2147,'Supply pins: VDD_CIM / VSS_CIM · VDD_DIG / VSS_DIG · VDDIO / VSSIO. A host is the simulation/test fixture, not an added on-chip CPU.',19);
wire([[570,2055],[570,2005]],INK);
text(590,1997,'CLK / RST_N / TEST → shared named nets above',19,400,INK);

text(65,2203,'READING THE TEMPLATE',21,700);
text(65,2237,'Green = data   Blue = control / configuration   Purple = macro timing   Black = pins / shared nets   Gray = shared ownership / newly detailed wiring',21);
text(65,2271,'* Timing interface TBD. † Proposed integration detail. Dashed result buffer = optional build. Unindexed control signals are 1 bit unless marked TBD.',21);
text(65,2305,'Baseline ties: psum_en=0, psum_in=0, acc_sel=0 if retained. No PUF / ASCON. No optional DOUT register, second accumulator or performance counters.',20);
text(65,2339,'Eight accepted bit planes per result do not mean eight system clocks. DAMEM outputs are 256 independent raw NAND wires; CCU input is 16 × 8 bits.',20);
out.push('</svg>');
const svg=out.join('\n');
fs.writeFileSync(path.join(__dirname,'13-cim-top-complex.svg'),svg);
sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'13-cim-top-complex.png')).then(()=>console.log('Rendered 13-cim-top-complex.svg and 13-cim-top-complex.png')).catch(e=>{console.error(e);process.exitCode=1;});
