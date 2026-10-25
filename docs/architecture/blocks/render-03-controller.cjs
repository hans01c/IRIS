// Expansion of original controller only. Hardware/state specification drawing, not RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const dir=__dirname,C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
let a=['<svg xmlns="http://www.w3.org/2000/svg" width="1850" height="1150" viewBox="0 0 1850 1150"><title>03 Accelerator controller: hardware v1</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1850" height="1150" fill="white"/><rect x="135" y="95" width="1550" height="865" fill="#fff1f6" stroke="#ef4d83" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,lines,size=19,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${lines.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,lines,reg=false){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f8c5d6" stroke="#ef4d83" stroke-width="2"/>`);txt(x+w/2,y+29,lines,19,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(pts,k='data',label=null,x=0,y=0){a.push(`<polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.5" marker-end="url(#${k})"/>`);if(label)txt(x,y,label,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
txt(925,34,['03 · Accelerator Controller / Command Sequencer — hardware proposal v1'],27,true,'middle');
txt(925,66,['Single-clock FSM · one outstanding memory operation · eight 16-term U8×S8 dot products · reset/reload after fault'],19,false,'middle');
box(220,185,375,195,['IDLE / access guards','Accept START only when data ready','Host LOAD_W / LOAD_X only idle','Reject wrong sequential address','No command queue']);
box(700,220,350,160,['Next-state logic','state_Q + accepted events','+ AGU last flags','→ state_D[4:0]']);
box(700,465,350,110,['STATE_REG[4:0]','25 states; reset → IDLE'],true);
box(1190,390,390,230,['Control-output decode','Memory target / op / valid','Response ready; CCU enable/clear','AGU init / step; half select','Formatter / post / publish controls','Counter / status event outputs']);
box(220,485,375,125,['Response / event qualification','req_fire = valid & ready','rsp_fire = valid & ready','Never advance twice on a stall']);
wire([[15,225],[220,225]],'control',['start_fire ← CSR'],20,208);
wire([[15,290],[220,290]],'status',['data/bank readiness','host requests'],20,253);
wire([[595,265],[650,265],[650,270],[700,270]],'status',['accepted command'],600,251);
wire([[15,525],[220,525]],'status',['CI ready / rsp_valid','rsp_error'],20,482);
wire([[15,590],[220,590]],'status',['fmt_row_valid / CCU','post / output handshakes'],20,548);
wire([[595,540],[665,540],[665,330],[700,330]],'status',['accepted completion'],465,425);
wire([[15,425],[635,425],[635,365],[700,365]],'address',['AGU flags: last_row / last_p / last_q / last_slot'],20,407);
wire([[875,380],[875,465]],'data',['D[4:0]'],887,422);
wire([[1050,520],[1120,520],[1190,520]],'data',['Q[4:0]'],1060,502);dot(1120,520);
wire([[1120,520],[1120,160],[875,160],[875,220]],'data',['state feedback'],900,145);
wire([[595,345],[640,345],[640,800],[1640,800]],'status',['start_ready / host_ready / host_error → CSR / serial'],700,785);
wire([[595,580],[675,580],[675,645],[1350,645],[1350,620]],'status',['qualified events'],750,630);
// Distinct output bundles. Controller does not carry array data or physical pulse shapes.
wire([[1580,430],[1820,430]],'control',['CI:target2,op2,valid','rsp_ready'],1585,390);
wire([[1580,480],[1820,480]],'control',['CCU:acc_clear,mac_en,sub'],1585,465);
wire([[1580,530],[1820,530]],'control',['AGU:init/step,half_sel'],1585,515);
wire([[1580,580],[1820,580]],'control',['format/post/publish handshakes'],1585,564);
wire([[1390,620],[1390,710],[1815,710]],'status',['job_active / service_busy / job_done','dot_commit / wait_tick / error_event → CSR'],1420,665);
wire([[1120,520],[1120,755],[1640,755]],'status',['state_code[7:0] = {000,Q[4:0]} → CSR'],1170,740);
// Real clock and reset terminals on the actual state register.
wire([[15,695],[735,695],[735,575]],'status',['CLK (1), rising edge'],20,677);
wire([[15,750],[935,750],[935,575]],'control',['RST_N (1), synchronous active-low'],20,733);
// Original completion/interrupt output, no duplicate IRQ state register.
box(1170,850,425,65,['DONE_IRQ = (done_flag | error_flag)','and !TEST_SCAN'],false);
wire([[740,885],[1170,885]],'status',['sticky flags ← CSR'],755,870);wire([[1595,885],[1820,885]],'status',['DONE/IRQ pad'],1620,866);
wire([[15,835],[1110,835],[1110,660],[1320,660],[1320,620]],'control',['TEST_SCAN (1)'],20,817);
wire([[1110,660],[1110,205],[1030,205],[1030,220]],'control');dot(1110,660);
wire([[1110,835],[1665,835],[1665,935],[1465,935],[1465,915]],'control');dot(1110,835);
txt(210,920,['Loop counters / addresses stay in AGU. Data registers stay in buffers, SRAM/periphery, CCU and CIM Interface.'],19);
box(25,990,1800,105,['Operation order: load DAMEM → clear CCU → weight read → product/accumulate → two DOMEM writes → next dot product','After all 8 sums: read DOMEM low/high → postprocess → write 8 output bytes → publish → DONE','On reported service error: invalidate current job → FAULT; no new operation until RST_N + reload.'],false);
txt(25,1132,['Source: without_security.docx §§2–8,10. Exact FSM/handshake schedule is our proposed design; no RTL or physical timing verification yet.'],17);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(dir,'03-controller-v1.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(dir,'03-controller-v1.png')).then(()=>console.log('Rendered controller hardware SVG / PNG'));
const states=[
[0,'IDLE','Qualify START or host load; LOAD_X completes in buffer','START→DA_REQ; accepted LOAD_W→HOST_W_WAIT'],
[1,'HOST_W_WAIT','Accept one weight-write response; success advances completed-load count','success→IDLE; error→FAULT'],
[2,'DA_REQ','format_en; DA write valid only with row data valid','request accepted→DA_WAIT'],
[3,'DA_WAIT','Wait for completed DAMEM row write; advance k only on success','last_row→DOT_INIT; else→DA_REQ'],
[4,'DOT_INIT','Clear accumulator; reset p/q for current result slot','→W_REQ'],
[5,'W_REQ','Weight SRAM read request','accepted→W_WAIT'],
[6,'W_WAIT','Accept completed weight read; keep selected weight plane held','success→P_REQ'],
[7,'P_REQ','DAMEM compute request for selected column / weight plane','accepted→MAC_WAIT'],
[8,'MAC_WAIT','Accept successful product response only when CCU ready; one mac_fire','p<7→P_REQ; p=7,q<7→W_REQ; p=q=7→LO_WREQ'],
[9,'LO_WREQ','Write accumulator low16; half_sel0','accepted→LO_WWAIT'],
[10,'LO_WWAIT','Wait for physically completed low-word write','success→HI_WREQ'],
[11,'HI_WREQ','Write held accumulator high16; half_sel1','accepted→HI_WWAIT'],
[12,'HI_WWAIT','Wait for high-word completion; success emits dot_commit','success→DOT_NEXT'],
[13,'DOT_NEXT','Advance result slot if more; never clear CCU before both writes','last_slot→POST_INIT; else→DOT_INIT'],
[14,'POST_INIT','Reset shared slot index to0 for final-result readout','→LO_RREQ'],
[15,'LO_RREQ','Read DOMEM low16; half_sel0','accepted→LO_RWAIT'],
[16,'LO_RWAIT','Capture successful low half inside existing CIM Interface','success→HI_RREQ'],
[17,'HI_RREQ','Read DOMEM high16; half_sel1','accepted→HI_RWAIT'],
[18,'HI_RWAIT','Capture high half / assemble signed32 inside CIM Interface','success→POST_REQ'],
[19,'POST_REQ','Present stable raw sum and channel metadata to postprocess','accepted→POST_WAIT'],
[20,'POST_WAIT','Accept completion only after processed byte is stored in output bank','success→POST_NEXT'],
[21,'POST_NEXT','Advance slot after its output byte is stored','last_slot→PUBLISH; else→LO_RREQ'],
[22,'PUBLISH','Publish complete8-byte output bank using valid/ready','accepted→FINISH'],
[23,'FINISH','One job_done and input_release pulse; final counted job cycle','→IDLE'],
[24,'FAULT','All new requests and MAC updates disabled; wait for reset','RST_N→IDLE; reload required']
];
fs.writeFileSync(path.join(dir,'03-controller-states.json'),JSON.stringify(states.map(([code,name,outputs,next])=>({code,name,outputs,next})),null,2)+'\n');
fs.writeFileSync(path.join(dir,'03-controller-state-table.md'),'# Controller state table\n\nGenerated planning table; service errors in response states override success transitions.\n\n|Code|State|Action|Success transition|\n|---|---|---|---|\n'+states.map(([id,n,o,t])=>`|${id}|${n}|${o}|${t}|`).join('\n')+'\n');
