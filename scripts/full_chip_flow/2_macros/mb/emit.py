"""Write mac_build.il: layout (fixed coordinates), schematic and symbol (made at run time) of each macro."""

HEAD = r''';; mac_build.il: the memory macros with their periphery, in AL_periph.
;;   dm_macro  DOMEM 16 x 16 (AL_1388_final_project/domem_array16) + 32 WL buffers, precharge, sense amps,
;;             write drivers, PRE / SAE / WE drivers
;;   ws_macro  Weight SRAM 32 x 16 (SJ_1388_final_project/weight_sram_array) + 32 WL buffers, 32 CUTB drivers,
;;             precharge, PUF pull-down, write drivers, sense amps, PRE / PEVAL / WE / SAE drivers
;;   da_macro  DAMEM 16 x 16 + Group MUX (AL_1388_final_project/dagm_macro) + 16 weight-line buffers,
;;             16 WL buffers, 16 write drivers, WE driver; ccu_in<127:0> and grp_sel at the right edge
;; Layout coordinates are fixed (made from mac_dump.txt and checked for shorts, spacing and area before
;; this file was written). Schematic and symbol are made here from the same instance list.
;; Close every AL_periph window first. CIW:
;;   load(simplifyFilename("~/CRN65GP/skill/mac_build.il"))
;;   macBuildAll()

mbLib = "AL_periph"
mbVd  = nil
mbMas = nil
mbWarn = 0

procedure(mbWarnf(msg) mbWarn = mbWarn + 1 printf("mac: WARNING %s\n" msg))

procedure(mbLayName(tf x)
  cond((stringp(x) x) (integerp(x) techGetLayerName(tf x)) (dbobjectp(x) x~>name) (t nil)))

procedure(mbFindVia(tf a b)
  let((hit l1 l2)
    foreach(vd tf~>viaDefs
      unless(hit
        l1 = mbLayName(tf or(vd~>layer1 vd~>layer1Name vd~>layer1Num))
        l2 = mbLayName(tf or(vd~>layer2 vd~>layer2Name vd~>layer2Num))
        when(or(and(l1 == a l2 == b) and(l1 == b l2 == a)) hit = vd)))
    hit))

procedure(mbSetup()
  let((tf)
    tf = techGetTechFile(ddGetObj(mbLib))
    unless(tf error("mac: %s has no technology\n" mbLib))
    mbVd = makeTable("mbVd" nil)
    foreach(p list(list("12" "M1" "M2") list("23" "M2" "M3") list("34" "M3" "M4") list("45" "M4" "M5") list("56" "M5" "M6"))
      mbVd[car(p)] = mbFindVia(tf cadr(p) caddr(p))
      unless(mbVd[car(p)] error("mac: no via between %s and %s\n" cadr(p) caddr(p))))
    mbMas = makeTable("mbMas" nil)
    t))

procedure(mbMaster(lib cell)
  let((k m)
    k = strcat(lib "/" cell)
    m = mbMas[k]
    unless(m
      m = dbOpenCellViewByType(lib cell "layout" nil "r")
      unless(m error("mac: cannot open %s/%s layout\n" lib cell))
      mbMas[k] = m)
    m))

procedure(mbI(cv name lib cell x y)
  dbCreateInst(cv mbMaster(lib cell) name list(x y) "R0"))
procedure(mbR(cv lay x0 y0 x1 y1)
  dbCreateRect(cv list(lay "drawing") list(list(x0 y0) list(x1 y1))))
procedure(mbV(cv vt x y)
  dbCreateVia(cv mbVd[vt] list(x y) "R0"))
procedure(mbP(cv name dir lay x0 y0 x1 y1)
  let((net fig b)
    b = list(list(x0 y0) list(x1 y1))
    net = dbMakeNet(cv name)
    unless(dbFindTermByName(cv name) dbCreateTerm(net name dir))
    fig = dbCreateRect(cv list(lay "pin") b)
    dbCreatePin(net fig)
    dbCreateLabel(cv list(lay "pin") centerBox(b) name "centerCenter" "R0" "stick" 0.1)
    fig))
procedure(mbBnd(cv x0 y0 x1 y1)
  dbCreatePRBoundary(cv list(list(x0 y0) list(x1 y0) list(x1 y1) list(x0 y1))))

;; ------------------------------------------------------------ schematic helpers
procedure(mbBodyBox(m)
  or(let((bs)
       foreach(sh m~>shapes
         when(and(sh~>layerName == "device" sh~>purpose == "drawing" sh~>objType != "label" sh~>bBox)
           bs = cons(sh~>bBox bs)))
       when(bs list(list(apply('min foreach(mapcar b bs leftEdge(b))) apply('min foreach(mapcar b bs bottomEdge(b))))
                    list(apply('max foreach(mapcar b bs rightEdge(b))) apply('max foreach(mapcar b bs topEdge(b)))))))
     m~>bBox))

procedure(mbStep(pc dir len)
  cond(((dir == "L") list(car(pc) - len cadr(pc)))
       ((dir == "R") list(car(pc) + len cadr(pc)))
       ((dir == "B") list(car(pc) cadr(pc) - len))
       (t list(car(pc) cadr(pc) + len))))

procedure(mbHit(a b)
  and(leftEdge(a) <= rightEdge(b) + 0.001 leftEdge(b) <= rightEdge(a) + 0.001
      bottomEdge(a) <= topEdge(b) + 0.001 bottomEdge(b) <= topEdge(a) + 0.001))

procedure(mbStubs(cv inst nets)
  ;; nets: list of (TERMINAL-NAME-UPPERCASE net); a short wire with a net label on each listed pin
  let((body pts done)
    body = dbTransformBBox(mbBodyBox(inst~>master) inst~>transform)
    pts = nil
    foreach(tn nets
      let((tm)
        tm = car(setof(x inst~>master~>terminals upperCase(x~>name) == car(tn)))
        if(tm then
          pts = cons(list(car(tn) cadr(tn) centerBox(dbTransformBBox(car(tm~>pins)~>fig~>bBox inst~>transform))) pts)
        else
          mbWarnf(sprintf(nil "%s (%s) has no terminal %s" inst~>name inst~>cellName car(tn))))))
    foreach(p pts
      let((pc cands seg w)
        pc = nth(2 p)
        cands = sort(list(
                  list("L" abs(car(pc) - leftEdge(body)))   list("R" abs(rightEdge(body) - car(pc)))
                  list("B" abs(cadr(pc) - bottomEdge(body))) list("T" abs(topEdge(body) - cadr(pc))))
                lambda((a b) cadr(a) < cadr(b)))
        foreach(c cands
          unless(seg
            let((p2 bx)
              p2 = mbStep(pc car(c) 0.375)
              bx = list(list(min(car(pc) car(p2)) min(cadr(pc) cadr(p2))) list(max(car(pc) car(p2)) max(cadr(pc) cadr(p2))))
              unless(or(exists(o done mbHit(bx o))
                        exists(q pts and(car(q) != car(p) mbHit(bx list(nth(2 q) nth(2 q))))))
                seg = list(p2 bx)))))
        unless(seg error("mac: no free side for pin %s of %s\n" car(p) inst~>name))
        w = car(schCreateWire(cv "draw" "full" list(pc car(seg)) 0.0625 0.0625 0.0))
        when(w schCreateWireLabel(cv w car(seg) cadr(p) "lowerLeft" "R0" "stick" 0.0625 nil))
        done = cons(cadr(seg) done)))
    length(pts)))

procedure(mbCoreNets(sym map)
  ;; core symbol terminals -> nets: base name mapped, bit range kept (BL_A<15:0> -> bla<15:0>)
  let((res)
    foreach(tm sym~>terminals
      let((nm base suf hit)
        nm = tm~>name
        if(index(nm "<") then
          base = substring(nm 1 strlen(nm) - strlen(index(nm "<")))  suf = index(nm "<")
        else
          base = nm  suf = "")
        hit = assoc(upperCase(base) map)
        if(hit then
          res = cons(list(upperCase(nm) strcat(cadr(hit) suf)) res)
        else
          mbWarnf(sprintf(nil "core terminal %s not mapped" nm)))))
    res))

procedure(mbSchPins(cv pins x0)
  let((ipin opin iopin k pt w m)
    ipin  = dbOpenCellViewByType("basic" "ipin" "symbol" nil "r")
    opin  = dbOpenCellViewByType("basic" "opin" "symbol" nil "r")
    iopin = dbOpenCellViewByType("basic" "iopin" "symbol" nil "r")
    k = 0
    foreach(p pins
      m = cond((cadr(p) == "input" ipin) (cadr(p) == "output" opin) (t iopin))
      pt = list(x0 k * -0.5)
      schCreatePin(cv m car(p) cadr(p) nil pt "R0")
      w = car(schCreateWire(cv "draw" "full" list(pt list(car(pt) + 0.5 cadr(pt))) 0.0625 0.0625 0.0))
      when(w schCreateWireLabel(cv w list(car(pt) + 0.5 cadr(pt)) car(p) "lowerLeft" "R0" "stick" 0.0625 nil))
      k = k + 1)
    k))

procedure(mbSymbolOf(lib cell)
  ;; symbol of a cell; made from its schematic if missing
  unless(ddGetObj(lib cell "symbol")
    printf("mac: making the missing symbol %s/%s from its schematic\n" lib cell)
    unless(errset(schViewToView(lib cell lib cell "schematic" "symbol" "schSchemToPinList" "schPinListToSymbol") t)
      mbWarnf(sprintf(nil "symbol %s/%s not made" lib cell))))
  dbOpenCellViewByType(lib cell "symbol" nil "r"))

procedure(mbSch(cell core coremap cells pins)
  ;; core = (inst lib cell); cells = list of (inst lib cell ((PIN net) ...)); pins = list of (name dir)
  let((cv sym ci bb x0 k n ck)
    cv = dbOpenCellViewByType(mbLib cell "schematic" "schematic" "w")
    unless(cv error("mac: cannot write %s %s schematic (open in a window?)\n" mbLib cell))
    sym = mbSymbolOf(nth(1 core) nth(2 core))
    unless(sym error("mac: no symbol for %s/%s\n" nth(1 core) nth(2 core)))
    ci = dbCreateInst(cv sym car(core) list(0.0 0.0) "R0")
    n = mbStubs(cv ci mbCoreNets(sym coremap))
    bb = ci~>bBox
    x0 = rightEdge(bb) + 4.0
    k = 0
    foreach(d cells
      let((s i)
        s = dbOpenCellViewByType(nth(1 d) nth(2 d) "symbol" nil "r")
        unless(s error("mac: no symbol for %s/%s\n" nth(1 d) nth(2 d)))
        i = dbCreateInst(cv s car(d) list(x0 + mod(k 16) * 3.5 topEdge(bb) - (k / 16) * 3.5) "R0")
        n = n + mbStubs(cv i nth(3 d))
        k = k + 1))
    mbSchPins(cv pins leftEdge(bb) - 4.0)
    ck = schCheck(cv)
    dbSave(cv)
    unless(ddGetObj(mbLib cell "symbol")
      unless(errset(schViewToView(mbLib cell mbLib cell "schematic" "symbol" "schSchemToPinList" "schPinListToSymbol") t)
        mbWarnf(sprintf(nil "%s: symbol not made" cell))))
    list(k + 1 n ck)))

procedure(mbWsOrient()
  ;; the WS layout assumes BL left / BLB right (M2) and WL upper / CUTB middle (M3) in fbc8t
  let((cv res c)
    cv = dbOpenCellViewByType("SJ_1388_final_project" "fbc8t" "layout" nil "r")
    unless(cv error("mac: cannot open SJ_1388_final_project/fbc8t layout\n"))
    foreach(tm cv~>terminals
      foreach(p tm~>pins
        foreach(f or(p~>figs list(p~>fig))
          when(f~>bBox
            c = centerBox(f~>bBox)
            res = cons(list(tm~>name f~>layerName car(c) cadr(c)) res)))))
    res))
'''


