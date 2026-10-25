// Proposed register-transfer datapath, drawn as hardware rather than build steps.
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'diagrams');
const deps=process.env.CIM_NODE_MODULES||'/Users/ireneli/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const sharp=require(path.join(deps,'sharp'));
const E=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const out=[];const data='#008000',control='#ff0000',read='#004dff';
function text(lines,x,y,{size=20,anchor='middle',color='#111',step=25,bold=false}={}){
 out.push(`<text x="${x}" y="${y}" font-family="Arial,sans-serif" font-size="${size}" text-anchor="${anchor}" fill="${color}" font-weight="${bold?700:400}">${lines.map((s,i)=>`<tspan x="${x}" dy="${i?step:0}">${E(s)}</tspan>`).join('')}</text>`);
}
function box(id,x,y,w,h,lines,{fill='#eafff2',reg=false,size=20}={}){
 out.push(`<g id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="#222" stroke-width="2"/>`);
 text(lines,x+w/2,y+h/2-(lines.length-1)*12+7,{size});
 if(reg)out.push(`<path d="M${x} ${y+h-25} l12 8 l-12 8" fill="none" stroke="#222" stroke-width="2"/>`);
 out.push('</g>');
}
function wire(id,points,color=data,label,pos,opts={}){
 out.push(`<polyline id="${id}" points="${points.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${color}" stroke-width="2.8" marker-end="url(#${color===data?'d':color===control?'c':color===read?'r':'s'})"/>`);
 if(label)text(Array.isArray(label)?label:[label],pos[0],pos[1],{size:18,color,...opts});
}
function dot(x,y,color=data){out.push(`<circle cx="${x}" cy="${y}" r="4.5" fill="${color}"/>`);}
out.push('<svg xmlns="http://www.w3.org/2000/svg" width="2320" height="1010" viewBox="0 0 2320 1010"><title>Proposed digital SRAM-CIM register-transfer datapath</title><desc>Column selector,product capture,popcount,bit significance shifter,add/subtract,accumulator selection and feedback,paired DOMEM write/read service. All named widths are working draft choices.</desc><defs>');
for(const [id,color] of [['d',data],['c',control],['r',read],['s','#111']])out.push(`<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${color}"/></marker>`);
out.push('</defs><rect width="2320" height="1010" fill="white"/>');
text(['Digital hardware datapath — one CCU, 16×16 DAMEM and 16×16 DOMEM'],1160,39,{size:27,bold:true});
text(['Working proposal: unsigned 8-bit activations × signed 8-bit weights; raw sums are signed 32-bit'],1160,72,{size:20});
for(const [x,w,title,color]of[[20,390,'Gray N1 · product selection / capture','#dedede'],[440,1230,'CCU × 1 · combinational logic + accumulator','#8bf2bc'],[1700,600,'Gray N2 + original DOMEM','#dedede']]){
 out.push(`<rect x="${x}" y="110" width="${w}" height="680" rx="14" fill="none" stroke="#555" stroke-width="2" stroke-dasharray="4 4"/><rect x="${x+2}" y="112" width="${w-4}" height="40" rx="10" fill="${color}"/>`);
 text([title],x+w/2,139,{size:19,bold:true});
}
// Selection and capture.
out.push('<path id="COL_MUX" d="M70 285 L170 310 L170 400 L70 425 Z" stroke="#222" stroke-width="2" fill="#dedede"/>');
text(['SELECT /','RESTORE'],118,346,{size:17,step:23});
box('PROD_REG',230,300,140,105,['PROD_REG','[15:0]'],{fill:'#dedede',reg:true});
box('VALID_REG',230,500,140,80,['VALID_REG','1 bit'],{fill:'#dedede',reg:true,size:18});
wire('raw_products',[[0,350],[70,350]],data,['cell_products','[255:0]'],[105,245]);
wire('col_sel',[[120,185],[120,297]],read,['col_sel[3:0]','={g,p}'],[115,177]);
wire('selected_products',[[170,350],[230,350]],data,'16',[200,337]);
wire('capture_enable',[[300,215],[300,300]],control,'cap_en',[340,267]);
wire('valid_set',[[300,260],[390,260],[390,465],[300,465],[300,500]],control,'set',[324,487]);dot(300,260,control);
// CCU arithmetic.
box('POPCOUNT',490,305,140,90,['Σ 16 bits','count[4:0]']);
box('SHIFT',710,305,190,90,['ZERO-EXTEND32','<< shift_amt']);
box('SHIFT_ADD',720,170,160,65,['p + q','4-bit add']);
box('SIGN_CMP',1000,170,120,65,['q == 7','1-bit sub']);
out.push('<path id="ADD_SUB" d="M980 305 L1025 305 L1090 360 L1025 415 L980 415 L1000 360 Z" fill="#eafff2" stroke="#222" stroke-width="2"/>');
text(['+ / −'],1040,367,{size:24});
out.push('<path id="ACC_MUX" d="M1180 265 L1300 300 L1300 540 L1180 575 Z" fill="#eafff2" stroke="#222" stroke-width="2"/>');
text(['4:1','MUX'],1240,440,{size:21});
for(const [y,v]of[[285,'3'],[355,'1'],[430,'2'],[525,'0']])text([v],1197,y+6,{size:17});
box('ACC_REG',1420,305,180,110,['ACC_REG','signed [31:0]'],{reg:true,size:21});
box('SEL_LOGIC',1170,170,300,65,['SEL: clear > load > fire','otherwise hold'],{size:19});
box('ACCEPT_LOGIC',500,500,440,100,['ready = mac_en & ~clear & ~load','mac_fire = prod_valid & ready'],{size:18});
wire('prod_data',[[370,350],[490,350]],data,'prod[15:0]',[430,286]);
wire('count_data',[[630,350],[710,350]],data,'count[4:0]',[672,291]);
wire('delta_data',[[900,350],[940,350],[940,335],[980,335]],data,'delta[31:0]',[942,287]);
wire('p_bits',[[490,195],[720,195]],read,'p[2:0]',[570,183]);
wire('q_bits',[[600,250],[690,250],[690,220],[720,220]],read,'q[2:0]',[620,238]);
wire('q_sign',[[600,250],[960,250],[960,200],[1000,200]],read);dot(600,250,read);
wire('shift_amount',[[800,235],[800,305]],read,'shift_amt[3:0]',[795,277],{anchor:'end'});
wire('subtract',[[1120,200],[1150,200],[1150,255],[1040,255],[1040,305]],control,'sub',[1070,286]);
wire('sum_next',[[1090,360],[1180,355]],data,['next_sum','[31:0]'],[1136,313],{size:16,step:19});
wire('mux_d',[[1300,355],[1420,355]],data,'acc_d[31:0]',[1360,338],{size:16});
wire('zero',[[1110,285],[1180,285]],data,'ZERO32',[1140,277],{anchor:'end',size:17});
wire('select_code',[[1320,235],[1320,252],[1240,252],[1240,282]],control,'sel[1:0]',[1375,267]);
wire('acc_controls',[[1410,155],[1410,170]],control,'acc_clear, acc_load',[1460,162],{anchor:'end',size:16});
wire('acc_feedback',[[1600,355],[1630,355],[1630,630],[940,630],[940,385],[980,385]],data,'acc_q[31:0]',[1450,616]);
wire('hold_feedback',[[1630,630],[1630,665],[1140,665],[1140,525],[1180,525]],data,'hold [31:0]',[1260,651]);dot(1630,630);dot(1630,355);
wire('prod_valid',[[370,540],[500,540]],control,'prod_valid',[432,526]);
wire('mac_controls',[[720,690],[720,600]],control,['mac_en,acc_clear,acc_load','from controller (1 bit each)'],[705,709]);
wire('fire_to_valid_clear',[[940,550],[965,550],[965,745],[300,745],[300,580]],control,'clear on mac_fire',[160,682]);
wire('fire_to_sel',[[965,745],[1360,745],[1360,235]],control);dot(965,745,control);
wire('fire_to_counter',[[1360,745],[1640,745],[1640,820]],'#111','mac_fire → counters / AGU',[1635,847],{anchor:'end'});dot(1360,745,control);
// Paired word service, shown without pretending DOMEM performs arithmetic.
box('WORD_FSM',1740,185,200,65,['WORD_FSM','via CIM / periphery'],{fill:'#dedede',size:17});
box('WRITE_HALF',1740,310,120,100,['LOW / HIGH','16-bit MUX'],{fill:'#dedede',size:17});
box('READ_REG',1740,510,200,100,['READ_REG[31:0]','two 16-bit captures'],{fill:'#dedede',reg:true,size:18});
box('DOMEM',2040,310,200,260,['DOMEM','16 × 16 bits','','wr_data[15:0]','rd_data[15:0]'],{fill:'#d0b9f7',size:20});
wire('result_out',[[1600,355],[1740,355]],data,'result[31:0]',[1670,294]);
wire('write_word',[[1860,355],[2040,355]],data,'wr_word[15:0]',[1950,339]);
wire('read_word',[[2040,535],[1940,535]],read,'rd_word[15:0]',[1980,493],{size:16});
wire('old_sum',[[1940,575],[1980,575],[1980,725],[1100,725],[1100,430],[1180,430]],read,'old_sum[31:0] (CONTINUE)',[1685,711]);
wire('sum_request',[[1700,160],[1800,160],[1800,185]],control,'sum_req,sum_wr,slot[2:0]',[1715,178],{anchor:'start',size:16});
wire('half_sel',[[1800,250],[1800,310]],control,'half_sel',[1845,289]);
wire('read_capture',[[1900,250],[1960,250],[1960,480],[1840,480],[1840,510]],control,'rd_capture',[1860,466]);
wire('dom_addr',[[1940,210],[2140,210],[2140,310]],read,'dom_addr[3:0]',[2110,195]);
wire('dom_req',[[1940,232],[2020,232],[2020,330],[2040,330]],control,'dom_rd / dom_wr',[2140,279]);
wire('macro_done',[[2280,175],[2000,175],[2000,200],[1940,200]],'#111','macro_done / error',[2255,166],{anchor:'end'});
wire('sum_response',[[1940,225],[2270,225],[2270,820]],'#111','sum_done / error → controller',[2260,847],{anchor:'end'});
// Real shared clock wire to each edge-triggered register, as in the reference.
out.push('<circle cx="70" cy="865" r="5" fill="white" stroke="#111" stroke-width="2"/><path d="M75 865 H1720" fill="none" stroke="#111" stroke-width="2.4"/>');
text(['CLK'],35,871,{size:20});
wire('clk_product',[[210,865],[210,388],[230,388]],'#111');
wire('clk_valid',[[210,563],[230,563]],'#111');
wire('clk_acc',[[1400,865],[1400,398],[1420,398]],'#111');
wire('clk_read',[[1720,865],[1720,593],[1740,593]],'#111');
dot(210,865,'#111');dot(210,563,'#111');dot(1400,865,'#111');dot(1720,865,'#111');
// Short, explicit explanations of mux/state semantics.
text(['ACC MUX: 00 hold · 01 next_sum · 10 old_sum · 11 zero'],1080,887,{size:21});
text(['CLK clocks PROD_REG, VALID_REG, ACC_REG and READ_REG; RST_N resets control/valid state and ACC_REG.'],1160,923,{size:19});
text(['During SAVE: mac_en=0; hold ACC_REG until sum_done. SRAM contents are not assumed cleared by reset.'],1160,956,{size:19});
text(['Green=data · blue=address / old-sum readback · red=control · black=status / clock. No CPU or PUF added.'],1160,988,{size:18});
out.push('</svg>');const svg=out.join('\n');fs.writeFileSync(path.join(dir,'ccu-register-datapath.svg'),svg);
sharp(Buffer.from(svg)).png().toFile(path.join(dir,'ccu-register-datapath.png')).then(()=>console.log('Rendered ccu-register-datapath.svg / .png')).catch(e=>{console.error(e);process.exitCode=1;});
