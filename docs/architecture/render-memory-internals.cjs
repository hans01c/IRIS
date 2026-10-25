// Expansion of existing without_security memory/periphery units; no new top-level units.
const fs=require('node:fs'),path=require('node:path');
const base='/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const sharp=require(path.join(base,'sharp'));
const dir=path.join(__dirname,'diagrams');
const W=1680,H=1190;
const C={data:'#008000',address:'#004dff',control:'#e00000',status:'#111'};
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
let a=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>Existing SRAM units and clock infrastructure</title><defs>`];
for(const[k,v]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${v}"/></marker>`);
a.push('</defs><rect width="1680" height="1190" fill="white"/>');
function txt(x,y,ss,size=19,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ss.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,fill,lines,size=19){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#333" stroke-width="1.6"/>`);if(lines)txt(x+w/2,y+28,lines,size,true,'middle');}
function wire(points,kind='data',label=null,x=0,y=0){a.push(`<polyline points="${points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[kind]}" stroke-width="2.5" marker-end="url(#${kind})"/>`);if(label)txt(x,y,label,17,false,'start',C[kind]);}
function grid(x,y,w,h,r,c){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#fff" stroke="#555"/>`);for(let i=1;i<c;i++)a.push(`<path d="M${x+w*i/c} ${y}v${h}" stroke="#ccc"/>`);for(let i=1;i<r;i++)a.push(`<path d="M${x} ${y+h*i/r}h${w}" stroke="#ccc"/>`);}
txt(840,34,['SRAM units = stored-bit array + its existing read/write/compute periphery'],27,true,'middle');
txt(840,65,['Expansion of original blocks only. Logical pin names below are proposed; pulse widths and cell choices remain unverified.'],19,false,'middle');
const xs=[25,585,1145], fills=['#ffff88','#ffc16d','#d0b9f7'];
for(let i=0;i<3;i++){box(xs[i],95,510,545,fills[i]);}
txt(280,126,['Weight SRAM'],24,true,'middle');txt(840,126,['DAMEM 16 × 16'],24,true,'middle');txt(1400,126,['DOMEM 16 × 16'],24,true,'middle');
// Weight memory.
txt(45,160,['addr[4:0], wdata[15:0], read / write'],18);
box(140,190,365,52,'#fff6ce',['16 write drivers → BL / BLB'],18);
wire([[285,168],[285,190]],'data');
box(42,275,90,153,'#fff6ce',['5→32','row','decode'],18);wire([[80,168],[80,275]],'address');
grid(150,275,345,155,32,16);txt(323,337,['8T weight cells','32 rows × 16 bits (agreed)'],20,true,'middle');
wire([[132,352],[150,352]],'address');wire([[325,242],[325,275]],'data');
box(140,465,365,70,'#fff6ce',['Read precharge / sense amplifiers','Read latch / output drive'],18);wire([[325,430],[325,465]],'data');
txt(45,577,['Weights stay stored during inference.','Capacity agreed; exact 8T cell still pending.'],18);
// Weight output connects to DAMEM row-weight input, not activation write BL.
wire([[505,500],[550,500],[550,385],[600,385]],'data');txt(535,552,['selected','weight bits'],17,false,'middle',C.data);
// DAMEM.
txt(605,160,['addr[3:0], act_wdata[15:0], write'],18);
box(700,190,365,52,'#ffe1ad',['16 activation write drivers → BL / BLB'],17);wire([[875,168],[875,190]],'data');
box(602,270,90,100,'#ffe1ad',['4→16','write','decode'],18);wire([[645,168],[645,270]],'address');
grid(710,275,345,155,16,16);txt(882,318,['256 × 9T cells'],21,true,'middle');
box(730,330,305,72,'#ffe1ad',['6T activation storage','+ 3T NAND compute path'],18);
wire([[692,310],[710,310]],'address');wire([[875,242],[875,275]],'data');
wire([[600,385],[710,385]],'data');
box(700,470,365,65,'#ffe1ad',['Independent DOUT per cell','256 raw NAND nodes → CCU'],18);wire([[875,430],[875,470]],'data');
txt(605,577,['Weights are compute inputs, not stored here.','DOUT selection / polarity into one CCU: TBD.'],18);
// DOMEM.
txt(1165,160,['waddr[3:0], wdata[15:0], write'],18);
box(1260,190,365,52,'#e6d9ff',['16 write drivers → write bitlines'],18);wire([[1435,168],[1435,190]],'data');
box(1162,270,90,128,'#e6d9ff',['4→16','write','decode'],18);wire([[1205,168],[1205,270]],'address');
grid(1270,275,270,155,16,16);txt(1405,337,['256 × 8T cells','Dual-port storage'],19,true,'middle');
box(1554,270,85,128,'#e6d9ff',['4→16','read','decode'],17);wire([[1554,350],[1540,350]],'address');
wire([[1252,310],[1270,310]],'address');wire([[1405,242],[1405,275]],'data');
box(1260,470,365,65,'#e6d9ff',['Read precharge + 16 sense channels','Read latch / buffer → rdata[15:0]'],18);wire([[1405,430],[1405,470]],'data');
txt(1165,577,['Read addr[3:0] / read enable → read decode.','One 32-bit sum = two 16-bit rows.'],18);
// Shared original physical periphery, with real fanout routes to all three memory interiors.
box(25,695,1630,120,'#ffc16d');txt(48,725,['Existing WL Drivers & Pulse Generator — custom memory timing'],23,true);
txt(48,755,['IN: CLK + CIM Interface operation / target / addresses.   OUT: decoded WL, precharge, write and sense/latch timing.'],19);
txt(48,785,['Separate timing controls for each array/operation; do not tie every PRE/WE/SAE together. NAND path timing depends on its chosen cell.'],18);
for(const x of [90,650,1210])wire([[x,695],[x,654],[x,640]],'control');
txt(840,675,['Red taps feed each memory’s existing decoder / drivers / read circuits above.'],18,false,'middle',C.control);
// Clock/reset distribution without an invented PLL or top-level clock block.
txt(30,858,['Existing clock / reset / test connections'],24,true);
a.push('<path d="M40 895H1640" stroke="#111" stroke-width="3"/>');txt(40,884,['CLK pad (external clock)'],18,true);
const taps=[
[150,['Serial + config','controller + AGU']],
[475,['Input / output banks','formatter']],
[800,['CIM Interface + CCU','post-processing']],
[1125,['WL / pulse periphery','CLK → local memory pulses']],
[1460,['TEST/SCAN = 1','same CLK shifts scan']]
];
for(const[x,lines]of taps){a.push(`<circle cx="${x}" cy="895" r="4" fill="#111"/>`);wire([[x,895],[x,920]],'status');txt(x,945,lines,18,false,'middle');}
txt(35,1021,['RST_N → reset controller, status, counters, ownership and selected datapath state; SRAM contents must be written explicitly.'],19);
txt(35,1054,['Power → original VDD/VSS_CIM and VDD/VSS_DIG, both nominal 1.0 V; separate VDDIO/VSSIO. Verify actual pad/PDK supply rules.'],19);
txt(35,1087,['No separate SCLK or on-chip PLL/DCO in this baseline. Clock-tree buffers are implementation of the shared CLK network.'],19);
txt(35,1124,['Sources: without_security.docx §§2–5,8 and embedded picture; paper §II-A / Figs.3–4 (PDF pp.3–4).'],17);
txt(35,1152,['Cautions: DOCX “one DOUT per column” conflicts with paper per-cell DOUT; exact 8T DOMEM topology also needs team agreement.'],17,true);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(dir,'original-memory-internals.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(dir,'original-memory-internals.png')).then(()=>console.log('Rendered original-memory-internals.svg / .png'));