def fnum(v):
    s = '%.4f' % v
    s = s.rstrip('0').rstrip('.')
    if s in ('-0', ''):
        s = '0'
    if '.' not in s:
        s += '.0'
    return s


def lay_proc(L):
    out = ['procedure(mbLay_%s()' % L.name, '  let((cv)',
           '    cv = dbOpenCellViewByType(mbLib "%s" "layout" "maskLayout" "w")' % L.name,
           '    unless(cv error("mac: cannot write %s %s layout (open in a window?)\\n" mbLib "%s"))' % ('%s', '%s', L.name)]
    for i in L.insts:
        out.append('    mbI(cv "%s" "%s" "%s" %s %s)' % (i.name, i.cell.lib, i.cell.cell, fnum(i.x), fnum(i.y)))
    for lay, b, net in L.rects:
        out.append('    mbR(cv "%s" %s %s %s %s)' % (lay, fnum(b[0]), fnum(b[1]), fnum(b[2]), fnum(b[3])))
    for vt, x, y, net in L.vias:
        out.append('    mbV(cv "%s" %s %s)' % (vt, fnum(x), fnum(y)))
    for name, d, lay, b in L.pins:
        out.append('    mbP(cv "%s" "%s" "%s" %s %s %s %s)' % (name, d, lay, fnum(b[0]), fnum(b[1]), fnum(b[2]), fnum(b[3])))
    p = L.prb
    out.append('    mbBnd(cv %s %s %s %s)' % (fnum(p[0]), fnum(p[1]), fnum(p[2]), fnum(p[3])))
    out.append('    dbSave(cv)')
    out.append('    list(length(cv~>instances) length(cv~>shapes) length(cv~>vias) length(cv~>terminals)')
    out.append('         rightEdge(cv~>bBox) - leftEdge(cv~>bBox) topEdge(cv~>bBox) - bottomEdge(cv~>bBox))))')
    return '\n'.join(out)


