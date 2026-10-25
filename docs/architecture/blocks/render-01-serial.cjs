// Serial block v1. User chose simplest byte framing and sequential traffic.
// Protocol/peer timing below is our reviewable implementation proposal, not verified RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const W=1800,H=1140,dir=__dirname,C={data:'#008000',control:'#d00000',address:'#004dff',status:'#111'};
let a=[`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><title>Block 01 serial interface: byte protocol v1</title><defs>`];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1800" height="1140" fill="white"/><rect x="105" y="95" width="1600" height="870" fill="#eef9ff" stroke="#004dff" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,lines,size=19,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${lines.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,lines,reg=false){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+w/2,y+29,lines,19,true,'middle');if(reg)a.push(`<path d="M${x+30} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.7"/>`);}
function wire(pts,k='data',label=null,x=0,y=0){a.push(`<polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(label)txt(x,y,label,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(900,33,['01 · Single-Clock Serial Host Interface — hardware proposal v1'],27,true,'middle');
txt(900,65,['8-bit bytes · one command per CS_N transaction · load → compute → read · no added top-level unit'],20,false,'middle');
box(200,210,260,100,['RX_SHIFT[7:0]','MOSI → byte'],true);
box(200,360,260,85,['BIT_COUNT[2:0]','0…7, compare to 7'],true);
box(200,475,260,85,['BYTE_COUNT[2:0]','RX:0…5 / TX:0…4'],true);
box(600,190,230,80,['OP_REG[7:0]'],true);
box(600,315,230,80,['ADDR_REG[7:0]'],true);
box(600,440,230,100,['DATA_REG[31:0]','Assemble 4 bytes'],true);
box(1010,220,350,220,['Decode / route requests','req_op[7:0],req_addr[7:0]','req_wdata[31:0],req_valid','fire = valid & ready & !error','No physical WL/BL generation']);
box(200,610,370,125,['STATE_REG[2:0] + control','IDLE → RX → TURN → RESP','→ HOLD (wait for CS_N high)'],true);
box(1030,650,330,100,['TX_SHIFT[39:0]','Snapshot reply; MSB first'],true);
wire([[15,250],[200,250]],'data',['MOSI (1)'],20,233);
wire([[460,250],[520,250],[520,225],[600,225]],'data',['byte[7:0]'],470,204);
wire([[520,250],[520,350],[600,350]],'data');wire([[520,350],[520,490],[600,490]],'data');
wire([[830,225],[940,225],[940,260],[1010,260]],'data',['op[7:0]'],850,210);
wire([[830,350],[950,350],[950,305],[1010,305]],'address',['addr[7:0]'],850,338);
wire([[830,490],[970,490],[970,355],[1010,355]],'data',['wdata[31:0]'],845,476);
wire([[1360,270],[1665,270]],'data',['req_* → existing config / controller'],1368,244);
wire([[1665,365],[1360,365]],'status',['req_ready / req_error ← destination'],1370,345);
wire([[1010,415],[985,415],[985,565],[590,565],[590,650],[570,650]],'status',['accept / reject'],650,552);
wire([[460,405],[490,405],[490,575],[390,575],[390,610]],'status',['byte_done'],300,596);
wire([[460,520],[485,520],[485,605],[570,605],[570,630]],'address');
wire([[570,690],[585,690],[585,585],[870,585],[870,250],[830,250]],'control',['field_load enables'],680,575);
wire([[870,375],[830,375]],'control');wire([[870,515],[830,515]],'control');
wire([[200,685],[180,685],[180,290],[200,290]],'control');
wire([[180,685],[180,425],[200,425]],'control');wire([[180,685],[180,540],[200,540]],'control');
// 4:1 response selector, no duplicate reply register.
a.push('<path d="M900 600L975 625L975 735L900 760Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>');
for(const[y,s]of [[623,'0'],[658,'1'],[693,'2'],[728,'3']])txt(912,y,[s],16);
wire([[1660,505],[890,505],[890,615],[900,615]],'data',['{OK8,rd_data[31:0]} ← CSR / output registers'],1120,489);
wire([[750,650],[900,650]],'data',['{OK8, zero32}'],750,638);
wire([[750,685],[900,685]],'data',['{BUSY8, zero32}'],750,674);
wire([[750,720],[900,720]],'data',['{ERROR8, zero32}'],750,709);
wire([[975,680],[1000,680],[1000,700],[1030,700]],'data');
wire([[570,715],[690,715],[690,820],[940,820],[940,747]],'control',['reply_sel[1:0]'],710,807);
wire([[570,670],[590,670],[590,790],[1180,790],[1180,750]],'control',['tx_load / tx_shift'],650,778);
// Existing normal / scan output mux.
a.push('<path d="M1490 690L1565 720L1565 810L1490 840Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>');txt(1500,730,['0'],17);txt(1500,810,['1'],17);
wire([[1360,700],[1420,700],[1420,725],[1490,725]],'data',['Q[39]'],1370,685);
wire([[1380,805],[1490,805]],'data',['scan_out(1)'],1340,789);
wire([[1565,765],[1770,765]],'data',['MISO (1)'],1625,746);
wire([[1527,885],[1527,826]],'control');txt(1390,910,['TEST/SCAN (1)'],18,false,'start',C.control);
wire([[200,275],[145,275],[145,860],[500,860]],'data',['MOSI → scan_in, only in test mode'],175,885);
wire([[15,660],[165,660],[165,760],[370,760],[370,735]],'control',['CS_N (1)'],20,642);
// True shared CLK net, with separate trunks/taps into every register triangle.
a.push('<path d="M130 135H1660" stroke="#111" stroke-width="2.5"/>');txt(125,122,['CLK (1): all interface registers use rising edge'],18,true);
for(const x of [150,550,990]){dot(x,135);a.push(`<path d="M${x} 135V${x===150?755:x===550?560:775}" stroke="#111" stroke-width="2.2"/>`);}
for(const[trunk,x,y]of [[150,240,310],[150,240,445],[150,240,560],[150,240,735],[550,640,270],[550,640,395],[550,640,540],[990,1070,750]]){dot(trunk,y+18);wire([[trunk,y+18],[x,y+18],[x,y]],'status');}
txt(180,940,['RST_N: synchronous active-low reset of interface state; TEST/SCAN disables normal command issue.'],19);
box(25,990,1750,105,['Fixed transaction: MOSI OP8 | ADDR8 | DATA32  →  8 turnaround clocks  →  MISO STATUS8 | RDATA32','48 request clocks + 8 turnaround + 40 reply = 96 active clocks; then CS_N high for at least one full clock','Host changes MOSI/CS_N on falling edges; host samples reply MISO on falling edges. ACK ≠ memory/compute completion.']);
txt(25,1126,['Source: without_security.docx §§2,3,7,8. Exact packet/ports/timing are proposed design choices; peer contracts and RTL remain to be verified.'],17);
for(const[x,y]of [[520,250],[520,350],[870,375],[870,515],[180,425],[180,540]])dot(x,y);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(dir,'01-serial-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(dir,'01-serial-v1.png')).then(()=>console.log('Rendered serial v1 SVG / PNG'));
