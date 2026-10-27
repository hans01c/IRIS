// Fixed8 formatter inside the original serializer/formatter. Planning drawing, not RTL.
const fs=require('node:fs'),path=require('node:path');
const sharp=require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES,'sharp') : 'sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1700" height="1160" viewBox="0 0 1700 1160"><title>06 Fixed8 formatter: two byte registers and three-state sequencer</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1700" height="1160" fill="white"/><rect x="25" y="95" width="1650" height="980" fill="#eef9ff" stroke="#004dff" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="#111"/>`);}
function mux(x,y){a.push(`<path d="M${x} ${y}L${x+65} ${y+20}L${x+65} ${y+100}L${x} ${y+120}Z" fill="#b9e5fa" stroke="#004dff" stroke-width="2"/>`);txt(x+15,y+35,['1'],16);txt(x+15,y+95,['0'],16);}
txt(850,33,['06 · Bit Serializer & Data Formatter — fixed8 hardware proposal v1'],27,true,'middle');
txt(850,65,['Read A0[k] → read A1[k] → hold {A1[k],A0[k]} until CI accepts. Two byte registers + 2-bit state = 18 bits.'],20,false,'middle');
a.push('<path d="M15 125H1640" stroke="#111" stroke-width="2.5"/>');txt(15,113,['CLK (1), shared rising edge'],18,true);
wire([[15,185],[280,185],[280,280],[350,280]],'data',['fmt_rdata[7:0] ← input buffer'],15,167);
dot(280,280);wire([[280,280],[280,530],[350,530]],'data');
for(const[y,b]of[[250,0],[500,1]]){
 mux(350,y-5);box(600,y,240,110,[`A${b}_REG[7:0]`,`Capture vector ${b} byte`,'Else hold Q; no payload reset'],true,15);
 wire([[415,y+55],[600,y+55]],'data',['D[7:0]'],465,y+38);
 wire([[840,y+55],[1090,y+55]],'data',[`A${b}_REG Q[7:0]`],880,y+37);dot(900,y+55);
 wire([[900,y+55],[900,y-45],[330,y-45],[330,y+90],[350,y+90]],'data');txt(460,y-57,['Q feedback (hold)'],16,false,'start',C.data);
 dot(520+15*b,125);wire([[520+15*b,125],[520+15*b,y+140],[635,y+140],[635,y+110]],'status');
}
box(1090,280,240,310,['Wire concatenation','row[15:8] = A1_REG','row[7:0] = A0_REG','No extra word register','No arithmetic / shift'],false,18);
box(1390,375,210,110,['Output mask','valid: pass packed row','invalid: drive 16\'d0'],false,17);
wire([[1330,430],[1390,430]],'data');wire([[1600,430],[1690,430]],'data');txt(1400,340,['fmt_row_data[15:0] → CI'],17,false,'start',C.data);
// Small sequencer: all D/Q, clock and capture enables are connected.
box(70,750,480,270,['Next-state / output decode','READ_A0 + valid → READ_A1','READ_A1 + valid → ROW_HOLD','ROW_HOLD + row_accept → READ_A0','No valid / no accept → hold','fmt_rd_en in read states only','fmt_group = 1 only in READ_A1','row_valid from ROW_HOLD'],false,18);
box(740,790,240,100,['STATE_REG[1:0]','00:A0; 01:A1; 10:HOLD','11: reserved'],true,16);
wire([[550,845],[740,845]],'control',['STATE_D[1:0]'],570,830);
wire([[980,845],[1090,845],[1090,720],[550,720],[550,770]],'status',['STATE_Q[1:0] feedback'],700,703);
dot(1010,125);wire([[1010,125],[1010,920],[775,920],[775,890]],'status');
wire([[550,780],[570,780],[570,420],[380,420],[380,365]],'control',['capture_A0 (1)'],380,405);
wire([[550,815],[585,815],[585,675],[380,675],[380,615]],'control',['capture_A1 (1)'],380,660);
wire([[15,655],[70,655],[70,750]],'status');txt(15,637,['fmt_rvalid (1) ← input buffer'],17);
wire([[15,1060],[40,1060],[40,975],[70,975]],'control');txt(60,1046,['format_en / row_accept / job_init / invalidate_job / RST_N / TEST_SCAN (6 named inputs)'],17,false,'start',C.control);
wire([[550,950],[1150,950],[1150,660],[1690,660]],'status',['fmt_row_valid (1) → controller / CI request qualification'],1180,640);
dot(1150,660);wire([[1150,660],[1490,660],[1490,485]],'control');
wire([[550,975],[1690,975]],'address',['fmt_group (1) → AGU: input-vector byte selection'],640,963);
wire([[550,1005],[600,1005],[600,1030],[1690,1030]],'control',['fmt_rd_en (1) → input buffer'],1000,1018);
box(25,1090,1650,50,['CI captures the 16-bit row on row_accept; AGU advances k only after physical write completion. All eight activation bits compute in parallel; AGU steps q7 to q0.'],false,18);
txt(25,1152,['Sources: without_security.docx §4 formatter, §§5/8/10; blocks03–05 peer contracts. Fixed-width row packing and FSM are engineering proposals; no RTL/timing result.'],16);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'06-formatter.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'06-formatter.png')).then(()=>console.log('Rendered formatter SVG / PNG'));
