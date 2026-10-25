// Internal expansion of original CIM Interface. Planning hardware, not RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="1500" viewBox="0 0 1900 1500"><title>07 Synthesized CIM Interface hardware: command,shared data,low-word andcontrol</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1900" height="1500" fill="white"/><rect x="25" y="95" width="1850" height="1305" fill="#eef9ff" stroke="#004dff" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(950,33,['07 · Synthesized CIM Interface — hardware proposal v1'],28,true,'middle');
txt(950,65,['One outstanding command. Capture → issue → wait for safe completion → hold response. 47 stored bits; no added top-level unit.'],20,false,'middle');
a.push('<path d="M15 125H1840" stroke="#111" stroke-width="2.5"/>');txt(15,113,['CLK (1), shared rising edge'],18,true);
box(90,200,360,150,['Address / command selection','Weight: ws_addr[4:0]','DAMEM write: {0,da_row[3:0]}','DAMEM compute: {0,da_col[3:0]}','DOMEM: {0,dm_addr[3:0]}'],false,17);
wire([[15,250],[90,250]],'address');txt(15,185,['AGU addresses'],17,false,'start',C.address);
wire([[15,320],[90,320]],'control');txt(15,305,['target2 / op2'],17,false,'start',C.control);
box(650,210,370,130,['CMD_REG — 9 bits','TARGET[1:0],OP[1:0],ADDR[4:0]','Capture on ci_req_fire; else hold'],true,18);
wire([[450,270],[650,270]],'address',['CMD_D[8:0]'],475,250);
box(1180,180,350,220,['Captured-command routing','m_target[1:0] / m_op[1:0]','m_addr[4:0]','Select periphery target / operation','Physical WL/PRE/SAE pulses','remain inside custom periphery'],false,18);
wire([[1020,275],[1180,275]],'address');wire([[1530,275],[1890,275]],'address',['→ existing memory periphery','held command/address fields'],1550,220);
// Write source selection, shared transaction/response register, and hold feedback.
box(90,460,330,165,['Write-source mux — 16 bits','Weight: host_w_data[15:0]','DAMEM: fmt_row_data[15:0]','DOMEM: selected CCU half','half = dm_addr[0]'],false,18);
wire([[300,350],[300,410],[250,410],[250,460]],'control',['target/op; DOMEM half-select'],100,402);
wire([[15,505],[90,505]],'data');txt(15,443,['Host16 / formatter16 / CCU32 (separate buses)'],17,false,'start',C.data);
a.push('<path d="M490 440L560 470L560 610L490 640Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>');txt(510,493,['W'],17);txt(510,568,['R'],17);txt(510,616,['Q'],17);
wire([[420,490],[490,490]],'data');
box(650,470,260,120,['DATA_REG[15:0]','Write word OR product16','OR DOMEM high16','Capture only on relevant event'],true,16);
wire([[560,530],[650,530]],'data');
wire([[910,530],[1890,530]],'data',['m_wdata[15:0] → periphery (WRITE only)'],1130,507);dot(960,530);
wire([[960,530],[960,420],[475,420],[475,615],[490,615]],'data');txt(750,408,['Q feedback: hold'],16,false,'start',C.data);
wire([[960,530],[1040,530],[1040,630],[1890,630]],'data',['ci_prod_data[15:0] → CCU; valid only on successful COMPUTE response'],1120,609);
wire([[1890,700],[460,700],[460,565],[490,565]],'data',['m_rdata[15:0] ← periphery: stable at safe-completion capture'],1120,682);
box(650,810,260,100,['LO_REG[15:0]','Capture DOMEM low read','Else hold Q; no payload reset'],true,16);
dot(460,700);wire([[460,700],[460,860],[650,860]],'data');
box(1140,810,260,145,['Raw-word wiring / mask','raw[31:16] = DATA_REG','raw[15:0] = LO_REG','Valid only after high success','No extra 32-bit register'],false,17);
dot(1040,630);wire([[1040,630],[1040,835],[1140,835]],'data');
wire([[910,860],[1140,860]],'data');wire([[1400,875],[1890,875]],'data',['raw_data[31:0] → final postprocess','Hold through POST_REQ / POST_WAIT'],1420,832);
// Control register loops and acceptance/completion qualification.
box(60,1090,480,250,['Event / next-state / enable logic','A = ci_req_valid & ci_req_ready','B = m_req_valid & m_req_ready','C = m_rsp_valid & ready & quiescent','D = ci_rsp_valid & ci_rsp_ready','Decode legal target/op / word half','Capture/hold; no reissue in WAIT','Error ack → HALT; reset to IDLE','Route CCU clear/mac/sub (no FF)'],false,18);
box(650,1110,240,100,['STATE_REG[2:0]','IDLE / ISSUE / WAIT','RESP / HALT'],true,18);
wire([[540,1180],[650,1180]],'control',['STATE_D3'],550,1165);
wire([[890,1160],[960,1160],[960,1050],[540,1050],[540,1110]],'status',['STATE_Q3 feedback'],705,1035);
box(1040,1080,340,150,['Metadata registers — 3 bits','ERROR_REG / LOW_PENDING','RAW_VALID','Capture/clear/hold from events'],true,18);
wire([[540,1250],[1000,1250],[1000,1155],[1040,1155]],'control',['Metadata_D3'],700,1233);
wire([[1380,1155],[1450,1155],[1450,1040],[550,1040],[550,1150],[540,1150]],'status');txt(1110,1024,['Metadata_Q3 feedback'],17);
wire([[1200,1080],[1200,980],[1300,980],[1300,955]],'control',['RAW_VALID'],1210,975);
// Common clock: branches avoid payload/control boxes; no separate clock generator.
for(const[x,y,pin]of[[620,365,[685,340]],[600,615,[685,590]],[610,935,[685,910]],[630,1235,[685,1210]],[1840,1350,[1075,1230]]]){dot(x,125);wire([[x,125],[x,y],[pin[0],y],pin],'status');}
// Named enable bundle split to individual register/mux enable inputs, not wired-OR.
wire([[540,1120],[575,1120],[575,370],[800,370],[800,340]],'control',['Capture / select enables (separate named wires)'],110,387);
dot(575,650);wire([[575,650],[525,650],[525,625]],'control');
dot(575,940);wire([[575,940],[820,940],[820,910]],'control');
// CMD_Q decode belongs to the same control logic; connect actual latched fields.
dot(1100,275);wire([[1100,275],[1100,1010],[565,1010],[565,1140],[540,1140]],'address');
wire([[15,1030],[35,1030],[35,1140],[60,1140]],'control');txt(15,1008,['ci_req_valid / ci_rsp_ready / job_init / invalidate_job / RST_N / TEST_SCAN'],17,false,'start',C.control);
wire([[1890,1060],[1800,1060],[1800,1370],[40,1370],[40,1250],[60,1250]],'status');txt(1580,1085,['m_req_ready / m_idle','m_rsp_valid / m_rsp_error','m_quiescent'],16);
wire([[540,1280],[590,1280],[590,995],[1890,995]],'control',['m_req_valid / m_rsp_ready','→ periphery (separate wires)'],1560,938);
wire([[540,1310],[1890,1310]],'status',['ci_req_ready / ci_idle','ci_rsp_valid / ci_rsp_error','ci_prod_valid / raw_valid','→ controller / consumers'],1480,1190);
wire([[15,1315],[60,1315]],'control');txt(80,1358,['Controller acc_clear / mac_en / ccu_sub'],17,false,'start',C.control);
wire([[540,1330],[590,1330],[590,1385],[1890,1385]],'control',['Masked clear / mac / sub → CCU (separate wires)'],1200,1340);
box(25,1415,1850,50,['CI holds digital results through CCU stalls. Periphery must provide correct sampling, retained weight plane and safe/quiescent completion.'],false,19);
txt(25,1490,['Sources: without_security.docx §§4–6,8,10; current blocks03/04/06 contracts. Shared-register/47-bit design is proposed; custom timing, RTL and scan remain unverified.'],17);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'07-cim-interface-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'07-cim-interface-v1.png')).then(()=>console.log('Rendered CIM interface SVG / PNG'));
