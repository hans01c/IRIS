// Original periphery expanded: clock-counted control plus local custom drivers/capture.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="1500" viewBox="0 0 1900 1500"><title>08 Clock-counted memory phase control and WL/weight drivers</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1900" height="1500" fill="white"/><rect x="25" y="95" width="1850" height="1310" fill="#fff3df" stroke="#a25200" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#ffc06e" stroke="#a25200" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(950,33,['08 · WL Drivers & Pulse Generator — clock-counted hardware proposal v1'],27,true,'middle');
txt(950,65,['Original periphery: RTL phase control + custom line drivers/sensing/capture. No delay-chain trims; timing counts remain uncharacterized.'],19,false,'middle');
a.push('<path d="M15 125H1840" stroke="#111" stroke-width="2.5"/>');txt(15,113,['CLK (1), shared rising edge'],18,true);
box(90,200,420,260,['Phase / event / next-state logic','CI target2,op2,addr5 held stable','Accept → PREP → GAP → ACCESS','Read/compute: SENSE → CAPTURE','Then RELEASE → RECOVER → RESP','BOOT before IDLE; error → HALT','Next state / counter / CTRL_D','m_req_valid / m_rsp_ready'],false,18);
wire([[15,250],[90,250]],'address');txt(15,181,['CI command / handshakes'],17,false,'start',C.address);
wire([[15,445],[90,445]],'control');txt(15,489,['RST_N / TEST_SCAN'],17,false,'start',C.control);
box(610,250,230,110,['PH_STATE[3:0]','11 states; reset → BOOT','State feedback / safe decode'],true,16);
wire([[510,310],[610,310]],'control');
wire([[840,305],[950,305],[950,165],[300,165],[300,200]],'status',['State Q feedback'],620,153);
box(90,510,420,150,['Duration lookup / terminal compare','Constants N(target,op,phase) ≥ 1','last = (PH_COUNT == N − 1)','CW from maximum required count','No runtime trim CSR'],false,18);
wire([[300,460],[300,510]],'control');
box(610,480,230,110,['PH_COUNT[CW−1:0]','Clear on phase entry','Else increment / hold'],true,17);
wire([[510,425],[580,425],[580,545],[610,545]],'control');
wire([[840,545],[920,545],[920,610],[510,610]],'status');
wire([[510,650],[540,650],[540,445],[510,445]],'status',['last'],515,636);
box(1040,205,240,140,['CTRL_Q[6:0]','Registered phase qualifiers','PRE,WDRV,WWL,RWL','SAE,EVAL,CAP','No raw decode → wordline'],true,16);
wire([[510,355],[1000,355],[1000,275],[1040,275]],'control');
box(1040,410,240,170,['Address / target wiring','5→32 Weight row decode','4→16 DAMEM write decode','4→16 DOMEM row decode','da_col_sel[3:0]','Gate by selected target/op'],false,16);
wire([[510,380],[960,380],[960,450],[1040,450]],'address');
const banks=[
 [190,'Weight SRAM local periphery',['ws_wl[31:0]','ws_pre / ws_sae / ws_wdrv_en','Write word16 → BL/BLB drivers']],
 [370,'DAMEM local periphery',['da_wwl[15:0] / da_wdrv_en','da_pre / da_eval if cell requires','da_col_sel[3:0]; full-row writes']],
 [550,'DOMEM local periphery',['dm_wwl[15:0],dm_rwl[15:0]','dm_pre / dm_sae / dm_wdrv_en','Write word16 → port adapter']]
];
for(const[y,title,ls]of banks){box(1400,y,350,140,[title,...ls],false,16);wire([[1750,y+70],[1890,y+70]],'control');}
wire([[1280,275],[1340,275],[1400,275]],'control');dot(1340,275);
wire([[1340,275],[1340,445],[1400,445]],'control');dot(1340,445);wire([[1340,445],[1340,625],[1400,625]],'control');
wire([[1280,510],[1380,510],[1380,300],[1400,300]],'address');dot(1380,510);
wire([[1380,510],[1380,480],[1400,480]],'address');dot(1380,480);wire([[1380,510],[1380,660],[1400,660]],'address');
wire([[15,715],[1360,715],[1360,320],[1400,320]],'data',['m_wdata[15:0] ← CI; stable through write and release'],15,703);dot(1360,715);
wire([[1360,500],[1400,500]],'data');dot(1360,500);wire([[1360,680],[1400,680]],'data');dot(1360,680);
// Separate capture enables preserve the different weight/result lifetimes.
box(1040,600,240,100,['Capture / target qualify','CAP_W: Weight READ','CAP_R: DOMEM / products'],false,17);
dot(1300,275);wire([[1300,275],[1300,650],[1280,650]],'control');
wire([[1150,580],[1150,600]],'address');
box(610,740,230,110,['W_HOLD[15:0]','Capture CAP_W only','Hold across 8 p operations'],true,17);
wire([[15,795],[610,795]],'data',['ws_sensed[15:0] ← Weight SRAM sense path'],15,776);
box(1040,740,240,110,['16 weight-line buffers','Mask if !W_VALID','Each drives 16 NAND inputs','Include wire/parasitic load'],false,16);
wire([[840,795],[1040,795]],'data');dot(965,795);
wire([[1280,795],[1890,795]],'data',['weight_lines[15:0] → DAMEM','Weight inputs; NOT write wordlines'],1320,755);
wire([[1040,650],[990,650],[990,710],[730,710],[730,740]],'control');
box(610,900,230,120,['Return-source mux16','DOMEM sensed data','or selected DAMEM','logical products'],false,17);
wire([[15,950],[610,950]],'data',['dm_sensed16 / da_product_selected16','(separate input buses)'],15,913);
box(1040,940,240,110,['RET_HOLD[15:0]','Capture CAP_R before release','Hold through recovery/response'],true,14);
wire([[840,955],[950,955],[950,995],[1040,995]],'data');
wire([[1280,670],[1310,670],[1310,900],[1180,900],[1180,940]],'control');
box(610,1040,230,110,['Metadata — 2 bits','W_VALID / ERROR_Q','Reset / capture / invalidate'],true,16);
wire([[510,440],[550,440],[550,1095],[610,1095]],'control');
wire([[840,1095],[925,1095],[925,475],[525,475],[525,430],[510,430]],'status');dot(900,1095);
wire([[900,1095],[900,710],[1200,710],[1200,740]],'control');
dot(990,650);wire([[990,650],[990,470],[520,470],[520,420],[510,420]],'control');
// Logical status decode reuses state/control/metadata, not extra status registers.
box(1040,1200,350,160,['Response / status decode','Read: W_HOLD or RET_HOLD','Write/error data = 0','RESP holds valid until accepted','Quiescent only after recovery'],false,18);
wire([[965,795],[965,1260],[1040,1260]],'data');
wire([[1280,995],[1450,995],[1450,1150],[1300,1150],[1300,1200]],'data');
dot(925,1095);wire([[925,1095],[1000,1095],[1000,1320],[1040,1320]],'status');
wire([[510,390],[560,390],[560,1185],[1150,1185],[1150,1200]],'control');
dot(1300,650);wire([[1300,650],[1320,650],[1320,1175],[1250,1175],[1250,1200]],'control');
wire([[1390,1280],[1890,1280]],'data',['m_rdata[15:0] → CI'],1430,1260);
wire([[1390,1340],[1890,1340]],'status',['m_req_ready / m_idle / m_rsp_valid','m_rsp_error / m_quiescent → CI'],1420,1305);
for(const[x,y,pin]of[[570,380,[645,360]],[565,615,[645,590]],[1020,375,[1075,345]],[575,875,[645,850]],[1800,1080,[1075,1050]],[585,1175,[645,1150]]]){dot(x,125);wire([[x,125],[x,y],[pin[0],y],pin],'status');}
box(60,1200,800,170,['Read/compute: PREP → GAP → ACCESS → SENSE → CAPTURE → RELEASE → RECOVER','Write: PREP → GAP → ACCESS → RELEASE → RECOVER','All phase widths must satisfy measured MINIMUM and MAXIMUM windows.','Response waiting keeps access controls OFF; captured words stay held.','RET_HOLD sampling precedes safe completion; CI absorbs later CCU stalls.'],false,17);
box(25,1420,1850,50,['45 + CW proposed stored bits. Exact cells, polarities, sensing, phase counts and clock period require circuit/post-layout verification.'],false,19);
txt(25,1490,['Sources: without_security.docx §§4–5,8,10; team pulse-gen/wl-driver; textbook §§12.2.1,12.2.3. User selects clock-counted phases first. No timing/circuit result claimed.'],17);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'08-memory-periphery-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'08-memory-periphery-v1.png')).then(()=>console.log('Rendered periphery SVG / PNG'));
