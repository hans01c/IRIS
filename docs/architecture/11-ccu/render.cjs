// Editable logical hardware diagram. Circuit/RTL signoff is not implied.
// 2026-10-29 (Ana): adder-tree widths match the verified ccu.v (8 -> 12 bits, S[11:0]).
const fs=require('node:fs'),path=require('node:path');
const sharp=require(process.env.CIM_NODE_MODULES?path.join(process.env.CIM_NODE_MODULES,'sharp'):'sharp');
const a=[];const C={data:'#21805a',ctrl:'#2a60aa',timing:'#8358b4',clock:'#243746'};
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,s,size=21,bold=false,color='#243746',anchor='start'){a.push(`<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" font-weight="${bold?700:400}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`);}
function box(x,y,w,h,title,lines=[],owner='irene'){
 const colors={irene:['#f8e0cf','#b85418'],alex:['#f8edcb','#946b08'],ana:['#d6ede0','#1f7a54'],hans:['#e7e0f6','#6a4db3'],jiawei:['#d8e5f6','#2a60aa'],mix:['#eee','#64748b']};
 const[f,c]=colors[owner];a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${f}" stroke="${c}" stroke-width="2"/>`);txt(x+16,y+31,title,25,true,c);lines.forEach((s,i)=>txt(x+16,y+65+27*i,s,20));
 if(lines.length && 65+27*(lines.length-1)>h-8)throw Error('Text overflow: '+title);
}
function line(p,k='data',label='',x=0,y=0,arrow=true){a.push(`<polyline points="${p.map(v=>v.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="${k==='data'?3.2:2.2}" stroke-linejoin="round"${arrow?` marker-end="url(#${k})"`:''}/>`);if(label)txt(x,y,label,20,false,C[k]);}
function start(w,h,title){a.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(title)}</title><defs>`);for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);a.push(`</defs><rect width="${w}" height="${h}" fill="white"/>`);txt(45,46,title,31,true);}
function finish(name){a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,name+'.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,name+'.png')).then(()=>console.log('Rendered '+name)).catch(e=>{console.error(e);process.exitCode=1;});}

start(1680,960,'11 · CCU — sixteen NAND bytes → word sum → 32-bit accumulation');
txt(45,85,'Fixed U8 activations / S8 weights · eight accepted weight planes q7→q0 per result',22);
box(80,230,300,180,'CI DATA128',['16 raw NAND bytes','ci_prod_valid / ready','Hold through stalls'],'mix');
box(480,230,340,180,'Word adder tree',['16 × 8-bit words (unsigned)','8 → 9 → 10 → 11 → 12 bits','OUT S[11:0]'],'ana');
box(930,230,340,220,'ACC32',['q7: A ← S','q6..0: A ← 2A − S','Update only on mac_fire','Hold through both DOMEM writes'],'ana');
box(1390,230,240,180,'Correction',['result = A − 4080','signed32 output'],'ana');
line([[380,320],[480,320]],'data','128',403,300);
line([[820,320],[930,320]],'data','12 → 32',835,300);
line([[1270,320],[1390,320]],'data','32',1310,300);
line([[1510,410],[1510,530],[1090,530]],'data','ccu_acc[31:0] → CI → two 16-bit DOMEM writes',930,570);
box(80,650,740,170,'Controller handshake / metadata',['IN CLK, RST_N, TEST_SCAN, acc_clear, mac_en','ccu_first=(q==7); ccu_sub=(q!=7)','mac_fire = ci_prod_valid && ccu_prod_ready'],'jiawei');
line([[650,650],[650,500],[1090,500],[1090,450]],'ctrl');
txt(820,140,'Corrected output is valid for writeback only after q0 acceptance',20);
txt(45,875,'The correction is combinational; it is not an extra accepted plane or an asserted one-clock timing result.',22);
txt(45,915,'One accumulator · synthesized Verilog · no partial-sum loop or duplicate result bank in the baseline.',22);
finish('11-ccu');
