// DAMEM logical hardware view. No transistor schematic or measured timings implied.
const fs=require('node:fs'),path=require('node:path');
const sharp=require(process.env.CIM_NODE_MODULES ? path.join(process.env.CIM_NODE_MODULES,'sharp') : 'sharp');
const C={data:'#008000',address:'#004dff',control:'#d00000',status:'#111'};
const a=['<svg xmlns="http://www.w3.org/2000/svg" width="1900" height="1450" viewBox="0 0 1900 1450"><title>10 DAMEM16x16: activation storage, independent NAND outputs and one-CCU selection</title><defs>'];
for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);
a.push('</defs><rect width="1900" height="1450" fill="white"/><rect x="235" y="170" width="1270" height="1050" fill="#fff2df" stroke="#a25200" stroke-width="2" stroke-dasharray="7 5"/>');
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,ls,size=18,bold=false,anchor='start',fill='#111'){a.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" font-weight="${bold?700:400}" text-anchor="${anchor}" fill="${fill}">${ls.map((s,i)=>`<tspan x="${x}" dy="${i?25:0}">${esc(s)}</tspan>`).join('')}</text>`);}
function box(x,y,w,h,ls,reg=false,size=18,fill='#ffc06e',stroke='#a25200'){a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>`);txt(x+w/2,y+28,ls,size,true,'middle');if(reg)a.push(`<path d="M${x+25} ${y+h}l10 -13l10 13" fill="white" stroke="#111" stroke-width="1.8"/>`);}
function wire(ps,k='data',ls=null,x=0,y=0){a.push(`<polyline points="${ps.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="2.4" marker-end="url(#${k})"/>`);if(ls)txt(x,y,ls,17,false,'start',C[k]);}
txt(950,35,['10 · DAMEM — 16 × 16 activation cells with existing 3T NAND multiplication'],27,true,'middle');
txt(950,67,['LOAD: sixteen 16-bit rows. COMPUTE: select sixteen 8-bit NAND words for one CCU; preserve raw polarity.'],20,false,'middle');
txt(25,108,['Green: data   Blue: address / selection   Red: control   Black: clock / status   Gray: newly detailed internal selection'],17);
wire([[20,142],[1890,142],[1890,1210],[1605,1210],[1605,1195]],'status',['CLK → existing B08 capture / CI registers; SRAM cells have no direct clock/reset'],25,132);
wire([[1890,1105],[1605,1105],[1605,1080]],'status');
txt(260,197,['Original DAMEM + its existing local write periphery'],20,true);
// Array and write circuitry: retain original orange fill.
box(655,235,550,90,['16 complementary BL / BLB write drivers','Full-row writes: one captured 16-bit word'],false,18);
wire([[20,265],[655,265]],'data',['da_wdata[15:0] ← captured CI word'],20,245);
wire([[20,340],[925,340],[925,325]],'control',['da_wdrv_en ← B08; data setup / hold surrounds write WL'],20,330);
wire([[925,325],[925,375]],'data',['16 BL / BLB pairs'],945,362);
box(285,425,205,125,['4 → 16 decoder','Write row only','No local address FF'],false,18);
box(535,375,75,360,[],false,16);txt(572,485,['16','write','WL','drivers'],16,true,'middle');
wire([[20,480],[285,480]],'address',['row_addr[3:0] ← CI'],20,461);
wire([[490,485],[535,485]],'address');
wire([[20,395],[535,395]],'control',['da_wwl_en ← B08'],20,381);
for(let k=0;k<16;k++)wire([[610,386.25+k*22.5],[655,386.25+k*22.5]],'address');
a.push('<rect x="655" y="375" width="550" height="360" fill="#ffc06e" stroke="#a25200" stroke-width="2"/>');
for(let r=1;r<16;r++)a.push(`<path d="M655 ${375+r*22.5}H1205" stroke="#b87836" stroke-width="0.8"/>`);
for(let c=1;c<16;c++)a.push(`<path d="M${655+c*34.375} 375V735" stroke="#b87836" stroke-width="0.8"/>`);
a.push('<path d="M930 375V735" stroke="#a25200" stroke-width="3"/><rect x="685" y="505" width="490" height="100" fill="#fff2df" opacity="0.97"/>');
txt(930,532,['256 cells: each 6T store + proposed 3T NAND','Row k stores { A1[k], A0[k] }','Each cell has its own DOUT; no shared-output short'],18,true,'middle');
txt(790,763,['col 15 … 8: A1'],18,true,'middle');txt(1060,763,['col 7 … 0: A0'],18,true,'middle');
wire([[1480,555],[1205,555]],'data');txt(1230,420,['weight_lines[15:0]','← existing B08 W_HOLD','+ 16 buffers','One distinct weight bit / row','Each line drives 16 cells'],17,false,'start',C.data);
txt(265,626,['VDD_CIM / VSS_CIM','power every cell and','custom peripheral circuit.','Reset invalidates metadata;','it does not erase SRAM.'],17);
wire([[930,735],[930,820]],'data',['256 independent NAND outputs','dout_n[k,c] = NOT(A[k,c] AND weight[k])'],975,792);
box(655,820,550,115,['Group MUX: 128 parallel 2:1 selectors','Select A0 or A1: eight columns per row','OUT words[8*k +: 8] = dout[16*k + 8*g +: 8]'],false,18,'#dedede','#555');
wire([[20,875],[655,875]],'address',['grp_sel = g ← held compute address bit 0'],20,852);
wire([[1205,875],[1370,875],[1370,1015],[1570,1015]],'data',['words[127:0] · raw NAND'],1220,960);
box(1570,950,305,130,['Existing B08 RET_HOLD128','Capture before cleanup','Hold through recovery','Widen existing capture bank'],true,18);
wire([[1720,890],[1720,950]],'control',['Capture enable ← B08'],1530,867);
wire([[1720,1080],[1720,1130]],'data',['128'],1735,1110);
box(1570,1130,305,65,['Existing CI DATA128'],true,18,'#d0b9f7','#7040dd');
wire([[1720,1195],[1720,1235]],'data');txt(1720,1260,['ci_prod_data[127:0] → CCU','Hold valid until accepted'],17,false,'middle',C.data);
txt(680,1030,['Group selection preserves all 8 bits of each selected row.','No per-row bit selector; no NAND-to-AND normalization.','Compute phases and capture are controlled by existing B08.'],18);
// Cell inset is explicitly a functional abstraction, not an invented transistor schematic.
box(1570,220,305,85,['Cell[k,c]: functional view','Actual circuit: paper Fig.4(a)'],false,17);
box(1590,345,265,80,['6T storage: A / A_bar','WL and BL/BLB write access'],false,17);
wire([[1720,425],[1720,475]],'data',['A'],1735,455);
box(1590,475,265,85,['Existing 3T NAND path','NOT (A AND weight[k])'],false,17);
wire([[1530,520],[1590,520]],'data');txt(1530,595,['weight[k]'],16,false,'start',C.data);
wire([[1720,560],[1720,635]],'data',['Independent DOUT[k,c]'],1540,670);
txt(1530,715,['No extra multiplier.','No assumed precharge/eval pin','inside the paper cell.','Restoration / loading / timing','remain circuit-validation work.'],17);
txt(260,1164,['Write decoder/drivers shown here are the same local B08 periphery; instantiate once.','Gray Group MUX follows the array; raw 256-bit DOUT stays on-chip. Clock only capture/control registers.'],18);
box(235,1290,1270,90,['LOAD → complete all 16 rows → retain weight plane → select group g → settle → capture 128 bits → safe response → CCU','8 accepted weight planes / result; 64 / job; 128 useful scalar MACs. Counts are not elapsed clock cycles.'],false,18);
a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,'10-damem.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,'10-damem.png')).then(()=>console.log('Rendered DAMEM SVG / PNG'));
