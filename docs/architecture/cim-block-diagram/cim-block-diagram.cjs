// Run: node docs/architecture/cim-block-diagram/cim-block-diagram.cjs
// Editable logical hardware diagram. Circuit/RTL signoff is not implied.
const fs=require('node:fs'),path=require('node:path');
const sharp=require(process.env.CIM_NODE_MODULES?path.join(process.env.CIM_NODE_MODULES,'sharp'):'sharp');
const bounds=[];const blocks=new Map();const a=[];const C={data:'#21805a',ctrl:'#2a60aa',timing:'#8358b4',clock:'#243746'};
const esc=s=>String(s).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function txt(x,y,s,size=21,bold=false,color='#243746',anchor='start'){a.push(`<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" font-weight="${bold?700:400}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`);}
function box(x,y,w,h,title,lines=[],owner='irene'){
 const colors={irene:['#f8e0cf','#b85418'],alex:['#f8edcb','#946b08'],ana:['#d6ede0','#1f7a54'],hans:['#e7e0f6','#6a4db3'],jiawei:['#d8e5f6','#2a60aa'],mix:['#eee','#64748b']};
 const[f,c]=colors[owner];a.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${f}" stroke="${c}" stroke-width="2"/>`);txt(x+16,y+31,title,29,true,c);lines.forEach((s,i)=>txt(x+16,y+65+27*i,s,20));
 if(lines.length && 65+27*(lines.length-1)>h-8)throw Error('Text overflow: '+title);
}
function line(p,k='data',label='',x=0,y=0,arrow=true){p=p.map(([px,py])=>{const b=bounds.find(b=>py===b.oldBottom && px>=b.x && px<=b.x+b.w);return [px,b?b.bottom:py]});a.push(`<polyline points="${p.map(v=>v.join(',')).join(' ')}" fill="none" stroke="${C[k]}" stroke-width="3" stroke-linejoin="round"${k==='ctrl'?' stroke-dasharray="9 6"':''}${arrow?` marker-end="url(#${k})"`:''}/>`);if(label)txt(x,y,label,20,false,C[k]);}
function start(w,h,title){a.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><title>${esc(title)}</title><defs>`);for(const[k,c]of Object.entries(C))a.push(`<marker id="${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="${c}"/></marker>`);a.push(`</defs><rect width="${w}" height="${h}" fill="white"/>`);txt(45,46,title,31,true);}
function finish(name){a.push('</svg>');const svg=a.join('\n');fs.writeFileSync(path.join(__dirname,name+'.svg'),svg);sharp(Buffer.from(svg)).png().toFile(path.join(__dirname,name+'.png')).then(()=>console.log('Rendered '+name)).catch(e=>{console.error(e);process.exitCode=1;});}

// Size [N] denotes a bit width, including [1] for each scalar control.
function io(x,y,w,h,title,size,inputs,outputs,owner){
 const oldBottom=y+h;h=178+34*(inputs.length+outputs.length);
 bounds.push({x,w,oldBottom,bottom:y+h});blocks.set(title,{x,y,w,h});
 box(x,y,w,h,title,[],owner);txt(x+18,y+70,size,23);
 let yy=y+110;txt(x+18,yy,'Input:',25,true);yy+=34;
 for(const v of inputs){txt(x+22,yy,'• '+v,24);yy+=34;}
 yy+=12;txt(x+18,yy,'Output:',25,true);yy+=34;
 for(const v of outputs){txt(x+22,yy,'• '+v,24);yy+=34;}
 if(yy-34>y+h-15)throw Error('Ports exceed '+title);
}
start(2900,2460,'CIM — block inputs, outputs and controls');
txt(45,90,'[N] = number of bits; [1] = one control wire. Each connection is labelled with its data or control width.',24);
// Same nine blocks, colours and relative placement; more space for explicit port lists.
io(90,260,460,480,'Weight SRAM','32 × 16 bits · 8T normal mode',[
 'ws_wdata[16]','ws_addr[5]','ws_rd_en[1], ws_wr_en[1]',
 'ws_pre[1], ws_sae[1], ws_we[1]'],['ws_rdata[16]'],'alex');
io(660,260,430,480,'Weight holder / driver','16-bit enabled register + drivers',[
 'ws_rdata[16]','CLK[1], RST_N[1]','wdrv_load[1]'],['weight_lines[16]'],'irene');
io(1220,260,710,480,'DAMEM','16 × 16 cells · 9T = 6T store + 3T AND',[
 'da_wdata[16]','da_row[4]','weight_lines[16]',
 'da_wdrv_en[1], da_wwl_en[1]'],['dout[256] (A AND W)'],'irene');
io(1220,930,710,265,'Group MUX','128 × 2:1 inverting multiplexers',[
 'dout[256]','grp_sel[1]'],['words[128] (sixteen NAND bytes)'],'mix');
io(1220,1360,710,440,'CCU','16 × 8-bit adder tree; 1 × ACC32',[
 'ci_prod_data[128] (captured words)','ci_prod_valid[1]',
 'CLK[1], RST_N[1], TEST_SCAN[1]','acc_clear[1], mac_en[1]',
 'ccu_first[1], ccu_sub[1]'],[
 'ccu_acc[32]','ccu_prod_ready[1], mac_fire[1]'],'ana');
io(1220,2020,710,390,'DOMEM','16 × 16 bits · SRAM cell choice pending',[
 'dm_wdata[16]','dm_addr[4], dm_rd_en[1], dm_wr_en[1]',
 'dm_pre[1], dm_sae[1], dm_we[1]'],['dm_rdata[16]'],'hans');
io(90,1440,900,580,'Pulse / phase generator','1 clock-counted phase FSM; counter width TBD',[
 'CLK[1], RST_N[1], TEST_SCAN[1]',
 'm_req_valid[1], m_rsp_ready[1]',
 'm_target[2], m_op[2], m_addr[5]'],[
 'ws_pre[1], ws_sae[1], ws_we[1]',
 'da_wdrv_en[1], da_wwl_en[1]',
 'dm_pre[1], dm_sae[1], dm_we[1]',
 'wdrv_load[1], capture_en[1]',
 'm_req_ready[1], m_rsp_valid[1], m_rsp_error[1]',
 'm_idle[1], m_quiescent[1]'],'hans');
io(2110,260,620,1210,'Sequencer / control','1 job controller + address counters (overview)',[
 'CLK[1], RST_N[1], TEST_SCAN[1]',
 'req_valid[1], req_op[8], req_addr[8]',
 'req_wdata[32]','ccu_acc[32], mac_fire[1]',
 'dm_rdata[16]','m_req_ready[1], m_rsp_valid[1]',
 'm_rsp_error[1], m_idle[1], m_quiescent[1]'],[
 'ws_addr[5], ws_rd_en[1], ws_wr_en[1]',
 'wdrv_load[1]','da_row[4]',
 'grp_sel[1]','acc_clear[1], mac_en[1]',
 'ccu_first[1], ccu_sub[1]',
 'dm_addr[4], dm_rd_en[1], dm_wr_en[1]',
 'm_req_valid[1], m_rsp_ready[1]',
 'm_target[2], m_op[2], m_addr[5]',
 'req_ready[1], req_error[1], rd_data[32]',
 'DONE_IRQ[1]'],'jiawei');
io(2110,1740,620,620,'Serial / configuration','RX48 + TX40; CSR storage as configured',[
 'CLK[1], RST_N[1], TEST_SCAN[1]',
 'CS_N[1], MOSI[1]',
 'req_ready[1], req_error[1], rd_data[32]',
 'scan_out[1]'],[
 'MISO[1], scan_in[1]',
 'req_valid[1], req_op[8], req_addr[8]',
 'req_wdata[32]',
 'host_w_data[16], host_x_data[8]'],'jiawei');
// ALL OVERVIEW DRAWING RULES LIVE HERE (not external styling):
// 1. Data inputs terminate on LEFT; every source output starts on RIGHT.
// 2. Control/address/timing inputs terminate on TOP, approaching vertically down.
// 3. Orthogonal routing only; all connections use a 3px stroke.
// 4. Data green solid; logical control blue dashed; timing purple solid.
// 5. Every connection has an explicit width; labels sit in routing corridors.
// 6. Content-derived block heights, 24px port font, 29px bold titles.
// 7. Legend is a bounded bottom-left panel. Original nine-block placement retained.
// 8. route() validates source/destination sides and rejects routes through blocks.
const RULES={stroke:3,dataInput:'left',controlInput:'top',output:'right',legend:'bottom-left'};
function port(name,side,offset){
 const b=blocks.get(name);if(!b)throw Error('Unknown block '+name);
 return side==='right'?[b.x+b.w,b.y+offset]:side==='left'?[b.x,b.y+offset]:[b.x+offset,b.y];
}
function route(src,so,dst,di,kind,via,label,lx,ly){
 const first=port(src,'right',so), side=kind==='data'?'left':'top', last=port(dst,side,di);
 const ps=[first,...via,last];
 if(ps[1][0]<=first[0]||ps[1][1]!==first[1])throw Error('Output must leave right: '+label);
 const before=ps.at(-2);
 if(side==='left'&&(before[0]>=last[0]||before[1]!==last[1]))throw Error('Data must enter left: '+label);
 if(side==='top'&&(before[1]>=last[1]||before[0]!==last[0]))throw Error('Control must enter top: '+label);
 for(let i=1;i<ps.length;i++){
  const [x1,y1]=ps[i-1],[x2,y2]=ps[i];if(x1!==x2&&y1!==y2)throw Error('Nonorthogonal '+label);
  for(const [name,b]of blocks){
   const hit=x1===x2 ? x1>b.x&&x1<b.x+b.w&&Math.max(Math.min(y1,y2),b.y)<Math.min(Math.max(y1,y2),b.y+b.h)
    :y1>b.y&&y1<b.y+b.h&&Math.max(Math.min(x1,x2),b.x)<Math.min(Math.max(x1,x2),b.x+b.w);
   if(hit)throw Error('Route crosses '+name+': '+label);
  }
 }
 line(ps,kind,label,lx,ly);
}
route('Weight SRAM',230,'Weight holder / driver',230,'data',[[600,490]],'16 bits',560,470);
route('Weight holder / driver',230,'DAMEM',230,'data',[[1150,490]],'16 bits',1140,470);
route('DAMEM',280,'Group MUX',115,'data',[[1960,540],[1960,770],[1180,770],[1180,1045]],'256 bits',1510,750);
route('Group MUX',180,'CCU',144,'data',[[1960,1110],[1960,1250],[1180,1250],[1180,1504]],'128 data + valid[1] / ready[1]',1400,1230);
route('CCU',300,'DOMEM',144,'data',[[1960,1660],[1960,1890],[1180,1890],[1180,2164]],'32-bit result → two 16-bit writes',1400,1870);
route('DOMEM',210,'Sequencer / control',330,'data',[[2000,2230],[2000,590],[2070,590]],'',0,0);
a.push('<text x="1980" y="1130" transform="rotate(-90 1980 1130)" font-family="Arial" font-size="20" fill="#21805a">16-bit readback</text>');
// Serial/controller exchanges are two directed bundles so port sides stay explicit.
route('Serial / configuration',160,'Sequencer / control',440,'data',[[2760,1900],[2760,1170],[2085,1170],[2085,700]],'Request: 49 bits',2280,1150);
route('Sequencer / control',600,'Serial / configuration',180,'data',[[2790,860],[2790,1630],[2080,1630],[2080,1920]],'Response: 34 bits',2280,1610);
// Shared overview control corridor (distinct logical nets, not shorted wires).
// End at the final top port; the two branch paths also obey top entry.
route('Sequencer / control',540,'DOMEM',540,'ctrl',[[2820,800],[2820,110],[2050,110],[2050,1960],[1760,1960]],'Control: 15 separate bits',2220,95);
function controlBranch(name,offset,railY,label){
 const end=port(name,'top',offset);
 if(railY>=end[1])throw Error('Control branch must approach from above');
 line([[2050,railY],[end[0],railY],end],'ctrl',label,end[0]+15,railY-20);
}
controlBranch('DAMEM',540,210,'row[4]');
controlBranch('Group MUX',540,870,'select[1]');
controlBranch('CCU',540,1300,'CCU controls[4]');
txt(1775,1940,'DOMEM controls[6]',20,false,C.ctrl);
route('Pulse / phase generator',170,'Weight SRAM',210,'timing',[[1100,1610],[1100,130],[300,130]],'SRAM phases: 3 × 1 bit',440,115);
route('Pulse / phase generator',230,'DAMEM',100,'timing',[[1120,1670],[1120,220],[1320,220]],'DAMEM write: 2 × 1 bit',770,205);
route('Pulse / phase generator',290,'DOMEM',100,'timing',[[1080,1730],[1080,1940],[1320,1940]],'DOMEM phases: 3 × 1 bit',650,1975);
// The load/packing channel is a single existing overview path, not extra hardware.
route('Serial / configuration',300,'Weight SRAM',144,'data',[[2850,2040],[2850,170],[60,170],[60,404]],'Load / packing: 16-bit words',500,155);
route('Serial / configuration',300,'DAMEM',144,'data',[[2850,2040],[2850,170],[1170,170],[1170,404]],'Activation row: 16 bits',1190,195);
// All explanatory text is contained in the bottom-left legend.
a.push('<rect x="90" y="2080" width="900" height="330" rx="8" fill="#f5f7fa" stroke="#64748b" stroke-width="2"/>');
txt(115,2120,'Legend / routing rules',27,true);
txt(115,2162,'Data enters LEFT · outputs leave RIGHT · controls enter TOP',23);
txt(115,2200,'Green: data · Blue dashed: control · Purple: timing',23);
txt(115,2238,'Every line is 3 px; [N] means N bits, not a Verilog index.',23);
txt(115,2276,'Control corridor groups separate nets; crossings are not joins.',23);
txt(115,2314,'CLK / reset apply to logic, not the SRAM storage cells.',23);
txt(115,2352,'Capture / writeback stays in existing interface logic.',23);
txt(115,2390,'PRE / SAE / WE timing still requires circuit verification.',23);
finish('cim-block-diagram');
