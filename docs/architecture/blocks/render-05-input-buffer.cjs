// Original input buffer expanded internally. Planning drawing, not implemented RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1220" viewBox="0 0 1800 1220"><title>05 Input ping-pong register buffer hardware proposal</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1800" height="1220" fill="white"/><rect x="25" y="95" width="1750" height="1040" fill="#eef9ff" stroke="#004dff" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
function mux(x,y,w,h,ls){a.push(`<path d="M${x} ${y}L${x+w} ${y+30}L${x+w} ${y+h-30}L${x} ${y+h}Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+w/2,y+h/2-10,ls,17,true,'middle');}
txt(900,33,['05 · Input Ping-Pong Buffer — hardware proposal v1'],28,true,'middle');
txt(900,65,['Two register banks × 32 bytes; one complete activation batch per bank. Sequential LOAD → COMPUTE → READ.'],20,false,'middle');
a.push('<path d="M15 130H1710" stroke="#111" stroke-width="2.5"/>');txt(15,117,['CLK (1), shared rising edge'],18,true);
// Payload storage: byte-enable registers imply D/hold muxes; CLK is explicit.
for(const[y,b]of[[230,0],[500,1]]){
 box(530,y,350,170,[`BANK ${b}: X${b}[0…31][7:0]`,'32 × 8-bit enabled registers','WE = byte decode AND bank select','D = host data if WE; else Q','Addresses 0…15: A0; 16…31: A1'],true,18);
 dot(480+b*10,130);wire([[480+b*10,130],[480+b*10,y+195],[565,y+195],[565,y+170]],'status');
 mux(1020,y,110,170,['32:1','byte mux','8 bits']);wire([[880,y+85],[1020,y+85]],'data',['Q[255:0]'],890,y+68);
}
wire([[15,205],[425,205],[425,285],[530,285]],'data',['host_x_data[7:0] ← serial DATA[7:0]'],15,187);
dot(425,285);wire([[425,285],[425,555],[530,555]],'data');
box(80,315,300,200,['Write qualification / decoder','Check full 8-bit address','addr0 restarts; else addr=count','write_fire = valid & ready & !error','5-to-32 byte decode','Bank mask → WE0[31:0],WE1[31:0]'],false,17);
wire([[15,335],[80,335]],'address');txt(15,310,['host_x_addr[7:0]'],17,false,'start',C.address);
wire([[15,470],[80,470]],'control');txt(15,452,['in_write_valid'],17,false,'start',C.control);
wire([[380,385],[460,385],[460,360],[530,360]],'control');
dot(460,385);wire([[460,385],[460,630],[530,630]],'control');txt(390,467,['WE0 / WE1','32 bits each'],16,false,'start',C.control);
wire([[80,495],[60,495],[60,600],[15,600]],'status');txt(80,600,['in_write_ready / in_write_error → controller → serial'],17);
// Read path: selected byte in each bank, then bank mux, then validity masking.
mux(1230,355,85,180,['2:1','bank mux']);txt(1241,385,['0'],15);txt(1241,515,['1'],15);
wire([[1130,315],[1180,315],[1180,390],[1230,390]],'data');
wire([[1130,585],[1180,585],[1180,500],[1230,500]],'data');
box(1400,395,225,100,['Read qualify / mask','fmt_rvalid = read_enable','AND locked AND normal'],false,17);
wire([[1315,445],[1400,445]],'data');wire([[1625,445],[1790,445]],'data');txt(1635,405,['fmt_rdata[7:0]','→ formatter'],17,false,'start',C.data);
wire([[1625,480],[1790,480]],'status');txt(1635,518,['fmt_rvalid (1)'],17);
wire([[15,725],[1075,725],[1075,670]],'address',['in_addr[4:0] ← AGU = {fmt_group,k}; one combinational byte-read port'],15,709);
dot(965,725);wire([[965,725],[965,440],[1075,440],[1075,400]],'address');
wire([[1790,640],[1510,640],[1510,495]],'control');txt(1530,622,['fmt_rd_en ← formatter'],17,false,'start',C.control);
// Metadata registers and actual D/Q feedback.
a.push('<rect x="80" y="865" width="600" height="155" fill="none" stroke="#004dff" stroke-width="1.5"/>');txt(380,890,['Metadata registers — 8 bits; payload has no reset'],18,true,'middle');
for(const[x,ls]of[[110,['X_COUNT[5:0]','0…32 bytes']],[300,['BANK_SEL','1 bit: 0 or 1']],[490,['LOCKED','1 bit']]]){
 box(x,910,150,90,ls,true,17);
 wire([[x+35,1050],[x+35,1000]],'status');dot(x+35,1050);
}
dot(40,130);wire([[40,130],[40,1050],[525,1050]],'status');
box(820,865,500,155,['Metadata next-state / status logic','Write: count=1 at addr0, else count+1','START: lock selected complete bank','FINISH: unlock, count=0, toggle bank','Fault/reset: count=0, bank=0, unlocked'],false,18);
// D bundle fans out as count[5:0], bank and lock fields, not shorted bits.
wire([[820,1000],[760,1000],[760,1100],[50,1100],[50,900],[95,900]],'control',['D[7:0] (separate next-state bits)'],255,1086);
a.push('<path d="M95 900H650" stroke="#d00000" stroke-width="2.4"/>');
for(const[x,w]of[[185,6],[375,1],[565,1]]){wire([[x,900],[x,910]],'control');txt(x+10,907,[String(w)],13,false,'start',C.control);}
// Q fields form an explicit named bundle below the three registers.
a.push('<path d="M275 1010H700" stroke="#111" stroke-width="2.4"/>');
for(const[x,w]of[[260,6],[450,1],[640,1]]){wire([[x,950],[x+15,950],[x+15,1010]],'status');txt(x+17,977,[String(w)],13);}
wire([[700,1010],[715,1010],[715,940],[820,940]],'status',['Q[7:0]'],720,923);
// Named Q bus to guard, read-bank mux and read qualification; not a wired-OR.
dot(715,940);wire([[715,940],[715,790],[55,790],[55,500],[80,500]],'status');txt(80,772,['Count / bank / lock feedback → access guard'],17);
box(1370,730,260,100,['Read-control wiring / decode','BANK_SEL; LOCKED;','RST_N,TEST_SCAN,invalidate'],false,17);
dot(715,790);wire([[715,790],[1370,790]],'status');
wire([[1370,750],[1340,750],[1340,570],[1270,570],[1270,535]],'control');txt(1215,620,['BANK_SEL'],16,false,'start',C.control);
wire([[1500,730],[1500,680],[1550,680],[1550,495]],'control');txt(1565,565,['LOCKED / normal'],16,false,'start',C.control);
wire([[15,830],[1070,830],[1070,865]],'control',['RST_N / TEST_SCAN / input_lock / input_release / invalidate_job (5 separate inputs)'],15,812);
dot(1070,830);wire([[1070,830],[1070,850],[1650,850],[1650,780],[1630,780]],'control');
dot(390,830);wire([[390,830],[390,550],[350,550],[350,515]],'control');
wire([[380,500],[400,500],[400,760],[810,760],[810,890],[820,890]],'control',['write_fire / restart → metadata update'],420,745);
wire([[1320,990],[1790,990]],'status',['input_bank_ready = (count==32) & !locked & normal','→ controller START guard / CSR INPUT_READY'],1330,945);
box(25,1150,1750,50,['512 payload bits + 8 metadata bits = 520 proposed bits. No custom SRAM, async FIFO, extra read register or new clock.'],false,19);
txt(25,1214,['Source: without_security.docx §4, §8, §10; two-input/16-term MVP and sequential traffic are confirmed. Exact packing/ownership are engineering proposals; no RTL/timing verification.'],16);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'05-input-buffer-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'05-input-buffer-v1.png')).then(()=>console.log('Rendered input-buffer SVG / PNG'));
