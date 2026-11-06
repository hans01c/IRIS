// ===== CIM model (10/26 word-parallel revision): arithmetic + handshake schedule =====
// Raw256 (cells give A AND W) -> inverting Group MUX128 -> sixteen NAND bytes -> word adder tree -> ACC32.
// One outstanding CI transaction; clock-counted phases remain estimates, not measured timing.
const CIMModel = (() => {
  const bit = (v, b) => (v >> b) & 1;
  const toPat = (v, n) => ((v % (1 << n)) + (1 << n)) % (1 << n);
  const ACC_MIN = 16 * 255 * -128;   // −522,240
  const ACC_MAX = 16 * 255 * 127;    //  518,160

  // NAND-byte word-parallel contract: the 9T cells give A AND W, and the inverting Group MUX
  // turns each selected 8-bit word into its NAND: 16 words per weight plane.
  // MSB first; fixed U8/S8 uses A=S7, then A=2A-Sq; corrected result=A-4080.
  // Optional signed-mode arguments are reference-model support, not configurable MVP hardware.
  function constC(n, B, xS, wS) {
    let coeff=0;
    for(let q=0;q<B;q++) coeff+=(wS && q===B-1 ? -1:1)*2**q;
    return (xS ? -n:255*n)*coeff;
  }
  function mac(a,w,o={}) {
    const xS=!!o.xSigned,wS=o.wSigned!==false,B=o.B||8;
    const steps=[];let acc=0,lo=0,hi=0;
    for(let q=B-1;q>=0;q--) {
      const wq=w.map(v=>bit(toPat(v,B),q));
      const prod=a.map((v,k)=>(v&255)&(wq[k]?255:0));  // 9T cells: A AND W
      const dout=prod.map(v=>(~v)&255);                 // inverting Group MUX: NAND bytes to the CCU
      const dval=dout.map(v=>xS && v>=128 ? v-256:v);
      const lv=[dval];
      while(lv[lv.length-1].length>1) {
        const prev=lv[lv.length-1],next=[];
        for(let k=0;k<prev.length;k+=2)next.push(prev[k]+prev[k+1]);
        lv.push(next);
      }
      const S=lv[lv.length-1][0],first=q===B-1;
      const sub=!(wS && q===B-1),prev=acc;
      acc=(first?0:2*acc)+(sub?-S:S);
      lo=Math.min(lo,acc);hi=Math.max(hi,acc);
      steps.push({q,b:q,wq,wb:wq,dout,dval,lv,S,prev,Aprev:prev,acc,A:acc,first,sub});
    }
    const C=constC(a.length,B,xS,wS),y=acc+C;
    const ref=a.reduce((t,v,k)=>t+v*w[k],0);
    return {steps,A:acc,C,y,ref,lo,hi,B,xS,wS};
  }

  // ---- Memory-phase sequences (B08 §6) and registered CTRL_Q qualifiers {PRE,WDRV,WWL,RWL,SAE,EVAL,CAP} ----
  const PH = {
    R: ['PREP', 'GAP', 'ACCESS', 'SENSE', 'CAPTURE', 'RELEASE', 'RECOVER'],  // READ (weight / DOMEM)
    C: ['PREP', 'GAP', 'ACCESS', 'SENSE', 'CAPTURE', 'RELEASE', 'RECOVER'],  // DAMEM COMPUTE
    W: ['PREP', 'GAP', 'ACCESS', 'RELEASE', 'RECOVER']                        // WRITE
  };
  const CTRL = {
    R: { PREP: ['PRE'], ACCESS: ['RWL'], SENSE: ['RWL', 'SAE'], CAPTURE: ['RWL', 'SAE', 'CAP'] },        // keeping RWL (H) is cell-dependent
    C: { PREP: ['PRE'], ACCESS: ['EVAL'], SENSE: ['EVAL'], CAPTURE: ['EVAL', 'CAP'] },                    // PRE/EVAL only if the 3T path needs them
    W: { PREP: ['WDRV'], GAP: ['WDRV'], ACCESS: ['WDRV', 'WWL'], RELEASE: ['WDRV'] }
  };
  const phaseLen = (P, ph) => (ph === 'CAPTURE' ? 1 : Math.max(1, Math.round(P[ph.toLowerCase()] ?? 1)));
  // REQ + ISSUE + phases + periphery RESP + CI RESP
  const opLen = (P, op) => 1 + 1 + PH[op].reduce((s, ph) => s + phaseLen(P, ph), 0) + 1 + 1;

  // ---- Whole job, cycle by cycle (controller codes 2…23, i.e. START edge → FINISH) ----
  // P: { prep, gap, access, sense, release, recover, post, publish, reuse }
  //   reuse = optional extension: one weight read per (j,q), two accumulators; not baseline.
  function job(P) {
    const cyc = [];
    const cnt = { wsRead: 0, daWrite: 0, daCompute: 0, dmWrite: 0, dmRead: 0, post: 0, mac: 0, commit: 0, stall: 0 };
    const marks = {};
    const cat = { load: 0, wread: 0, prod: 0, wb: 0, rd: 0, post: 0, ctl: 0 };
    const ctx = { slot: null, g: null, j: null, q: null, p: null, k: null };
    const push = (o, c) => {
      const r = Object.assign({ ci: 'IDLE', ph: 'IDLE', ctrl: [] }, ctx, o);
      r.wait = r.wait ? 1 : 0;
      if (r.wait) cnt.stall++;
      r.cat = c;
      cat[c]++;
      cyc.push(r);
      return r;
    };
    // CI WAIT … RESP part of one transaction (after the request was accepted)
    function service(stWait, base, op, c, onAccept) {
      push({ st: stWait, ...base, ci: 'ISSUE', m_req_valid: 1, m_req_fire: 1, wait: 1 }, c);
      for (const ph of PH[op]) {
        const n = phaseLen(P, ph);
        for (let i = 0; i < n; i++) push({ st: stWait, ...base, ci: 'WAIT', ph, phi: i, ctrl: (CTRL[op][ph] || []), wait: 1 }, c);
      }
      push({ st: stWait, ...base, ci: 'WAIT', ph: 'RESP', m_rsp_valid: 1, m_rsp_fire: 1, quiescent: 1, wait: 1 }, c);
      push({ st: stWait, ...base, ci: 'RESP', ci_rsp_valid: 1, ci_rsp_ready: 1, ci_rsp_fire: 1, ...onAccept }, c);
      if (base.tgt === 'WS') cnt.wsRead++;
      if (base.tgt === 'DA') { if (op === 'W') cnt.daWrite++; else cnt.daCompute++; }
      if (base.tgt === 'DM') { if (op === 'W') cnt.dmWrite++; else cnt.dmRead++; }
    }
    // one CI transaction: REQ state (1 clock, accepted at once because CI is idle) → WAIT state
    function memOp(stReq, stWait, tgt, op, addr, c, extra = {}, onAccept = {}) {
      const base = { tgt, op, addr, ...extra };
      push({ st: stReq, ...base, ci: 'IDLE', ci_req_valid: 1, ci_req_fire: 1 }, c);
      service(stWait, base, op, c, onAccept);
    }
    // 1) fill DAMEM: 16 packed rows {A1[k],A0[k]} built by the formatter (READ_A0 → READ_A1 → ROW_HOLD)
    marks.load = 0;
    for (let k = 0; k < 16; k++) {
      ctx.k = k;
      push({ st: 'DA_REQ', fmt: 'READ_A0', format_en: 1, fmt_rd: 1, inaddr: k, wait: 1 }, 'load');
      push({ st: 'DA_REQ', fmt: 'READ_A1', format_en: 1, fmt_rd: 1, inaddr: 16 + k, wait: 1 }, 'load');
      push({ st: 'DA_REQ', fmt: 'ROW_HOLD', format_en: 1, fmt_valid: 1, ci_req_valid: 1, ci_req_fire: 1, row_accept: 1, tgt: 'DA', op: 'W', addr: k }, 'load');
      service('DA_WAIT', { tgt: 'DA', op: 'W', addr: k }, 'W', 'load', { row_step: 1 });
    }
    ctx.k = null;
    // 2) eight dot products, each followed by a paired low/high DOMEM write
    const writeBack = s => {
      Object.assign(ctx, { slot: s, g: s >> 2, j: s & 3, q: null, p: null });
      if (marks.wb === undefined) marks.wb = cyc.length;
      memOp('LO_WREQ', 'LO_WWAIT', 'DM', 'W', 2 * s, 'wb', { half_sel: 0 });
      memOp('HI_WREQ', 'HI_WWAIT', 'DM', 'W', 2 * s + 1, 'wb', { half_sel: 1 }, { dot_commit: 1 });
      cnt.commit++;
    };
    marks.dot = cyc.length;
    if (!P.reuse) {
      for(let s=0;s<8;s++) {
        Object.assign(ctx,{slot:s,g:s>>2,j:s&3,q:null,p:null});
        push({st:'DOT_INIT',acc_clear:1,plane_init:1},'ctl');
        for(let q=7;q>=0;q--) {
          ctx.q=q;
          if(s===0 && q===7)marks.wread=cyc.length;
          memOp('W_REQ','W_WAIT','WS','R',8*ctx.j+q,'wread');
          if(s===0 && q===7)marks.prod=cyc.length;
          memOp('P_REQ','MAC_WAIT','DA','C',ctx.g,'prod',{},
            {mac_fire:1,ccu_first:q===7?1:0,ccu_sub:q===7?0:1,q_step:q>0?1:0});
          cnt.mac++;
        }
        // ccu_acc is the held combinational A-4080 output; no extra finish clock.
        writeBack(s);push({st:'DOT_NEXT',slot_step:s<7?1:0},'ctl');
      }
    } else {
      // Optional two-accumulator extension, not the baseline RTL.
      for(let j=0;j<4;j++) {
        Object.assign(ctx,{slot:j,g:0,j,q:null,p:null});
        push({st:'DOT_INIT',acc_clear:1,plane_init:1},'ctl');
        for(let q=7;q>=0;q--) {
          Object.assign(ctx,{q,g:0,slot:j});
          if(j===0 && q===7)marks.wread=cyc.length;
          memOp('W_REQ','W_WAIT','WS','R',8*j+q,'wread');
          for(let g=0;g<2;g++) {
            Object.assign(ctx,{g,slot:4*g+j});
            if(j===0 && q===7 && g===0)marks.prod=cyc.length;
            memOp('P_REQ','MAC_WAIT','DA','C',g,'prod',{acc_sel:g},
              {mac_fire:1,ccu_first:q===7?1:0,ccu_sub:q===7?0:1});cnt.mac++;
          }
        }
        writeBack(j);writeBack(4+j);push({st:'DOT_NEXT',slot_step:j<3?1:0},'ctl');
      }
    }
    // 3) final readback + bias/ReLU/shift, one output byte per slot
    Object.assign(ctx, { slot: 0, g: 0, j: 0, q: null, p: null });
    marks.post = cyc.length;
    push({ st: 'POST_INIT', post_init: 1 }, 'ctl');
    for (let s = 0; s < 8; s++) {
      Object.assign(ctx, { slot: s, g: s >> 2, j: s & 3 });
      memOp('LO_RREQ', 'LO_RWAIT', 'DM', 'R', 2 * s, 'rd', { half_sel: 0 });
      memOp('HI_RREQ', 'HI_RWAIT', 'DM', 'R', 2 * s + 1, 'rd', { half_sel: 1 }, { raw_valid_set: 1 });
      push({ st: 'POST_REQ', raw_valid: 1, post_req_valid: 1, post_req_fire: 1 }, 'post');
      const L = Math.max(1, Math.round(P.post ?? 1));
      for (let i = 0; i < L; i++) push({ st: 'POST_WAIT', raw_valid: 1, post_rsp_valid: i === L - 1 ? 1 : 0, post_rsp_fire: i === L - 1 ? 1 : 0, wait: i < L - 1 }, 'post');
      cnt.post++;
      push({ st: 'POST_NEXT', raw_valid: 1, slot_step: s < 7 ? 1 : 0 }, 'post');
    }
    Object.assign(ctx, { slot: null, g: null, j: null });
    marks.end = cyc.length;
    const Lp = Math.max(1, Math.round(P.publish ?? 1));
    for (let i = 0; i < Lp; i++) push({ st: 'PUBLISH', out_publish_valid: 1, publish_fire: i === Lp - 1 ? 1 : 0, wait: i < Lp - 1 }, 'post');
    push({ st: 'FINISH', job_done: 1, input_release: 1 }, 'ctl');
    const stateCycles = {};
    cyc.forEach(r => { stateCycles[r.st] = (stateCycles[r.st] || 0) + 1; });
    return { cyc, total: cyc.length, cnt, cat, marks, stateCycles, P: { ...P },
      opLen: { R: opLen(P, 'R'), C: opLen(P, 'C'), W: opLen(P, 'W') } };
  }

  // ---- Host side: fixed serial frame (B01) — 48 request + 8 turnaround + 40 reply clocks, then CS_N high ≥ 1 clock ----
  function host(q, jobCycles) {
    const frame = 96 + Math.max(1, Math.round(q.idle ?? 1));
    const wload = 32 * frame;                                       // LOAD_W × 32 rows
    const cfg = Math.max(0, Math.round(q.cfgWrites ?? 8)) * frame;  // BIAS0–3, SHIFT0–3 (WR_CSR)
    const xload = 32 * frame;                                       // LOAD_X × 32 bytes
    // START frame: request accepted at edge 49; the job runs; the host polls RD_CSR STATUS once per frame until DONE
    const polls = Math.ceil((jobCycles + 1) / frame);
    const startRun = (1 + polls) * frame;
    const out = 8 * frame;                                          // READ_OUT × 8 bytes
    return { frame, wload, cfg, xload, polls, startRun, job: jobCycles, out };
  }

  return { toPat, bit, mac, constC, job, host, opLen, PH, CTRL, ACC_MIN, ACC_MAX };
})();
if (typeof module !== "undefined") module.exports = CIMModel;
if (typeof window !== "undefined") window.CIMModel = CIMModel;
