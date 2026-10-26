// ===== CIM model (10/25 baseline): arithmetic, controller-level job trace, host serial time =====
// 算法與排程照 Irene 10/25 的 docs/architecture：B10 DAMEM 選出 16 個 AND 乘積、B11 CCU popcount → << (p+q) → ACC32（q7 減），
// 控制器 25 個狀態、CI 一次一筆、B08 以「時脈計數」產生記憶體 phase。拍數全部是可調參數的估算，不是電路結果。
// Arithmetic and schedule follow Irene's 10/25 docs/architecture: B10 DAMEM gives 16 AND products, B11 CCU does
// popcount → << (p+q) → ACC32 (q7 subtracts); 25-state controller; CI keeps one operation outstanding; B08 counts
// memory phases in clocks. Every cycle count here is an estimate from adjustable parameters, not a circuit result.
const CIMModel = (() => {
  const bit = (v, b) => (v >> b) & 1;
  const toPat = (v, n) => ((v % (1 << n)) + (1 << n)) % (1 << n);
  const ACC_MIN = 16 * 255 * -128;   // −522,240
  const ACC_MAX = 16 * 255 * 127;    //  518,160

  // ---- One dot product S[g,j] = Σ_k A[g,k]·W[j,k]; A: 16 × U8, W: 16 × S8 ----
  // Order inside one result slot: q = 0…7 (weight plane, one Weight-SRAM read each), p = 0…7 (activation bit / DAMEM column).
  function mac(a, w) {
    const A = a.map(v => toPat(v, 8)), Wp = w.map(v => toPat(v, 8));
    const steps = [];
    let acc = 0, lo = 0, hi = 0;
    for (let q = 0; q < 8; q++) {
      const wq = Wp.map(v => bit(v, q));                  // weight_lines[k] = bit q of W[j,k]
      for (let p = 0; p < 8; p++) {
        const ap = A.map(v => bit(v, p));                 // selected cell: column 8g+p of row k
        const doutN = ap.map((x, k) => (x & wq[k]) ? 0 : 1); // raw 9T NAND output
        const prod = doutN.map(d => 1 - d);               // normalized product inside the DAMEM edge
        const lv = [prod];
        while (lv[lv.length - 1].length > 1) {
          const pr = lv[lv.length - 1], nx = [];
          for (let i = 0; i < pr.length; i += 2) nx.push(pr[i] + pr[i + 1]);
          lv.push(nx);
        }
        const count = lv[lv.length - 1][0];               // 0…16, needs 5 bits
        const shift = p + q;                              // 4-bit p+q, 0…14
        const delta = count * (1 << shift);
        const sub = q === 7;                              // signed weight: bit 7 has weight −2^7
        const prev = acc;
        acc = sub ? acc - delta : acc + delta;
        lo = Math.min(lo, acc); hi = Math.max(hi, acc);
        steps.push({ q, p, wq, ap, doutN, prod, lv, count, shift, delta, sub, prev, acc });
      }
    }
    const ref = a.reduce((s, av, k) => s + av * w[k], 0);
    return { steps, y: acc, ref, lo, hi };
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
  //   reuse = extension only (not in the 10/25 MVP): one weight read per (j,q) feeds both g, two accumulators.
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
      for (let s = 0; s < 8; s++) {
        Object.assign(ctx, { slot: s, g: s >> 2, j: s & 3, q: null, p: null });
        push({ st: 'DOT_INIT', acc_clear: 1, plane_init: 1 }, 'ctl');
        for (let q = 0; q < 8; q++) {
          ctx.q = q; ctx.p = null;
          if (s === 0 && q === 0) marks.wread = cyc.length;
          memOp('W_REQ', 'W_WAIT', 'WS', 'R', 8 * ctx.j + q, 'wread');
          for (let p = 0; p < 8; p++) {
            ctx.p = p;
            if (s === 0 && q === 0 && p === 0) marks.prod = cyc.length;
            memOp('P_REQ', 'MAC_WAIT', 'DA', 'C', 8 * ctx.g + p, 'prod', {}, { mac_fire: 1, ccu_sub: q === 7 ? 1 : 0, p_step: p < 7 ? 1 : 0, q_step: p === 7 && q < 7 ? 1 : 0 });
            cnt.mac++;
          }
        }
        writeBack(s);
        push({ st: 'DOT_NEXT', slot_step: s < 7 ? 1 : 0 }, 'ctl');
      }
    } else {
      for (let j = 0; j < 4; j++) {
        Object.assign(ctx, { slot: j, g: 0, j, q: null, p: null });
        push({ st: 'DOT_INIT', acc_clear: 1, plane_init: 1 }, 'ctl');
        for (let q = 0; q < 8; q++) {
          Object.assign(ctx, { q, p: null, g: 0, slot: j });
          if (j === 0 && q === 0) marks.wread = cyc.length;
          memOp('W_REQ', 'W_WAIT', 'WS', 'R', 8 * j + q, 'wread');
          for (let g = 0; g < 2; g++) for (let p = 0; p < 8; p++) {
            Object.assign(ctx, { g, p, slot: 4 * g + j });
            if (j === 0 && q === 0 && g === 0 && p === 0) marks.prod = cyc.length;
            memOp('P_REQ', 'MAC_WAIT', 'DA', 'C', 8 * g + p, 'prod', { acc_sel: g }, { mac_fire: 1, ccu_sub: q === 7 ? 1 : 0 });
            cnt.mac++;
          }
        }
        writeBack(j); writeBack(4 + j);
        push({ st: 'DOT_NEXT', slot_step: j < 3 ? 1 : 0 }, 'ctl');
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

  return { toPat, bit, mac, job, host, opLen, PH, CTRL, ACC_MIN, ACC_MAX };
})();
if (typeof module !== "undefined") module.exports = CIMModel;
if (typeof window !== "undefined") window.CIMModel = CIMModel;
