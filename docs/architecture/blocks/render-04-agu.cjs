// Original AGU, expanded as enabled counters plus concatenation/mux logic. Not RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const dir=__dirname,C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
let a=['<svg xmlns="http://www.w3.org/2000/svg" width="1950" height="1320" viewBox="0 0 1950 1320"><title>04 Address Generator: counter/register hardware v1</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1950" height="1320" fill="white"/><rect x="35" y="90" width="1880" height="1100" fill="#f4edff" stroke="#7040dd" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,lines,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${lines.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,lines,reg=false,size=18){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#d0b9f7" stroke="#7040dd" stroke-width="2"/>`);txt(x+w/2,y+28,lines,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(pts,k='data',label=null,x=0,y=0){a.push(`<polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(label)txt(x,y,label,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(975,33,['04 · Address Generator (AGU) — hardware proposal v1'],28,true,'middle');
txt(975,65,['Five enabled counters = 19 stored bits. g/j are slices of slot; addresses use wiring and two small muxes.'],20,false,'middle');
a.push('<path d="M15 115H1895" stroke="#111" stroke-width="2.5"/>');txt(15,103,['CLK (1), shared rising edge'],18,true);
const regs=[
 ['W_COUNT[5:0]','0…32 completed rows',['restart / write_complete','Clear on restart,not START']],
 ['K_REG[3:0]','0…15 activation rows',['job_init / row_step','Increment after DA write']],
 ['P_REG[2:0]','0…7 activation bits',['plane_init / p_step','Also clear on q_step']],
 ['Q_REG[2:0]','0…7 weight bits',['plane_init / q_step','Advance after p7 accepts']],
 ['SLOT_REG[2:0]','0…7 result slots',['job_init,post_init / slot_step','Reuse for compute + post']]
];
regs.forEach(([name,range,ctrl],i)=>{
 const x=40+365*i;
 txt(x+175,153,[['Weight-load tracking','DAMEM loading','Activation bit','Weight bit','Result selection'][i]],19,true,'middle');
 box(x+120,195,110,55,['+ 1'],false,22);
 a.push(`<path d="M${x+20} 275L${x+75} 300L${x+75} 375L${x+20} 400Z" fill="#d0b9f7" stroke="#7040dd" stroke-width="2"/>`);
 txt(x+32,306,['0'],15);txt(x+32,346,['1'],15);txt(x+32,386,['2'],15);
 box(x+105,300,170,90,[name],true,17);txt(x+190,353,[range],14,true,'middle');
 wire([[x+75,345],[x+105,345]],'data');wire([[x+275,345],[x+315,345]],'data');dot(x+315,345);
 wire([[x+315,345],[x+315,165],[x+175,165],[x+175,195]],'data');
 wire([[x+230,223],[x+245,223],[x+245,260],[x+10,260],[x+10,340],[x+20,340]],'data');
 wire([[x+315,345],[x+315,435],[x+5,435],[x+5,380],[x+20,380]],'data');dot(x+315,435);
 wire([[x+12,300],[x+20,300]],'data');txt(x,292,['0'],16);
 box(x+5,470,330,70,ctrl,false,17);
 wire([[x+47,470],[x+47,388]],'control');
 wire([[x+315,435],[x+315,455],[x+300,455],[x+300,470]],'data');
 dot(x+85,115);wire([[x+85,115],[x+85,410],[x+140,410],[x+140,390]],'status');
 // Counter Q to its typed downstream bus; no extra address registers.
 wire([[x+315,345],[x+350,345],[x+350,i?610:700]],'address');
 if(!i)wire([[x+350,700],[350,700],[350,750]],'address',['W_COUNT[5:0]'],405,692);
});
// Twelve named global/event inputs distributed to combinational D-select logic.
a.push('<path d="M15 580H1880" stroke="#d00000" stroke-width="2.4"/>');
txt(15,564,['Controller events + RST_N / TEST_SCAN (12 separate named inputs; drawn as a wiring bundle)'],18,false,'start',C.control);
for(let i=0;i<5;i++){const x=40+365*i+175;dot(x,580);wire([[x,580],[x,540]],'control');}
box(700,610,1190,60,['Wiring bundle: k[3:0] | p[2:0] | q[2:0] | slot[2:0] — 13 separate index bits'],false,18);
wire([[1295,670],[1295,750]],'address');wire([[700,640],[680,640],[680,730],[500,730],[500,750]],'address');
box(160,750,510,250,['Comparators / range checks','last_row = (k == 15)','last_p = (p == 7); last_q = (q == 7)','last_slot = (slot == 7)','weights_complete = (W_COUNT == 32)','Sequential host weight-address check','Host output-address range check'],false,18);
box(760,750,650,250,['Address wiring + 2:1 muxes','j = slot[1:0]; g = slot[2]','w_read = {j,q}; ws_addr = host_w_sel ? host_w : w_read','da_row = k; da_col = {g,p}','dm_addr = {slot,half_sel}','in_addr = {fmt_group,k}','out_addr = host_out_sel ? host_out[2:0] : slot'],false,17);
wire([[15,825],[160,825]],'address',['host_w_addr[7:0]'],15,808);
wire([[100,825],[100,715],[735,715],[735,810],[760,810]],'address');dot(100,825);
wire([[15,950],[160,950]],'address',['host_out_addr[7:0]'],15,933);
wire([[100,950],[100,1045],[1100,1045],[1100,1000]],'address');dot(100,950);
wire([[15,1100],[1300,1100],[1300,1000]],'control',['half_sel / host_w_sel / host_out_sel ← controller; fmt_group ← formatter (1 bit each)'],15,1082);
wire([[670,925],[720,925],[720,1145],[1880,1145]],'status',['last_row / last_p / last_q / last_slot / weights_complete / address_ok → controller'],765,1129);
wire([[1410,875],[1920,875]],'address',['ws_addr[4:0]','da_row[3:0],da_col[3:0]','dm_addr[3:0]','in_addr[4:0],out_addr[2:0]'],1435,779);
wire([[1410,970],[1920,970]],'address',['p[2:0],q[2:0],slot[2:0]','j[1:0],g → CCU / configuration'],1435,925);
box(25,1215,1900,70,['D mux codes: 0=zero,1=Q+1,2=hold. Reset/invalidation clear; TEST_SCAN holds normal state; terminal indices hold.','Physical SRAM wordline decoding remains in memory periphery. Addresses/metadata advance only on accepted successful events.'],false,18);
txt(25,1305,['Sources: without_security.docx §2 AGU and §§3–5,10; current workload/memory decisions. Bit packing/logic are proposed; RTL and physical timing remain unverified.'],17);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(dir,'04-agu-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(dir,'04-agu-v1.png')).then(()=>console.log('Rendered AGU hardware SVG / PNG'));
