// ===== CIM model: arithmetic, cycle schedule, chip phases =====
const CIMModel = (() => {
  const toPat = (v, n) => ((v % (1 << n)) + (1 << n)) % (1 << n);
  const sx = (p, n) => (p & (1 << (n - 1))) ? p - (1 << n) : p;
  const sigma = (b, B, wS) => (wS && b === B - 1) ? -1 : 1;

  // Bit-serial MAC exactly as the hardware would do it:
  // DAMEM gives d_i = NAND(x_i bits, w_i[b]) per row; CCU sums d_i (9-bit ext),
  // accumulates MSB-first with A = 2A +/- S, then adds constant C once.
  function constC(n, B, xS, wS) {
    let sumc = 0;
    for (let b = 0; b < B; b++) sumc += sigma(b, B, wS) * (1 << b);
    return (xS ? -n : 255 * n) * sumc;
  }
  function mac(x, w, o) {
    const B = o.B || 8, xS = !!o.xSigned, wS = !!o.wSigned, n = x.length;
    const xp = x.map(v => toPat(v, 8)), wp = w.map(v => toPat(v, B));
    let A = 0;
    const steps = [];
    for (let b = B - 1; b >= 0; b--) {
      const wb = wp.map(v => (v >> b) & 1);
      const u = xp.map((p, i) => (wb[i] ? p : 0));            // what AND would give
      const dout = u.map(v => (~v) & 0xff);                    // what the 9T NAND gives
      const dval = dout.map(d => (xS ? sx(d, 8) : d));
      const S = dval.reduce((a, c) => a + c, 0);
      const P = x.reduce((a, xv, i) => a + (wb[i] ? xv : 0), 0); // true partial product
      const sg = -sigma(b, B, wS);
      const first = b === B - 1;
      const Aprev = A;
      A = first ? sg * S : 2 * A + sg * S;
      const lv = [dval];
      while (lv[lv.length - 1].length > 1) {
        const p = lv[lv.length - 1], q = [];
        for (let i = 0; i < p.length; i += 2) q.push(p[i] + p[i + 1]);
        lv.push(q);
      }
      steps.push({ b, wb, u, dout, dval, S, P, sub: sg < 0, first, Aprev, A, lv });
    }
    const C = constC(n, B, xS, wS);
    const y = A + C;
    const ref = x.reduce((a, xv, i) => a + xv * w[i], 0);
    return { steps, A, C, y, ref, B, xS, wS };
  }

  // ---- Cycle-level list scheduler ----
  // Resources: WS weight-SRAM port, DA DAMEM evaluate+mux, TR CCU tree, AC accumulator adder, DM DOMEM write port
  function schedule(p) {
    const G = p.G, J = p.J ?? 4, B = p.B ?? 8;
    const twr = p.twr, tcim = p.tcim, ttree = p.ttree, tdw = p.tdw;
    const reuse = p.mode !== 'base' && G > 1;
    const useBuf = p.mode === 'buf';
    const depth = p.bufDepth ?? 2;
    const occ = { WS: [], DA: [], TR: [], AC: [], DM: [] };
    const ops = [];
    const isFree = (r, s, d) => { for (let c = s; c < s + d; c++) if (occ[r][c]) return false; return true; };
    function place(op, ready, resv) {
      let s = Math.max(0, ready);
      while (!resv.every(q => q.dur <= 0 || isFree(q.r, s + q.off, q.dur))) s++;
      for (const q of resv) for (let c = s + q.off; c < s + q.off + q.dur; c++) occ[q.r][c] = op;
      op.s = s; op.resv = resv;
      op.e = s + resv.reduce((m, q) => Math.max(m, q.off + q.dur), 0);
      ops.push(op);
      return op;
    }
    const nAcc = reuse ? G : 1;
    const accFree = Array(nAcc).fill(0);
    const accLast = Array(nAcc).fill(null);
    const slots = Array(depth).fill(0);
    const bufEvents = [];
    let latchUsersEnd = 0;
    const cnt = { reads: 0, drives: 0, evals: 0, trees: 0, fins: 0, writes: 0 };

    function CT(j, b, g, R, holdOnly, a, prevC) {
      const first = b === B - 1;
      const daDur = holdOnly ? 0 : tcim;
      const trOff = daDur, acOff = daDur + ttree - 1;
      const accReady = first ? accFree[a] : accLast[a].accE;
      let ready = holdOnly ? prevC.daE : R.e;
      ready = Math.max(ready, accReady - acOff);
      const resv = [];
      if (daDur > 0) resv.push({ r: 'DA', off: 0, dur: daDur });
      resv.push({ r: 'TR', off: trOff, dur: 1 });
      resv.push({ r: 'AC', off: acOff, dur: 1 });
      const sub = !(p.wSigned !== false && b === B - 1);
      const op = place({ k: 'CT', j, b, g, a, first, sub, hold: holdOnly, addr: j * 8 + b }, ready, resv);
      op.daS = op.s; op.daE = op.s + daDur; op.trS = op.s + trOff; op.acS = op.s + acOff; op.accE = op.acS + 1;
      // hold = group-1 DOUT captured in a register, so weight lines are free once DA finished
      op.latchEnd = holdOnly ? prevC.daE : op.daE;
      accLast[a] = op;
      cnt.trees++; if (daDur > 0) cnt.evals++;
      return op;
    }
    function finishChain(j, g, a) {
      const last = accLast[a];
      let readyT;
      if (p.fold) { readyT = last.accE; last.fin = true; }
      else {
        const F = place({ k: 'F', j, g, a }, last.accE, [{ r: 'AC', off: 0, dur: 1 }]);
        readyT = F.e; cnt.fins++;
      }
      let pushT = readyT, slot = -1;
      if (useBuf) {
        let best = 0; for (let i = 1; i < depth; i++) if (slots[i] < slots[best]) best = i;
        slot = best; pushT = Math.max(readyT, slots[slot]);
        accFree[a] = pushT;
      }
      const addr = (g * J + j) * 2;
      const Wl = place({ k: 'W', j, g, half: 'lo', addr }, pushT, [{ r: 'DM', off: 0, dur: tdw }]);
      const Wh = place({ k: 'W', j, g, half: 'hi', addr: addr + 1 }, Wl.e, [{ r: 'DM', off: 0, dur: tdw }]);
      cnt.writes += 2;
      if (useBuf) { slots[slot] = Wh.e; bufEvents.push([pushT, +1], [Wh.e, -1]); }
      else accFree[a] = Wh.e;
    }
    function read(j, b) {
      const R = place({ k: 'R', j, b, addr: j * 8 + b }, latchUsersEnd - twr, [{ r: 'WS', off: 0, dur: twr }]);
      cnt.reads++; cnt.drives++;
      return R;
    }

    if (reuse) {
      for (let j = 0; j < J; j++) {
        for (let b = B - 1; b >= 0; b--) {
          const R = read(j, b);
          let lu = 0, c0 = null;
          for (let g = 0; g < G; g++) {
            const c = CT(j, b, g, R, !!p.hold && g > 0, g, c0);
            if (g === 0) c0 = c;
            lu = Math.max(lu, c.latchEnd);
          }
          latchUsersEnd = lu;
        }
        for (let g = 0; g < G; g++) finishChain(j, g, g);
      }
    } else {
      for (let j = 0; j < J; j++) for (let g = 0; g < G; g++) {
        for (let b = B - 1; b >= 0; b--) {
          const R = read(j, b);
          const c = CT(j, b, g, R, false, 0, null);
          latchUsersEnd = c.latchEnd;
        }
        finishChain(j, g, 0);
      }
    }
    const total = ops.reduce((m, o) => Math.max(m, o.e), 0);
    const busy = {};
    for (const r in occ) busy[r] = occ[r].filter(Boolean).length;
    // buffer occupancy per cycle
    const rb = Array(total + 1).fill(0);
    for (const [t, d] of bufEvents) for (let c = t; c <= total; c++) rb[c] += d;
    return { ops, occ, total, busy, cnt, reuse, useBuf, rb, p: { ...p, G, J, B } };
  }

  // Per-cycle control signals derived from the schedule (for the waveform view)
  function signals(sch) {
    const T = sch.total;
    const z = () => Array(T).fill(null);
    const s = {
      ws_rd_en: z(), ws_addr: z(), wdrv_load: z(), da_en: z(), grp_sel: z(),
      ccu_en: z(), acc_we: z(), acc_sel: z(), ccu_first: z(), ccu_sub: z(), ccu_fin: z(),
      dm_we: z(), dm_addr: z(), rb_cnt: z(), hold_sel: z()
    };
    for (const o of sch.ops) {
      if (o.k === 'R') {
        for (let c = o.s; c < o.e; c++) { s.ws_rd_en[c] = 1; s.ws_addr[c] = o.addr; }
        s.wdrv_load[o.e - 1] = 1;
      } else if (o.k === 'CT') {
        for (let c = o.daS; c < o.daE; c++) { s.da_en[c] = 1; s.grp_sel[c] = o.g; }
        if (o.hold) s.hold_sel[o.trS] = 1;
        s.ccu_en[o.trS] = 1;
        s.acc_we[o.acS] = 1; s.acc_sel[o.acS] = o.a; s.ccu_first[o.acS] = o.first ? 1 : 0; s.ccu_sub[o.acS] = o.sub ? 1 : 0;
        if (o.fin) s.ccu_fin[o.acS] = 1;
      } else if (o.k === 'F') {
        s.ccu_fin[o.s] = 1; s.acc_sel[o.s] = o.a;
      } else if (o.k === 'W') {
        for (let c = o.s; c < o.e; c++) { s.dm_we[c] = 1; s.dm_addr[c] = o.addr; }
      }
    }
    if (sch.useBuf) for (let c = 0; c < T; c++) s.rb_cnt[c] = sch.rb[c];
    return s;
  }

  // ---- Whole-chip phase estimate (rough, parameterised) ----
  function phases(q, macCycles, macSingle) {
    const spi = bits => Math.ceil(bits * q.spiRatio / q.lanes);
    const ovh = 24; // CMD + ADDR + LEN bits per SPI transaction
    const pufEval = q.tmvE * (1 + 32);
    const helper = spi(q.helperBits + ovh);
    const puf = pufEval + helper + q.eccKdf;
    const asconRounds = 12 + 8 * 1 + 8 * 4 + 12;      // init + 1 AD block + 4 CT blocks + final
    const loadBits = 512 + 128 + 128 + 64 + ovh;       // ciphertext + nonce + tag + AD
    const wload = Math.max(spi(loadBits), asconRounds * q.cpr) + 12 * q.cpr + 1;
    const xin = g => spi(128 * g + ovh) + 1;
    const post = g => 2 * 4 * g + 2;
    const out = g => spi((q.outInt8 ? 8 : 32) * 4 * g + ovh);
    return {
      puf, pufEval, helper, eccKdf: q.eccKdf, wload, asconRounds, loadBits,
      xin, post, out, mac: macCycles, macSingle
    };
  }

  return { toPat, sx, mac, constC, schedule, signals, phases };
})();
if (typeof module !== "undefined") module.exports = CIMModel;
if (typeof window !== "undefined") window.CIMModel = CIMModel;