def sch_proc(L, pins):
    core = L.insts[0]
    cm = ' '.join('list("%s" "%s")' % (k.upper(), v) for k, v in L.core_map.items())
    out = ['procedure(mbSch_%s(coremap)' % L.name, '  ;; coremap: core terminal base name -> macro net base name',
           '  mbSch("%s" list("%s" "%s" "%s") coremap' % (L.name, core.name, core.cell.lib, core.cell.cell),
           '    list(']
    for i in L.insts[1:]:
        nets = ' '.join('list("%s" "%s")' % (k.upper(), v) for k, v in sorted(i.conn.items()))
        out.append('      list("%s" "%s" "%s" list(%s))' % (i.name, i.cell.lib, i.cell.cell, nets))
    out.append('    )')
    out.append('    list(' + ' '.join('list("%s" "%s")' % (n, d) for n, d in pins) + ')))')
    out.append('mbMap_%s = list(%s)' % (L.name, cm))
    return '\n'.join(out)


def bus_pins(L):
    """macro pins grouped into buses: name<msb:0> with the direction"""
    import re
    seen = {}
    order = []
    for name, d, lay, b in L.pins:
        m = re.match(r'(.+)<(\d+)>$', name)
        base = m.group(1) if m else name
        if base not in seen:
            seen[base] = [d, []]
            order.append(base)
        if m:
            seen[base][1].append(int(m.group(2)))
    res = []
    for base in order:
        d, bits = seen[base]
        if bits:
            res.append(('%s<%d:0>' % (base, max(bits)), d))
        else:
            res.append((base, d))
    return res


