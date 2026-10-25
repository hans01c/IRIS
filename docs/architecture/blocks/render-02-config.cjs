// Original configuration/status unit, expanded internally. Planning diagram, not RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const dir=__dirname,C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
let a=['<svg xmlns="http://www.w3.org/2000/svg" width="1850" height="1280" viewBox="0 0 1850 1280"><title>02 Configuration, status and counters: hardware v1</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1850" height="1280" fill="white"/><rect x="170" y="90" width="1510" height="1065" fill="#eef9ff" stroke="#004dff" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,lines,size=19,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${lines.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,lines,reg=false){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+w/2,y+28,lines,19,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(pts,k='data',label=null,x=0,y=0){a.push(`<polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.5" marker-end="url(#${k})"/>`);if(label)txt(x,y,label,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(925,34,['02 · Configuration / Status Register File — hardware proposal v1'],27,true,'middle');
txt(925,65,['Fixed operands8/8 · sum32 · reduction16 · two input vectors × four output channels = eight results'],20,false,'middle');
// Inputs and decode.
box(245,205,365,175,['Address / access decoder','csr_addr[7:0],csr_write','csr_fire=valid & ready & !error','Write blocked while BUSY','START also needs start_ready']);
wire([[15,235],[245,235]],'address',['csr_addr[7:0]'],20,217);
wire([[15,300],[245,300]],'control',['csr_valid / csr_write'],20,282);
wire([[15,425],[690,425],[690,315],[750,315]],'data',['csr_wdata[31:0]'],20,409);
wire([[690,425],[690,485],[750,485]],'data');dot(690,425);
wire([[690,485],[690,610],[630,610],[630,595],[610,595]],'data');dot(690,485);
// Existing programmable configuration registers.
box(750,245,300,110,['BIAS_REG[0…3]','4 × 32-bit registers'],true);
box(750,415,300,110,['SHIFT_REG[0…3]','4 × 5-bit registers'],true);
wire([[610,285],[715,285],[715,335],[750,335]],'control',['bias_we[3:0]'],620,270);
wire([[610,335],[705,335],[705,505],[750,505]],'control',['shift_we[3:0]'],620,322);
// Simple per-channel selection (combinational, no duplicated settings).
a.push('<path d="M1170 275L1240 300L1240 405L1170 430Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>');
wire([[1050,290],[1170,290]],'data');wire([[1050,470],[1110,470],[1110,405],[1170,405]],'data');
txt(1205,335,['2×4:1'],18,true,'middle');txt(1205,361,['32b/5b'],18,false,'middle');
wire([[1240,350],[1655,350]],'data',['bias[31:0],shift[4:0] → postprocess'],1252,333);
wire([[1640,460],[1205,460],[1205,418]],'address',['channel_sel[1:0] ← AGU / controller'],1240,443);
// Pulse-only CONTROL is not a persistent START bit.
box(245,500,365,110,['CONTROL pulse decode','bit0 START / bit1 CLEAR_STATUS','clear_flags = START | CLEAR','Reading CONTROL returns zero']);
wire([[610,355],[655,355],[655,555],[610,555]],'control');
wire([[610,530],[675,530],[675,190],[1645,190]],'control',['start_fire → controller (one accepted request)'],820,173);
a.push('<path d="M675 530V875H500M675 875H1540" fill="none" stroke="#d00000" stroke-width="2.5"/>');dot(675,530);
for(const x of [500,950,1390]){dot(x,875);wire([[x,875],[x,905]],'control');}
txt(1020,898,['START → clear all three counters'],16,false,'start',C.control);
wire([[15,565],[245,565]],'status',['busy / start_ready'],20,548);
wire([[190,565],[190,355],[245,355]],'status');dot(190,565);
// Sticky status bits and live status inputs.
box(750,635,300,115,['DONE_Q / ERROR_Q','Two sticky 1-bit registers','Hardware SET dominates clear'],true);
wire([[1640,620],[1100,620],[1100,690],[1050,690]],'status',['job_done / error_event ← controller'],1150,600);
wire([[1050,660],[1080,660],[1080,155],[1645,155]],'status',['done_flag / error_flag → controller'],1150,148);
wire([[610,580],[685,580],[685,715],[750,715]],'control',['clear_flags'],695,701);
box(245,690,365,125,['STATUS word assembly','BUSY,ready flags,state_code','DONE_Q / ERROR_Q','No 32-bit duplicate status bank']);
wire([[750,675],[640,675],[640,745],[610,745]],'status');
wire([[15,760],[245,760]],'status',['controller flags / state[7:0]'],20,742);
// Performance counters remain here, with explicit feedback and event enables.
box(245,905,365,165,['CYCLE_COUNT[31:0]','Q + 1 → D when job_active','Clear on accepted START','Stop after completion'],true);
box(690,905,365,165,['MAC_COUNT[31:0]','Q + 16 → D on dot_commit','8 commits/job → 128 useful MACs','Clear on accepted START'],true);
box(1135,905,365,165,['STALL_COUNT[31:0]','Q + 1 → D on wait_tick','Memory/interface wait clocks','Clear on accepted START'],true);
wire([[15,965],[245,965]],'control',['job_active'],20,948);
wire([[855,1110],[855,1070]],'control');txt(710,1134,['dot_commit ← controller after DOMEM write pair'],17);
wire([[1310,1110],[1310,1070]],'control');txt(1180,1134,['wait_tick ← controller'],17);
// Read mux includes registers, status, counters and constants.
a.push('<path d="M1430 515L1535 550L1535 850L1430 885Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>');
txt(1480,650,['READ'],20,true,'middle');txt(1480,680,['MUX32'],20,true,'middle');
wire([[1050,330],[1075,330],[1075,565],[1430,565]],'data',['BIAS / zero-extended SHIFT words'],1090,550);
wire([[1050,500],[1085,500],[1085,580],[1430,580]],'data');
wire([[610,790],[650,790],[650,795],[1430,795]],'status',['STATUS; FORMAT / SHAPE constants; CONTROL=0'],700,778);
wire([[610,990],[630,990],[630,860],[1430,860]],'data');
wire([[1055,990],[1090,990],[1090,830],[1430,830]],'data');
wire([[1500,990],[1555,990],[1555,900],[1400,900],[1400,875],[1430,875]],'data');
wire([[1535,710],[1820,710]],'data',['csr_rdata[31:0]','→ serial TX snapshot'],1540,670);
wire([[610,235],[665,235],[665,890],[1480,890],[1480,868]],'address');
wire([[610,320],[645,320],[645,875],[1805,875]],'status',['csr_ready / csr_error → serial interface'],1080,866);
// Clock/reset distribution to existing state, no separate support block.
a.push('<path d="M205 125H1630" stroke="#111" stroke-width="2.5"/>');txt(205,112,['CLK — same system clock; all registers use rising edge'],18,true);
for(const[x,ybottom]of [[225,1090],[735,770],[1115,1090]]){dot(x,125);a.push(`<path d="M${x} 125V${ybottom}" fill="none" stroke="#111" stroke-width="2"/>`);}
for(const[trunk,x,y]of [[735,785,355],[735,785,525],[735,785,750],[225,280,1070],[735,725,1070],[1115,1170,1070]]){if(trunk===735&&y===1070){wire([[735,770],[655,770],[655,1088],[725,1088],[725,1070]],'status');}else{dot(trunk,y+18);wire([[trunk,y+18],[x,y+18],[x,y]],'status');}}
txt(25,1195,['RST_N resets settings,flags and counters; TEST/SCAN disables normal updates. Precision/shape are constants; no continuation state.'],19);
txt(25,1230,['Whole-block I/O / register addresses / priorities: 02-config-status.md. All counters and readback connections belong inside this original unit.'],19);
txt(25,1263,['Sources: without_security.docx §§2,6–8; user-confirmed MVP dimensions/workload. Exact register map/events are design proposals, not measured hardware.'],17);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(dir,'02-config-status-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(dir,'02-config-status-v1.png')).then(()=>console.log('Rendered configuration/status SVG / PNG'));
