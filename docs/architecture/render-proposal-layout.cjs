// Fixed-position reconstruction of without_security.docx's diagram.
// JSON is the editable source; SVG/PNG and diagrams.net XML are generated.
const fs = require('node:fs');
const path = require('node:path');
const dir=path.join(__dirname,'diagrams');
const model=JSON.parse(fs.readFileSync(path.join(dir,'proposal-layout.json'),'utf8'));
const implementation=process.argv.includes('--implementation');
const hardware=process.argv.includes('--hardware');
const baseline=process.argv.includes('--baseline');
if([implementation,hardware,baseline].filter(Boolean).length>1)throw Error('Choose one view');
const stem=baseline?'original-blocks-hardware':hardware?'digital-hardware-overview':implementation?'implementation-workflow':'proposal-aligned';
let overlay;
if(implementation||hardware||baseline){
 overlay=JSON.parse(fs.readFileSync(path.join(dir,baseline?'original-blocks-overlay.json':hardware?'hardware-overlay.json':'implementation-overlay.json'),'utf8'));
 model.title=overlay.title;
 if(overlay.removeBlocks)model.blocks=model.blocks.filter(b=>!overlay.removeBlocks.includes(b.id));
 const ids=new Set(model.blocks.map(b=>b.id));
 if(baseline)model.edges=model.edges.filter(e=>(ids.has(e.from)||e.from.startsWith('HOST'))&&(ids.has(e.to)||e.to.startsWith('HOST')));
 if(overlay.removeEdges)model.edges=model.edges.filter(e=>!overlay.removeEdges.includes(e.id));
 for(const b of model.blocks)if(overlay.blocks[b.id])b.lines=overlay.blocks[b.id];
 for(const b of model.blocks)if(overlay.blockTitles?.[b.id])b.title=overlay.blockTitles[b.id];
 for(const e of model.edges)if(overlay.edgeLabels[e.id])e.label=overlay.edgeLabels[e.id];
 if(overlay.extraEdges)model.edges.push(...overlay.extraEdges);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const {colours:C}=model;
const bundled=process.env.CIM_NODE_MODULES||'/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const metrics=require(path.join(bundled,'@napi-rs/canvas')).createCanvas(1,1).getContext('2d');
function fitSize(lines,maxWidth,initial,bold=false){
 let size=initial;
 for(;size>16;size-=0.5){metrics.font=`${bold?'bold ':''}${size}px Arial`;if(lines.every(s=>metrics.measureText(s).width<=maxWidth))return size;}
 return size;
}
function text(lines,x,y,opts={}) {
  const size=opts.size||20, step=opts.step||25, anchor=opts.anchor||'middle';
  return `<text x="${x}" y="${y}" fill="${opts.fill||'#111'}" font-family="Arial, sans-serif" font-size="${size}" text-anchor="${anchor}" font-weight="${opts.bold?'700':'400'}">${lines.map((s,i)=>`<tspan x="${x}" dy="${i?step:0}">${esc(s)}</tspan>`).join('')}</text>`;
}
function rect(x,y,w,h,fill,stroke='#004dff',dash=''){
 return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="2" ${dash?`stroke-dasharray="${dash}"`:''}/>`;
}
let out=[`<svg xmlns="http://www.w3.org/2000/svg" width="${model.width}" height="${model.height}" viewBox="0 0 ${model.width} ${model.height}"><title>${esc(model.title)}</title><desc>${baseline?'Original proposal blocks only; no separate capture or bridge. Memory-internal circuits and clock/reset are defined on the companion sheet.':'Same placement and colour scheme as the original proposal. Added capture and DOMEM bridge blocks are gray.'} Counters remain in the connected status-register file. Off-chip host is a testbench for initial verification.</desc><defs>`,
`<linearGradient id="frame" x2="0" y2="1"><stop stop-color="#a9e0f5"/><stop offset="1" stop-color="#eaf8ff"/></linearGradient>`];
for(const [kind,colour] of Object.entries(C)) if(kind!=='new') out.push(`<marker id="arrow-${kind}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 Z" fill="${colour}"/></marker>`);
out.push('</defs>',rect(0,0,2600,1700,'white','white'),rect(170,16,2410,1350,'url(#frame)','#111'),text(['Padframe / I/O pads · ESD · Power Ring (TSMC 65 nm)'],1380,46,{size:24,bold:true}));
const pads=[['CS_N',140],['MOSI',140],['MISO',140],['CLK (system clock)',235],['RST_N',160],['DONE/IRQ',180],['TEST/SCAN',180],['VDD/VSS_DIG (1.0 V*)',350],['VDD/VSS_CIM (1.0 V*)',350],['VDDIO/VSSIO',350]];
let px=205;for(const [name,w] of pads){out.push(rect(px,66,w,54,'#fff0cd','#333'),text([name],px+w/2,100,{size:19}));px+=w+12;}
out.push(rect(180,140,1255,825,'#eef9ff','#004dff'),rect(1450,140,1110,825,'#fff','#ff0000','7 4'),rect(180,990,2380,355,'#ecf8ff','#004dff','7 4'));
out.push(text(['Digital SoC / Control / Top-Level Interconnect (VDD_DIG)'],800,172,{size:23,bold:true}),text(['CIM Macro — GPCIM-inspired (VDD_CIM*)'],2000,172,{size:23,bold:true,fill:'#ff0000'}),text(['On-chip Data Path / Interface / Post-Processing'],2050,1047,{size:22,bold:true}));
for(const e of model.edges){
 const pts=e.points.map(p=>p.join(',')).join(' ');
 out.push(`<polyline id="${esc(e.id)}" data-from="${esc(e.from)}" data-to="${esc(e.to)}" fill="none" stroke="${C[e.kind]}" stroke-width="${e.kind==='data'?4:2.6}" points="${pts}" marker-end="url(#arrow-${e.kind})"/>`);
}
for(const b of model.blocks){
 out.push(`<g id="${b.id}" data-new="${!!b.new}">`,rect(b.x,b.y,b.w,b.h,b.fill,b.stroke));
 const titleSize=fitSize(b.title,b.w-30,b.new?19:21,true),bodySize=fitSize(b.lines,b.w-34,b.new?17:19);
 out.push(text(b.title,b.x+b.w/2,b.y+29,{size:titleSize,step:24,bold:true}));
 const bodyY=b.y+29+24*b.title.length+13;
 out.push(text(b.lines,b.x+17,bodyY,{size:bodySize,step:b.new?24:26,anchor:'start'}),'</g>');
}
for(const e of model.edges)if(e.label){out.push(text(e.label,e.labelAt[0],e.labelAt[1],{size:17,step:22,anchor:e.anchor||'middle',fill:C[e.kind]}));}
// Original legend's blue readback arrow is retained and explicitly distinguished.
out.push(rect(15,1390,700,285,'white','#444'),text(['Legend — original colours / arrow directions'],35,1425,{anchor:'start',size:23,bold:true}));
const legend=[['data','Data: activations / weights / sums'],['address','AGU addresses / timing; old-sum readback as original'],['control','Controller / memory-operation control'],['status','Status / interrupt / accepted-update events']];
legend.forEach(([kind,label],i)=>{const y=1460+i*37;out.push(`<path d="M40 ${y} H95" stroke="${C[kind]}" stroke-width="3" marker-end="url(#arrow-${kind})"/>`,text([label],112,y+6,{anchor:'start',size:18}));});
if(baseline)out.push(text(['Original blocks only — no gray additions'],40,1640,{anchor:'start',size:18,bold:true}));
else out.push(rect(40,1620,36,26,C.new,'#555'),text(['Gray blocks = newly defined interface functions'],92,1640,{anchor:'start',size:18}));
const notes=overlay?.notes||[
'1  Same block arrangement as without_security.docx; no external CPU block.',
'2  Host = off-chip stimulus/readback; use a Verilog testbench first.',
'3  DAMEM / DOMEM are 16 × 16; one CCU; NAND multiply already exists.',
'4  Gray N1 holds selected products; gray N2 assembles / commits sum words.',
'5  Counter events connect to status registers, then serial readback / DONE.',
'6  Weight SRAM keeps original size pending review; timings not measured.',
'*  Supply values carried from proposal; PDK / pad compatibility unverified.'
];
out.push(rect(735,1390,1050,285,'white','#444'),text([overlay?.panelTitle||'Draft changes / scope'],755,1425,{anchor:'start',size:23,bold:true}),text(notes,755,1465,{anchor:'start',size:19,step:28}));
const globalNotes=overlay?.globalNotes||[
'Controller / AGU → CIM Interface',
'→ WL / Pulse Periphery → Memory arrays',
'CLK / RST_N → all sequential digital blocks',
'DONE / IRQ ← controller ← output-ready',
'Counters: run / clear from FSM; update pulse from CCU',
'No direct DAMEM → DOMEM arithmetic bypass',
'Functional diagram, not a completed floorplan / netlist'
];
out.push(rect(1805,1390,775,285,'white','#444'),text([overlay?.globalTitle||'Hierarchy / named global connections'],1825,1425,{anchor:'start',size:23,bold:true}),text(globalNotes,1825,1465,{anchor:'start',size:19,step:28}),'</svg>');
const svg=out.join('\n');fs.writeFileSync(path.join(dir,`${stem}.svg`),svg);
// Portable, drag-editable diagram, preserving absolute positions and waypoint routes.
let cells=['<mxCell id="0"/>','<mxCell id="1" parent="0"/>'];
function vertex(id,x,y,w,h,label,fill,stroke,extra=''){
 cells.push(`<mxCell id="${esc(id)}" value="${esc(label)}" style="rounded=0;whiteSpace=wrap;html=0;fillColor=${fill};strokeColor=${stroke};fontSize=19;align=left;verticalAlign=top;spacing=12;${extra}" vertex="1" parent="1"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`);
}
vertex('chip',170,16,2410,1350,'Padframe / I/O pads / ESD / power ring','#eaf8ff','#111','container=0;');
vertex('digital',180,140,1255,825,'Digital SoC / Control / Top-Level Interconnect','#eef9ff','#004dff','');
vertex('macro',1450,140,1110,825,'CIM Macro — GPCIM-inspired','#ffffff','#ff0000','dashed=1;');
vertex('bottom',180,990,2380,355,'On-chip Data Path / Interface / Post-Processing','#ecf8ff','#004dff','dashed=1;');
px=205;for(const [name,w]of pads){vertex('pad'+px,px,66,w,54,name,'#fff0cd','#333','fontSize=18;align=center;verticalAlign=middle;');px+=w+12;}
vertex('HOST_IN',5,200,150,100,'From host\n(testbench initially)','none','none');
vertex('HOST_OUT',5,590,150,90,'To host\n(results/status)','none','none');
for(const b of model.blocks)vertex(b.id,b.x,b.y,b.w,b.h,[...b.title,'',...b.lines].join('\n'),b.fill,b.stroke,b.new?'fontSize=17;':'');
for(const e of model.edges){
 const mids=e.points.slice(1,-1).map(([x,y])=>`<mxPoint x="${x}" y="${y}"/>`).join('');
 const first=e.points[0],last=e.points.at(-1);
 const from=model.blocks.find(b=>b.id===e.from),to=model.blocks.find(b=>b.id===e.to);
 const ports=(from?`exitX=${(first[0]-from.x)/from.w};exitY=${(first[1]-from.y)/from.h};exitPerimeter=0;`:'')+(to?`entryX=${(last[0]-to.x)/to.w};entryY=${(last[1]-to.y)/to.h};entryPerimeter=0;`:'');
 cells.push(`<mxCell id="edge-${esc(e.id)}" value="${esc((e.label||[]).join('\n'))}" source="${esc(e.from)}" target="${esc(e.to)}" edge="1" parent="1" style="edgeStyle=none;rounded=0;html=0;endArrow=block;strokeColor=${C[e.kind]};strokeWidth=${e.kind==='data'?3:2};fontColor=${C[e.kind]};fontSize=17;labelBackgroundColor=#ffffff;${ports}"><mxGeometry relative="1" as="geometry"><mxPoint x="${first[0]}" y="${first[1]}" as="sourcePoint"/><mxPoint x="${last[0]}" y="${last[1]}" as="targetPoint"/><Array as="points">${mids}</Array></mxGeometry></mxCell>`);
}
vertex('legend',15,1390,700,285,`Legend: green=data; blue=address/timing and original old-sum readback; red=control; black=status. ${baseline?'Original blocks only; no gray additions.':'GRAY=new interface functions.'}`,'white','#444');
vertex('scope',735,1390,1050,285,notes.join('\n'),'white','#444');
vertex('globals',1805,1390,775,285,globalNotes.join('\n'),'white','#444');
fs.writeFileSync(path.join(dir,`${stem}.drawio`),`<?xml version="1.0" encoding="UTF-8"?><mxfile host="app.diagrams.net"><diagram id="mvp-proposal" name="${esc(hardware?'Digital hardware interfaces':implementation?'Implementation workflow':'Proposal-aligned MVP')}"><mxGraphModel dx="2600" dy="1700" grid="1" gridSize="10" page="1" pageWidth="2600" pageHeight="1700"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`);
let sharp;try{sharp=require('sharp');}catch{sharp=require(path.join(bundled,'sharp'));}
sharp(Buffer.from(svg)).png().toFile(path.join(dir,`${stem}.png`)).then(()=>console.log(`Rendered ${stem}.svg / .png / .drawio from fixed layout${overlay?' + view overlay':''}`)).catch(e=>{console.error(e);process.exitCode=1;});