TAIL = r'''
procedure(macBuildAll()
  let((r o ok wsmap)
    mbWarn = 0
    foreach(cv dbGetOpenCellViews() when(cv~>libName == mbLib errset(dbPurge(cv))))
    unless(ddGetObj(mbLib) error("mac: library %s not found\n" mbLib))
    mbSetup()
    printf("\n=== mac: memory macros in %s ===\n" mbLib)
    ;; ---- WS array orientation check (fbc8t terminals)
    o = mbWsOrient()
    ok = t
    wsmap = mbMap_ws_macro
    foreach(e o
      cond(
        (and(car(e) == "WL" cadr(e) == "M3") when(abs(nth(3 e) - 2.10) > 0.2 ok = nil))
        (and(car(e) == "CUTB" cadr(e) == "M3") when(abs(nth(3 e) - 1.385) > 0.2 ok = nil))
        (and(car(e) == "BL" cadr(e) == "M2")
           when(abs(nth(2 e) - 2.625) < 0.2
             printf("mac: fbc8t BL is the right M2 line: BL / BLB names swapped in the ws_macro schematic\n")
             wsmap = list(list("WL" "wl") list("CUTB" "cutb") list("BL" "blb") list("BLB" "bl") list("VDD" "VDD") list("VSS" "VSS"))))))
    printf("mac: fbc8t pins %L\n" o)
    ;; ---- DOMEM
    printf("mac: dm_macro layout ...\n")
    r = mbLay_dm_macro()
    printf("     instances %d, shapes %d, vias %d, pins %d, size %.3f x %.3f um\n" nth(0 r) nth(1 r) nth(2 r) nth(3 r) nth(4 r) nth(5 r))
    printf("mac: dm_macro schematic ...\n")
    r = mbSch_dm_macro(mbMap_dm_macro)
    printf("     instances %d, wires %d, check (errors warnings) %L, symbol %s\n" nth(0 r) nth(1 r) nth(2 r)
           if(ddGetObj(mbLib "dm_macro" "symbol") "yes" "NO"))
    ;; ---- WS
    if(ok then
      printf("mac: ws_macro layout ...\n")
      r = mbLay_ws_macro()
      printf("     instances %d, shapes %d, vias %d, pins %d, size %.3f x %.3f um\n" nth(0 r) nth(1 r) nth(2 r) nth(3 r) nth(4 r) nth(5 r))
      printf("mac: ws_macro schematic ...\n")
      r = mbSch_ws_macro(wsmap)
      printf("     instances %d, wires %d, check (errors warnings) %L, symbol %s\n" nth(0 r) nth(1 r) nth(2 r)
             if(ddGetObj(mbLib "ws_macro" "symbol") "yes" "NO"))
    else
      mbWarnf("fbc8t WL / CUTB are not where the WS layout expects them: ws_macro not built - check mac_dump.txt"))
    ;; ---- DAMEM + Group MUX
    printf("mac: da_macro layout ...\n")
    r = mbLay_da_macro()
    printf("     instances %d, shapes %d, vias %d, pins %d, size %.3f x %.3f um\n" nth(0 r) nth(1 r) nth(2 r) nth(3 r) nth(4 r) nth(5 r))
    printf("mac: da_macro schematic ...\n")
    r = mbSch_da_macro(mbMap_da_macro)
    printf("     instances %d, wires %d, check (errors warnings) %L, symbol %s\n" nth(0 r) nth(1 r) nth(2 r)
           if(ddGetObj(mbLib "da_macro" "symbol") "yes" "NO"))
    printf("mac: warnings %d\n" mbWarn)
    printf("mac: next: DRC and LVS on %s dm_macro, ws_macro and da_macro\n" mbLib)
    t))
'''


def write(path, lays):
    parts = [HEAD]
    for L in lays:
        parts.append(';; ============================================================ %s' % L.name)
        parts.append(lay_proc(L))
        parts.append(sch_proc(L, bus_pins(L)))
    parts.append(TAIL)
    with open(path, 'w') as f:
        f.write('\n'.join(parts) + '\n')
