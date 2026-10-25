// Original Weight SRAM and its existing local periphery;8T schematic remains unresolved.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="1320" viewBox="0 0 1900 1320"><title>09 Weight SRAM32x16 withnormal8T feedback andlocalperiphery</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1900" height="1320" fill="white"/><rect x="200" y="160" width="1320" height="900" fill="#fffde0" stroke="#7d6200" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18,fill='#fff58b',stroke='#7d6200'){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0,both=false){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" ${both?`marker-start="url(#${k})"`:''} marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(950,33,['09 · Weight SRAM — 32 × 16 bits, proposed 8T cell in normal mode'],28,true,'middle');
txt(950,65,['512 storage bits / 64 bytes. Feedback stays enabled. Original local decoder/write/precharge/sense circuits; no PUF operation.'],20,false,'middle');
wire([[15,115],[1535,115],[1535,910],[1625,910],[1625,890]],'status',['CLK → existing B08 capture register only; SRAM cells have no direct CLK pin'],15,103);
a.push('<path d="M220 180H1500M220 1040H1500" stroke="#111" stroke-width="2.5"/>');txt(225,173,['VDD_CIM (global supply)'],16);txt(225,1032,['VSS_CIM (global supply)'],16);
box(300,210,270,90,['FBC_RUN — fixed normal mode','Keep feedback enabled','Electrical levels from actual cell'],false,16);
wire([[570,255],[600,255],[600,295],[1190,295],[1190,330]],'control');
box(650,210,550,70,['16 precharge / equalization channels','PRE active only with wordlines and write drivers OFF'],false,17);
wire([[15,200],[620,200],[620,245],[650,245]],'control',['ws_pre (1) ← B08'],15,190);
// Core grid: one bit at each row/column intersection,not flip-flops.
a.push('<rect x="650" y="330" width="550" height="360" fill="#fff58b" stroke="#7d6200" stroke-width="2"/>');
for(let r=1;r<32;r++)a.push(`<path d="M650 ${330+r*11.25}H1200" stroke="#b9a95a" stroke-width="0.7"/>`);
for(let c=1;c<16;c++)a.push(`<path d="M${650+c*34.375} 330V690" stroke="#b9a95a" stroke-width="0.7"/>`);
txt(925,318,['32 rows × 16 columns of 8T feedback-cut cells'],20,true,'middle');
a.push('<rect x="740" y="460" width="370" height="105" fill="#fffde0" opacity="0.96"/>');txt(925,487,['Each cell stores one weight bit','Feedback enabled; no clock/reset pin','Actual transistor schematic unverified'],18,true,'middle');
txt(1285,350,['BL / BLB[15:0] pairs','32 separate analog nets','32 cells load each pair'],16,false,'start',C.data);
box(295,430,200,130,['5 → 32 decoder','Combinational','No address register','Address held by CI'],false,17);
box(545,330,70,360,[],false,17);txt(580,465,['32','WL','driver','channels'],16,true,'middle');
wire([[15,490],[295,490]],'address',['ws_addr[4:0] ← CI / B08'],15,472);
wire([[495,495],[545,495]],'address');
wire([[15,370],[545,370]],'control',['ws_wl_en (1) ← B08 read/write phase'],15,351);
for(let r=0;r<32;r++)wire([[615,335.625+r*11.25],[650,335.625+r*11.25]],'address');
txt(625,343,['0'],12);txt(625,686,['31'],12);
// Shared analog bundle: each BL/BLB remains a distinct electrical net.
a.push('<path d="M1260 245V970" fill="none" stroke="#008000" stroke-width="2.8"/>');
wire([[1200,245],[1260,245]],'data');dot(1260,245);
wire([[1200,510],[1260,510]],'data',null,0,0,true);dot(1260,510);
box(650,760,550,100,['16 sense / restoration channels','Read data valid in the characterized capture window','Sense topology / offset / timing need simulation'],false,17);
wire([[1260,735],[1130,735],[1130,760]],'data');dot(1260,735);
wire([[15,810],[650,810]],'control',['ws_sae (1) ← B08 sense phase'],15,790);
box(650,920,550,90,['16 complementary write-driver channels','Full word16; establish data before WL, hold after WL falls'],false,18);
wire([[1200,965],[1260,965]],'data');dot(1260,965);
wire([[15,975],[650,975]],'data',['ws_wdata[15:0] ← captured CI payload'],15,955);
wire([[15,900],[925,900],[925,920]],'control',['ws_wdrv_en (1) ← B08 write-drive / hold phases'],15,880);
// Existing B08 latch/buffer path is outside the Weight macro,not a new output bank.
box(1590,760,280,130,['Existing B08 W_HOLD[15:0]','CAP_W captures sensed word','Else hold Q','This register is not duplicated'],true,17,'#ffc06e','#a25200');
wire([[1200,810],[1590,810]],'data',['ws_sensed[15:0]'],1320,790);
wire([[1590,730],[1730,730],[1730,760]],'control',['CAP_W ← B08'],1590,711);
box(1590,950,280,100,['Existing B08 16 buffers','Drive DAMEM weight inputs','Hold across eight p operations'],false,17,'#ffc06e','#a25200');
wire([[1870,825],[1885,825],[1885,925],[1730,925],[1730,950]],'data');
wire([[1870,1000],[1890,1000]],'data');txt(1570,1090,['weight_lines[15:0] → DAMEM','Weights do not write DAMEM storage'],16,false,'start',C.data);
txt(1570,240,['Cell type retained by user choice','8T feedback-cut; normal SRAM mode','No PUF evaluation / mode controls','No security / zeroize workflow','No unverified transistor wiring drawn'],17);
box(200,1130,1320,100,['One physical decoder/write/precharge/sense set — shared ownership with B08, not duplicate periphery.','32 × 16 × 8 = 4096 cell transistors if final cell is 8T; excludes all peripheral circuitry.','Reset invalidates load/capture metadata; it does not erase the array or open feedback.'],false,18);
txt(25,1305,['Sources: without_security.docx §§3–5,8; team weight-sram.js and function-only FBC sketch; blocks04/07/08. Capacity/type confirmed; cell connections, sensing, dimensions and timing remain unverified.'],16);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'09-weight-sram-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'09-weight-sram-v1.png')).then(()=>console.log('Rendered Weight SRAM SVG / PNG'));
