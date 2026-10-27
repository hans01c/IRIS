// Original DOMEM expanded. Paper8T A-write/B-read is proposed, not user-confirmed.
const fs=require('node:fs'),path=require('node:path');
const sharp=require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES,'sharp') : 'sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="1460" viewBox="0 0 1900 1460"><title>12 DOMEM16x16: proposed paper8T cell, sequential writes/reads and paired32-bit sums</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1900" height="1460" fill="white"/><rect x="200" y="170" width="1325" height="940" fill="#f6efff" stroke="#7040dd" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18,fill='#d0b9f7',stroke='#7040dd'){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0,both=false){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" ${both?`marker-start="url(#${k})"`:''} marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
function dot(x,y,k='data'){a.push(`<circle cx="${x}" cy="${y}" r="3.5" fill="${C[k]}"/>`);}
txt(950,35,['12 · DOMEM — 16 × 16 bits = eight signed32 sums, stored as low / high row pairs'],26,true,'middle');
txt(950,68,['Proposed cell: paper Fig.4(b) 8T; port A writes, port B reads. All accesses sequential. Cell choice remains open.'],19,false,'middle');
txt(20,105,['Green: data   Blue: addresses / decoded rows   Red: controls   Black: clock. Original DOMEM fill / parent preserved.'],17);
wire([[20,140],[1890,140],[1890,1250],[1605,1250],[1605,1235]],'status',['CLK → existing B08 / CI capture registers; no direct cell clock or reset'],20,129);
wire([[1890,1100],[1605,1100],[1605,1075]],'status');
txt(220,200,['Original DOMEM and its existing local memory periphery — instantiate once'],19,true);
box(655,235,540,80,['Port A: 16 complementary write drivers','Write low16 OR high16 captured by CI'],false,18);
wire([[20,270],[655,270]],'data',['dm_wdata[15:0] ← existing CI DATA128[15:0]'],20,247);
wire([[20,350],[670,350],[670,315]],'control',['dm_wdrv_en ← B08; data held after write WL falls'],20,336);
wire([[925,315],[925,395]],'data',['A: 16 BL / BLB pairs'],965,365);
// One shared address decode, separately gated physical wordline banks.
box(280,445,205,115,['Shared 4 → 16 decode','One captured address','No local address FF'],false,17);
wire([[20,510],[280,510]],'address',['dm_addr[3:0] = {s,h}'],20,484);
wire([[485,500],[550,500]],'address');dot(520,500,'address');
box(550,395,65,360,[],false);txt(582,488,['16','A','write','WL','drivers'],15,true,'middle');
box(1240,395,65,360,[],false);txt(1272,488,['16','B','read','WL','drivers'],15,true,'middle');
wire([[520,500],[520,790],[1415,790],[1415,570],[1305,570]],'address');
txt(570,815,['Same decoded row index; A / B enables are separate and never overlap'],17,false,'start',C.address);
wire([[20,382],[582,382],[582,395]],'control',['dm_wwl_en ← B08'],20,374);
wire([[1875,370],[1272,370],[1272,395]],'control',['dm_rwl_en ← B08'],1445,348);
for(let r=0;r<16;r++){
  wire([[615,406.25+r*22.5],[655,406.25+r*22.5]],'address');
  wire([[1240,406.25+r*22.5],[1195,406.25+r*22.5]],'address');
}
a.push('<rect x="655" y="395" width="540" height="360" fill="#d0b9f7" stroke="#7040dd" stroke-width="2"/>');
for(let r=1;r<16;r++)a.push(`<path d="M655 ${395+r*22.5}H1195" stroke="#9476be" stroke-width="0.8"/>`);
for(let c=1;c<16;c++)a.push(`<path d="M${655+c*33.75} 395V755" stroke="#9476be" stroke-width="0.8"/>`);
a.push('<rect x="690" y="510" width="470" height="120" fill="#f6efff" opacity="0.97"/>');
txt(925,538,['16 rows × 16 proposed 8T cells','row 2s = raw_sum[s][15:0]','row 2s+1 = raw_sum[s][31:16]','Two access ports touch the same stored latch'],18,true,'middle');
txt(225,635,['VDD_CIM / VSS_CIM','power cells and custom periphery.','Reset invalidates results;','it does not erase stored bits.'],17);
// B bitline bundle remains separate from the A write bundle.
wire([[1080,755],[1080,775],[1340,775]],'data',null,0,0,true);
a.push('<path d="M1340 775V1020" fill="none" stroke="#008000" stroke-width="2.8"/>');dot(1340,775);
box(655,845,540,75,['Port B: 16 precharge / equalization channels','All wordlines inactive during precharge'],false,18);
wire([[1195,882],[1340,882]],'data');dot(1340,882);
wire([[20,880],[655,880]],'control',['dm_pre ← B08'],20,859);
txt(1355,925,['B: 16 BL / BLB pairs','32 separate analog nets'],15,false,'start',C.data);
box(655,975,540,90,['Port B: 16 read-sense / restoration channels','Capture only in measured valid window','Sense polarity / sizing / margins need verification'],false,17);
wire([[1340,1020],[1195,1020]],'data');dot(1340,1020);
wire([[20,1020],[655,1020]],'control',['dm_sae ← B08'],20,997);
wire([[1195,1040],[1570,1040]],'data',['dm_sensed[15:0]'],1370,1020);
// Existing register ownership: no extra 32-bit bridge or DOMEM output bank.
box(1570,955,305,120,['Existing B08 RET_HOLD16','Capture before cleanup','Hold through recovery','This register is not duplicated'],true,17,'#ffc06e','#a25200');
wire([[1720,900],[1720,955]],'control',['CAP_DM ← B08'],1580,880);
wire([[1720,1075],[1720,1135]],'data');
box(1570,1135,305,100,['Existing CI LO16 + DATA128[15:0]','Low first, then high','RAW_VALID only for complete pair'],true,17);
wire([[1720,1235],[1720,1300]],'data');txt(1720,1325,['raw_data[31:0] → postprocess','Hold until its output byte is stored'],16,false,'middle',C.data);
// Source/topology clarification inset has no invented transistor-level netlist.
box(1570,220,305,85,['Proposed paper 8T cell','4T latch + two 2T access pairs'],false,17);
txt(1570,440,['Port A: restricted to WRITE','Port B: restricted to READ','Never enable both together.','Neither is assumed read-isolated.','','No A sense / B write periphery','is required for this MVP.','Both access pairs stay in the cell.'],17);
txt(1570,720,['Team domem.js describes','one write / one read port;','its actual cell netlist is unverified.','Cell selection is still a proposal.'],17);
box(200,1175,1325,100,['Write: low → physical completion → high → physical completion → dot_commit','Read: low → CI LO16 → high → CI DATA128[15:0] → signed32 raw word → final postprocess','No new macro FSM / pair-valid bitmap / 32-bit result bank. No direct DAMEM-to-DOMEM arithmetic path.'],false,18);
txt(220,1330,['Example: slot6, sum −6 = 0xFFFFFFFA → row12 = 0xFFFA, row13 = 0xFFFF.','All 16 rows are used. A pair is visible only after completion; it is not an atomic 32-bit SRAM write.'],18);
txt(20,1430,['Sources: without_security.docx §§4–6,8; getPDF.jsp.pdf §II-A (journal1502/PDF3), Figs3/4(b) (journal1503/PDF4); team domem.js; blocks03/04/07/08/11. No RTL/circuit/timing verification claimed.'],16);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'12-domem.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'12-domem.png')).then(()=>console.log('Rendered DOMEM SVG / PNG'));
