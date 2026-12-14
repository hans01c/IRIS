;; pa_cells.il (v4): schematic, symbol and layout of the memory periphery cells, all generated.
;; Cells (circuits and sizes from the B08 periphery README; L = 60 nm everywhere):
;;   puf_pulldown  bl_precharge  wl_buffer  weight_line_buffer  cutb_driver  write_driver  sense_amp
;; plus the check cell periph_chk (all seven side by side) for one DRC run and one LVS run.
;;
;; Before the first run: make the library AL_periph in ~/CRN65GP (attached to tsmcN65) and chmod 700 it.
;; In the CIW:
;;   load(simplifyFilename("~/CRN65GP/skill/pa_cells.il"))
;;   paBuildAll()
;; Re-runnable: each run rewrites the schematics and layouts of these cells (symbols are made once).
;; Close every AL_periph window before a run. Nothing outside AL_periph is written.
;;
;; Layout style (same as the 16T adder cell): PMOS row on top, NMOS row below, devices in a group share
;; diffusion, P and N gates in the same columns. Wide devices are split into parallel 0.5 um (P) and 0.25 um (N)
;; fingers drawn as separate devices (LVS adds parallel devices up). Gate contacts sit in the channel on one
;; M2 track per net; source / drain columns land with via1 + via2 and run on M3 to their track. One N-well tap
;; and one substrate tap at the left end of every cell. Sizes of the pcells and vias are read at run time.

paLib     = "AL_periph"
paTech    = "tsmcN65"
paLen     = "60n"
paChkCell = "periph_chk"
paGrid    = 0.005
;; Layout numbers that come from the design rules are not in the repo: copy pa_rules_template.il to
;; pa_rules_local.il in the same folder and fill it in.
load(simplifyFilename("~/CRN65GP/skill/pa_rules_local.il"))
paChkGap  = 2.5     ; gap between the cells in periph_chk
paRowWS   = 2.68    ; Weight SRAM row pitch (row cells must not be taller)
paColWS   = 3.325   ; Weight SRAM column pitch
paColDM   = 6.58    ; DOMEM column pitch
paWarn    = 0
paNote    = 0

paDefs = list(
  list("puf_pulldown" "PD" "col"
    list(list("BL" "inputOutput") list("BLB" "inputOutput") list("PEVAL" "input") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    nil
    list(list(0.480 list("BL" "VSS" "BLB") list("PEVAL" "PEVAL")))
    list("PEVAL"))
  list("bl_precharge" "PC" "col"
    list(list("PRE_B" "input") list("BL" "inputOutput") list("BLB" "inputOutput") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    list(list(1.000 list("BL" "VDD" "BLB" "BL") list("PRE_B" "PRE_B" "PRE_B")))
    nil
    list("BL" "PRE_B"))
  list("wl_buffer" "WB" "row"
    list(list("IN" "input") list("WL" "output") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    list(list(0.500 list("VDD" "X" "VDD" "WL" "VDD" "WL" "VDD" "WL" "VDD" "WL" "VDD") list("IN" "IN" "X" "X" "X" "X" "X" "X" "X" "X")))
    list(list(0.250 list("VSS" "X" "VSS" "WL" "VSS" "WL" "VSS" "WL" "VSS" "WL" "VSS") list("IN" "IN" "X" "X" "X" "X" "X" "X" "X" "X")))
    list("IN" "X" "WL"))
  list("weight_line_buffer" "WLB" "row"
    list(list("W_IN" "input") list("W_OUT" "output") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    list(list(0.500 list("VDD" "X" "VDD" "W_OUT" "VDD" "W_OUT" "VDD" "W_OUT" "VDD" "W_OUT" "VDD") list("W_IN" "W_IN" "X" "X" "X" "X" "X" "X" "X" "X")))
    list(list(0.250 list("VSS" "X" "VSS" "W_OUT" "VSS" "W_OUT" "VSS" "W_OUT" "VSS" "W_OUT" "VSS") list("W_IN" "W_IN" "X" "X" "X" "X" "X" "X" "X" "X")))
    list("W_IN" "X" "W_OUT"))
  list("cutb_driver" "CB" "row"
    list(list("FBCUT" "input") list("CUTB" "output") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    list(list(0.500 list("VDD" "N6" "VDD" "N11" "VDD" "N11" "VDD" "N11" "VDD" "N11" "VDD" "CUTB" "VDD" "CUTB" "VDD" "CUTB" "VDD" "CUTB" "VDD") list("FBCUT" "FBCUT" "N6" "N6" "N6" "N6" "N6" "N6" "N6" "N6" "N11" "N11" "N11" "N11" "N11" "N11" "N11" "N11")))
    list(list(0.250 list("VSS" "N6" "VSS" "N11" "VSS" "N11" "VSS" "N11" "VSS" "N11" "VSS" "CUTB" "VSS" "CUTB" "VSS" "CUTB" "VSS" "CUTB" "VSS") list("FBCUT" "FBCUT" "N6" "N6" "N6" "N6" "N6" "N6" "N6" "N6" "N11" "N11" "N11" "N11" "N11" "N11" "N11" "N11")))
    list("FBCUT" "N6" "N11" "CUTB"))
  list("write_driver" "WD" "col"
    list(list("DIN" "input") list("WE" "input") list("BL" "inputOutput") list("BLB" "inputOutput") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    list(list(1.000 list("DINB" "VDD" "WEB") list("DIN" "WE")) list(2.000 list("BL" "P1" "VDD" "P2" "BLB") list("WEB" "DINB" "DIN" "WEB")))
    list(list(0.500 list("DINB" "VSS" "WEB") list("DIN" "WE")) list(1.000 list("BL" "N1" "VSS" "N2" "BLB") list("WE" "DINB" "DIN" "WE")))
    list("WE" "DIN" "DINB" "WEB"))
  list("sense_amp" "SA" "col"
    list(list("BL" "input") list("BLB" "input") list("SAE" "input") list("DOUT" "output") list("DOUTB" "output") list("VDD" "inputOutput") list("VSS" "inputOutput"))
    list(list(1.000 list("SL" "VDD" "SR") list("SR" "SL")) list(1.000 list("DOUTB" "VDD" "DOUT") list("SR" "SL")) list(0.500 list("SL" "VDD" "NL") list("SAE" "SAE")) list(0.500 list("SR" "VDD" "NR") list("SAE" "SAE")))
    list(list(0.500 list("SL" "NL" "TAIL") list("SR" "BL")) list(0.500 list("TAIL" "NR" "SR") list("BLB" "SL")) list(0.500 list("DOUT" "VSS" "TAIL") list("SL" "SAE")) list(0.500 list("TAIL" "VSS" "DOUTB") list("SAE" "SR")))
    list("TAIL" "BLB" "BL" "SR" "DOUTB" "DOUT" "NL" "SL" "NR" "SAE"))
)
;; ---------------------------------------------------------------- helpers
procedure(paSnap(v) round(v / paGrid) * paGrid)
procedure(paSnapUp(v) ceiling(v / paGrid - 0.001) * paGrid)
procedure(paWstr(w) sprintf(nil "%dn" round(w * 1000)))
procedure(paWarnf(msg) paWarn = paWarn + 1 printf("pa: WARNING %s - check the cell plan\n" msg))

procedure(paBoxes(cv lay xf)
  let((res)
    foreach(s cv~>shapes
      when(and(s~>layerName == lay s~>bBox)
        res = cons(dbTransformBBox(s~>bBox xf) res)))
    foreach(i cv~>instances
      when(i~>master
        res = append(res paBoxes(i~>master lay dbConcatTransform(i~>transform xf)))))
    res))

procedure(paUnion(boxes)
  let((x0 y0 x1 y1)
    foreach(b boxes
      if(x0 then
        x0 = min(x0 leftEdge(b))   y0 = min(y0 bottomEdge(b))
        x1 = max(x1 rightEdge(b))  y1 = max(y1 topEdge(b))
      else
        x0 = leftEdge(b)  y0 = bottomEdge(b)
        x1 = rightEdge(b) y1 = topEdge(b)))
    when(x0 list(x0:y0 x1:y1))))

procedure(paInstGate(inst)
  ;; gate poly box of a one-finger transistor instance (placed coordinates)
  let((od g)
    od = paUnion(paBoxes(inst~>master "OD" inst~>transform))
    foreach(b paBoxes(inst~>master "PO" inst~>transform)
      when(and(leftEdge(b) > leftEdge(od) rightEdge(b) < rightEdge(od)
               bottomEdge(b) <= bottomEdge(od) topEdge(b) >= topEdge(od))
        g = b))
    g))

procedure(paCoX(cv)
  ;; x centres of the leftmost and rightmost contacts of a transistor pcell
  let((xs)
    xs = foreach(mapcar b paBoxes(cv "CO" list(0:0 "R0" 1.0)) 0.5 * (leftEdge(b) + rightEdge(b)))
    list(apply('min xs) apply('max xs))))

procedure(paParams(si)
  ;; CDF parameters of a schematic instance, as a parameter list for the layout pcell
  let((res ty v)
    foreach(p cdfGetInstCDF(si)~>parameters
      ty = p~>paramType  v = p~>value
      cond(
        (member(ty list("string" "cyclic" "radio"))
          when(stringp(v) res = cons(list(p~>name "string" v) res)))
        (equal(ty "float") when(numberp(v) res = cons(list(p~>name "float" float(v)) res)))
        (equal(ty "int") when(integerp(v) res = cons(list(p~>name "int" v) res)))
        (equal(ty "boolean")
          res = cons(list(p~>name "boolean" if(member(v list(nil "FALSE" "false" "nil")) nil t)) res))))
    res))

procedure(paSetCdf(inst name val)
  ;; set one CDF parameter of a schematic instance and run its callback, as the form would
  let((cdf p cb)
    cdf = cdfGetInstCDF(inst)
    p = car(setof(x cdf~>parameters x~>name == name))
    unless(p error("pa: CDF parameter %s not found on %s %s\n" name inst~>cellName inst~>name))
    p~>value = val
    cb = p~>callback
    when(and(stringp(cb) cb != "")
      cdfgData = cdf
      cdfgForm = nil
      unless(errset(evalstring(cb)) paNote = paNote + 1))
    p~>value))

procedure(paLayerName(tf x)
  cond(
    (stringp(x) x)
    (integerp(x) techGetLayerName(tf x))
    (dbobjectp(x) x~>name)
    (t nil)))

procedure(paFindVia(tf names a b)
  let((hit l1 l2)
    foreach(n names unless(hit hit = techFindViaDefByName(tf n)))
    foreach(vd tf~>viaDefs
      unless(hit
        l1 = paLayerName(tf or(vd~>layer1 vd~>layer1Name vd~>layer1Num))
        l2 = paLayerName(tf or(vd~>layer2 vd~>layer2Name vd~>layer2Num))
        when(or(and(l1 == a l2 == b) and(l1 == b l2 == a))
          hit = vd)))
    hit))

procedure(paBox(x0 y0 x1 y1)
  list(list(paSnap(min(x0 x1)) paSnap(min(y0 y1))) list(paSnap(max(x0 x1)) paSnap(max(y0 y1)))))

procedure(paR(cv lay box)
  dbCreateRect(cv list(lay "drawing") box))

procedure(paVia(cv vd x y)
  dbCreateVia(cv vd list(paSnap(x) paSnap(y)) "R0"))

procedure(paViaE(cv vd x y e1 e2)
  ;; via with given metal enclosures (x y) on its lower (e1) and upper (e2) layer; default via if refused
  let((v)
    v = car(errset(dbCreateVia(cv vd list(paSnap(x) paSnap(y)) "R0"
                     list(list("layer1Enc" e1) list("layer2Enc" e2)))))
    unless(v
      paWarnf(sprintf(nil "via parameters not accepted for %s, default via used" vd~>name))
      v = dbCreateVia(cv vd list(paSnap(x) paSnap(y)) "R0"))
    v))

procedure(paPin(cv name dir lay box)
  let((net fig)
    net = dbMakeNet(cv name)
    unless(dbFindTermByName(cv name) dbCreateTerm(net name dir))
    fig = dbCreateRect(cv list(lay "pin") box)
    dbCreatePin(net fig)
    dbCreateLabel(cv list(lay "pin") centerBox(box) name "centerCenter" "R0" "stick" 0.05)
    fig))

procedure(paCols(insts)
  ;; M1 contact columns of a row, merged and sorted left to right
  let((boxes cols)
    foreach(i insts boxes = append(boxes paBoxes(i~>master "M1" i~>transform)))
    boxes = sort(boxes lambda((a b) leftEdge(a) < leftEdge(b)))
    foreach(b boxes
      if(and(cols leftEdge(b) <= rightEdge(car(cols)) + 0.001) then
        rplaca(cols paUnion(list(car(cols) b)))
      else
        cols = cons(b cols)))
    reverse(cols)))

procedure(paNearest(cols x)
  car(sort(copy(cols) lambda((p q) abs(0.5 * (leftEdge(p) + rightEdge(p)) - x)
                                   < abs(0.5 * (leftEdge(q) + rightEdge(q)) - x)))))

procedure(paMargin(inner outer)
  min(leftEdge(inner) - leftEdge(outer) bottomEdge(inner) - bottomEdge(outer)
      rightEdge(outer) - rightEdge(inner) topEdge(outer) - topEdge(inner)))

procedure(paRowEdge(insts lay top)
  ;; top edge (top = t) or bottom edge (top = nil) of one layer over the instances of a row
  let((v e)
    foreach(i insts
      foreach(b paBoxes(i~>master lay i~>transform)
        e = if(top topEdge(b) bottomEdge(b))
        v = cond((null(v) e) (top max(v e)) (t min(v e)))))
    v))

procedure(paBodyBox(m)
  ;; box of the symbol body drawing (no labels, no pins)
  or(paUnion(foreach(mapcar sh setof(sh m~>shapes and(sh~>layerName == "device" sh~>purpose == "drawing"
                                                     sh~>objType != "label" sh~>bBox))
               sh~>bBox))
     m~>bBox))

procedure(paStep(pc dir len)
  cond(((dir == "L") list(car(pc) - len cadr(pc)))
       ((dir == "R") list(car(pc) + len cadr(pc)))
       ((dir == "B") list(car(pc) cadr(pc) - len))
       (t list(car(pc) cadr(pc) + len))))

procedure(paBoxHit(a b)
  and(leftEdge(a) <= rightEdge(b) + 0.001 leftEdge(b) <= rightEdge(a) + 0.001
      bottomEdge(a) <= topEdge(b) + 0.001 bottomEdge(b) <= topEdge(a) + 0.001))

procedure(paStubs(cv inst nets)
  ;; nets: list of (terminal net). A short wire with a net label on each pin. Each wire leaves the symbol
  ;; body on the side nearest to its pin, and never touches another pin or wire of this instance.
  let((body pts done res)
    body = dbTransformBBox(paBodyBox(inst~>master) inst~>transform)
    pts = foreach(mapcar tn nets
            let((tm)
              tm = car(setof(x inst~>master~>terminals upperCase(x~>name) == car(tn)))
              unless(tm error("pa: %s has no terminal %s (terminals: %L)\n" inst~>cellName car(tn)
                              foreach(mapcar x inst~>master~>terminals x~>name)))
              list(car(tn) cadr(tn) centerBox(dbTransformBBox(car(tm~>pins)~>fig~>bBox inst~>transform)))))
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
              p2 = paStep(pc car(c) 0.375)
              bx = list(list(min(car(pc) car(p2)) min(cadr(pc) cadr(p2))) list(max(car(pc) car(p2)) max(cadr(pc) cadr(p2))))
              unless(or(exists(o done paBoxHit(bx o))
                        exists(q pts and(car(q) != car(p) paBoxHit(bx list(nth(2 q) nth(2 q))))))
                seg = list(p2 bx car(c))))))
        unless(seg error("pa: no free side for pin %s of %s\n" car(p) inst~>name))
        w = car(schCreateWire(cv "draw" "full" list(pc car(seg)) 0.0625 0.0625 0.0))
        when(w schCreateWireLabel(cv w car(seg) cadr(p) "lowerLeft" "R0" "stick" 0.0625 nil))
        done = cons(cadr(seg) done)
        res = cons(list(car(p) caddr(seg)) res)))
    reverse(res)))

procedure(paSchPins(cv names dirs x0)
  ;; schematic pins in a column at x0, each with a short wire and its label
  let((ipin opin iopin k pt w m)
    ipin  = dbOpenCellViewByType("basic" "ipin" "symbol" nil "r")
    opin  = dbOpenCellViewByType("basic" "opin" "symbol" nil "r")
    iopin = dbOpenCellViewByType("basic" "iopin" "symbol" nil "r")
    k = 0
    foreach(pn names
      m = cond((nth(k dirs) == "input" ipin) (nth(k dirs) == "output" opin) (t iopin))
      pt = list(x0 k * 0.5)
      schCreatePin(cv m pn nth(k dirs) nil pt "R0")
      w = car(schCreateWire(cv "draw" "full" list(pt list(car(pt) + 0.5 cadr(pt))) 0.0625 0.0625 0.0))
      when(w schCreateWireLabel(cv w list(car(pt) + 0.5 cadr(pt)) pn "lowerLeft" "R0" "stick" 0.0625 nil))
      k = k + 1)
    k))

;; ---------------------------------------------------------------- schematic + symbol of one cell
procedure(paDevName(ty k i) sprintf(nil "M%s%d_%d" upperCase(ty) k i))

procedure(paBuildSch(d)
  let((cell pins prow nrow cv psym nsym dx dy k firstI nerr wv sides stubInfo)
    cell = nth(0 d)  pins = nth(3 d)  prow = nth(4 d)  nrow = nth(5 d)
    psym = dbOpenCellViewByType(paTech "pch" "symbol" nil "r")
    nsym = dbOpenCellViewByType(paTech "nch" "symbol" nil "r")
    unless(and(psym nsym) error("pa: cannot open the %s pch / nch symbols\n" paTech))
    cv = dbOpenCellViewByType(paLib cell "schematic" "schematic" "w")
    unless(cv error("pa: cannot write %s %s schematic (is it open in a window?)\n" paLib cell))
    dx = 2.0 * (rightEdge(nsym~>bBox) - leftEdge(nsym~>bBox)) + 1.0
    dy = 2.0 * (topEdge(nsym~>bBox) - bottomEdge(nsym~>bBox)) + 1.5
    foreach(row list(list("p" prow psym "VDD" 1.0) list("n" nrow nsym "VSS" 0.0))
      let((ty sm bulk yr gi)
        ty = nth(0 row)  sm = nth(2 row)  bulk = nth(3 row)  yr = nth(4 row) * dy
        gi = 0  k = 0
        foreach(g nth(1 row)
          let((w cols i inst)
            w = nth(0 g)  cols = nth(1 g)
            i = 0
            foreach(gn nth(2 g)
              inst = dbCreateInst(cv sm paDevName(ty gi i) list(k * dx yr) "R0")
              paSetCdf(inst "w" paWstr(w))
              paSetCdf(inst "l" paLen)
              unless(firstI firstI = inst)
              sides = paStubs(cv inst list(list("S" nth(i cols)) list("D" nth(i + 1 cols)) list("G" gn) list("B" bulk)))
              unless(stubInfo stubInfo = sides)
              i = i + 1  k = k + 1))
          gi = gi + 1
          k = k + 1)))
    paSchPins(cv foreach(mapcar p pins car(p)) foreach(mapcar p pins cadr(p)) -4.0)
    nerr = schCheck(cv)
    dbSave(cv)
    when(firstI
      wv = foreach(mapcar p setof(p cdfGetInstCDF(firstI)~>parameters
                                  member(p~>name list("w" "l" "fw" "wf" "wt" "nf" "fingers" "m")))
             list(p~>name p~>value)))
    unless(ddGetObj(paLib cell "symbol")
      unless(errset(schViewToView(paLib cell paLib cell "schematic" "symbol" "schSchemToPinList" "schPinListToSymbol") t)
        paWarnf(sprintf(nil "%s: symbol not made" cell))))
    list(nerr wv if(ddGetObj(paLib cell "symbol") "yes" "NO") stubInfo)))

;; ---------------------------------------------------------------- layout of one cell
;; The helpers below are called only from paBuildLay and read its local variables (dynamic scope):
;; inst, xs, dx, need, pinNames, occ, tY, tracks, hyPad, yt, yb, lay, v12, v23, e1, segs.
procedure(paCX(b) 0.5 * (leftEdge(b) + rightEdge(b)))
procedure(paRowRecs(rowdef ty)
  let((res gi)
    gi = 0
    foreach(g rowdef
      let((i)
        i = 0
        foreach(gn nth(2 g)
          let((r li)
            r = assoc(paDevName(ty gi i) inst)
            unless(r error("pa: %s not in the schematic\n" paDevName(ty gi i)))
            li = cadr(r)
            res = cons(list(gi i li paUnion(paBoxes(li~>master "OD" list(0:0 "R0" 1.0))) paCoX(li~>master)) res)
            i = i + 1)))
      gi = gi + 1)
    reverse(res)))
procedure(paRec(recs k i) car(setof(r recs and(car(r) == k cadr(r) == i))))
procedure(paColX(k i) paSnap(nth(k xs) + i * dx))
procedure(paRouted(n)
  and(n !member(n list("VDD" "VSS"))
      or(member(n need) member(n pinNames) occ[n] > 1)))
procedure(paLand(x yc s strips)
  let((st hw lo hi y0 y1)
    st = paNearest(strips x)
    hw = max(paLandW / 2 0.5 * (rightEdge(st) - leftEdge(st)))
    if(s > 0 then
      lo = max(yc - paLandH / 2 tY[car(last(tracks))] + hyPad + paM1Sp)  hi = lo + paLandH
    else
      hi = min(yc + paLandH / 2 tY[car(tracks)] - hyPad - paM1Sp)  lo = hi - paLandH)
    y0 = min(lo bottomEdge(st))  y1 = max(hi topEdge(st))
    when(or(and(s > 0 (yt - paRailW / 2) - y1 < paM1Sp - 0.001)
            and(s < 0 y0 - (yb + paRailW / 2) < paM1Sp - 0.001))
      paWarnf(sprintf(nil "landing patch near a rail at x = %.3f" x)))
    paR(lay "M1" paBox(x - hw y0 x + hw y1))
    paViaE(lay v12 x yc e1 e1)
    paViaE(lay v23 x yc e1 e1)
    paR(lay "M2" paBox(x - paM2W / 2 yc - s * paM2In x + paM2W / 2 yc + s * paM2Out))))
procedure(paSeg(n x ya yb2 away)
  ;; M3 from ya to yb2 (+ ext); grown away from the channel (away = +1 up, -1 down) to the shortest length
  let((lo hi)
    lo = min(ya yb2) - paExt  hi = max(ya yb2) + paExt
    when(hi - lo < paMinL
      if(away > 0 then hi = lo + paMinL else lo = hi - paMinL))
    paR(lay "M3" paBox(x - paM3W / 2 lo x + paM3W / 2 hi))
    segs[n] = cons(list(x lo hi) segs[n])))

procedure(paIsContact(runs x y)
  ;; is there a gate contact at (x, y)?
  let((hit)
    foreach(r runs
      when(and(nth(3 car(r)) == y abs(nth(2 nth(length(r) / 2 r)) - x) < 0.001) hit = t))
    hit))

procedure(paIdx(lst x)
  ;; position of x in lst, or nil
  let((k r) k = 0 foreach(e lst when(and(null(r) e == x) r = k) k = k + 1) r))

procedure(paBuildLay(d)
  let((cell kind pins prow nrow tracks sch lay tf vPO v12 v23 tv hxPO hyPO hx12 hy12 hxPad hyPad
       inst ng nk devP devN rec dx dxN eP eN dbr xs hP hN yNt ntr chan T0 tY yPb yMid yt yb
       pI nI cols gcols wPO netX gnets occ need routed pinNames nerr odAll impU xT0 x1
       tmpP tmpN odTP odTN coL m1L eOD impN impP nwM side cw wT tapW xL xc hTN cyP cyN m1w
       pC nC segs pads runs ppTop nwTop npBot e1 e2 eT2 eT3 cnt nwarn0 wid hgt fit)
    cell = nth(0 d)  kind = nth(2 d)  pins = nth(3 d)  prow = nth(4 d)  nrow = nth(5 d)  tracks = nth(6 d)
    nwarn0 = paWarn
    sch = dbOpenCellViewByType(paLib cell "schematic" nil "r")
    unless(sch error("pa: cannot open %s %s schematic\n" paLib cell))
    lay = dbOpenCellViewByType(paLib cell "layout" "maskLayout" "w")
    unless(lay error("pa: cannot write %s %s layout (is it open in a window?)\n" paLib cell))
    tf = techGetTechFile(lay)
    unless(tf error("pa: %s has no technology (attach it to %s)\n" paLib paTech))

    ;; ---- vias and pad sizes
    vPO = paFindVia(tf list("M1_PO" "PO_M1" "M1_POLY") "PO" "M1")
    v12 = paFindVia(tf list("M2_M1" "M1_M2" "VIA1") "M1" "M2")
    v23 = paFindVia(tf list("M3_M2" "M2_M3" "VIA2") "M2" "M3")
    unless(and(vPO v12 v23) error("pa: via not found: %L %L %L\n" vPO v12 v23))
    tv = dbCreateVia(lay vPO list(0.0 0.0) "R0")
    hxPO = 0.5 * (rightEdge(tv~>bBox) - leftEdge(tv~>bBox))
    hyPO = 0.5 * (topEdge(tv~>bBox) - bottomEdge(tv~>bBox))
    dbDeleteObject(tv)
    tv = dbCreateVia(lay v12 list(0.0 0.0) "R0")
    hx12 = 0.5 * (rightEdge(tv~>bBox) - leftEdge(tv~>bBox))
    hy12 = 0.5 * (topEdge(tv~>bBox) - bottomEdge(tv~>bBox))
    dbDeleteObject(tv)
    hxPad = paSnapUp(max(0.5 * paPadW max(hxPO hx12)))
    hyPad = paSnapUp(max(0.5 * paPadH max(hyPO hy12)))
    e1  = list(paEncX paEncY)          ; landing vias: narrow across x, long along y (both layers)
    eT2 = list(paEncY paEncX)          ; M2 side on a horizontal track: long along x
    eT3 = list(paEncX paEncY)          ; M3 side on a vertical column: long along y
    e2  = list(paEncY paEncY)          ; M1 side of a gate-contact via1 (inside the M1 patch)

    ;; ---- transistors from the schematic (CDF copied), at the origin first
    foreach(si sch~>instances
      when(rexMatchp("^[pn]ch" si~>cellName)
        let((m li)
          m  = dbOpenCellViewByType(si~>libName si~>cellName "layout")
          li = dbCreateParamInst(lay m si~>name list(0.0 0.0) "R0" 1 paParams(si))
          unless(li error("pa: could not create %s in the layout\n" si~>name))
          inst = cons(list(si~>name li) inst))))
    ;; device records per row: (k i inst od coX), od / coX in pcell coordinates

    devP = paRowRecs(prow "p")
    devN = paRowRecs(nrow "n")

    ng = max(length(prow) length(nrow))
    nk = foreach(mapcar g if(prow prow nrow) length(nth(2 g)))
    when(and(prow nrow)
      unless(and(length(prow) == length(nrow)
                 equal(nk foreach(mapcar g nrow length(nth(2 g)))))
        error("pa: %s: P and N groups do not line up\n" cell)))

    ;; ---- column grid
    rec = car(or(devP devN))
    dx = cadr(nth(4 rec)) - car(nth(4 rec))
    when(and(devP devN)
      dxN = cadr(nth(4 car(devN))) - car(nth(4 car(devN)))
      when(abs(dx - dxN) > 0.001 paWarnf(sprintf(nil "P and N contact pitch differ (%.3f %.3f)" dx dxN))))
    eP = if(devP rightEdge(nth(3 car(devP))) - cadr(nth(4 car(devP))) 0.0)
    eN = if(devN rightEdge(nth(3 car(devN))) - cadr(nth(4 car(devN))) 0.0)
    dbr = paSnapUp(2 * max(eP eN) + paOdSp)
    xs = nil
    let((x) x = 0.0 foreach(n nk xs = cons(paSnap(x) xs) x = x + n * dx + dbr))
    xs = reverse(xs)


    ;; ---- vertical levels
    hP = 0.0 hN = 0.0
    foreach(r devP hP = max(hP topEdge(nth(3 r)) - bottomEdge(nth(3 r))))
    foreach(r devN hN = max(hN topEdge(nth(3 r)) - bottomEdge(nth(3 r))))
    when(hP == 0.0 hP = paVirtH)
    when(hN == 0.0 hN = paVirtH)
    yNt  = paSnap(paNy0 + hN)
    ntr  = length(tracks)
    chan = paSnapUp(max(paChanMin 2 * paPadOD + (ntr - 1) * paLv))
    T0   = paSnap(yNt + 0.5 * (chan - (ntr - 1) * paLv))
    tY   = makeTable("tY" nil)
    let((j) j = 0 foreach(n tracks tY[n] = paSnap(T0 + j * paLv) j = j + 1))
    yPb  = paSnap(yNt + chan)
    yMid = paSnap(yNt + 0.5 * chan)
    yt   = paSnap(yPb + hP + paRailUp)
    yb   = paSnap(paNy0 - paRailDn)

    ;; ---- place: diffusion of P rows starts at yPb, of N rows ends at yNt
    foreach(r devP let((ii) ii = nth(2 r) ii~>xy = list(paSnap(paColX(car(r) cadr(r)) - car(nth(4 r))) paSnap(yPb - bottomEdge(nth(3 r))))))
    foreach(r devN let((ii) ii = nth(2 r) ii~>xy = list(paSnap(paColX(car(r) cadr(r)) - car(nth(4 r))) paSnap(yNt - topEdge(nth(3 r))))))
    pI = foreach(mapcar r devP nth(2 r))
    nI = foreach(mapcar r devN nth(2 r))

    ;; ---- columns: source / drain (k i x pnet nnet ycP ycN) and gates (k i x pnet nnet gP gN)
    for(k 0 ng - 1
      for(i 0 nth(k nk)
        let((rp rn pn nn ycP ycN)
          rp = paRec(devP k min(i nth(k nk) - 1))  rn = paRec(devN k min(i nth(k nk) - 1))
          pn = when(prow nth(i nth(1 nth(k prow))))  nn = when(nrow nth(i nth(1 nth(k nrow))))
          when(rp ycP = paSnap(yPb + 0.5 * (topEdge(nth(3 rp)) - bottomEdge(nth(3 rp)))))
          when(rn ycN = paSnap(yNt - 0.5 * (topEdge(nth(3 rn)) - bottomEdge(nth(3 rn)))))
          cols = cons(list(k i paColX(k i) pn nn ycP ycN) cols)))
      for(i 0 nth(k nk) - 1
        let((rp rn gP gN)
          rp = paRec(devP k i)  rn = paRec(devN k i)
          gP = when(rp paInstGate(nth(2 rp)))  gN = when(rn paInstGate(nth(2 rn)))
          when(and(gP gN abs(paCX(gP) - paCX(gN)) > 0.002)
            paWarnf(sprintf(nil "P and N gates do not line up in group %d column %d" k i)))
          gcols = cons(list(k i paCX(or(gP gN)) when(prow nth(i nth(2 nth(k prow))))
                            when(nrow nth(i nth(2 nth(k nrow)))) gP gN) gcols))))
    cols = reverse(cols)  gcols = reverse(gcols)
    wPO = let((g) g = or(nth(5 car(gcols)) nth(6 car(gcols))) rightEdge(g) - leftEdge(g))

    ;; ---- nets: which need a channel track, which are routed
    netX = makeTable("netX" nil)  occ = makeTable("occ" 0)
    foreach(c cols
      foreach(n list(nth(3 c) nth(4 c))
        when(n
          occ[n] = occ[n] + 1
          unless(member(nth(2 c) netX[n]) netX[n] = cons(nth(2 c) netX[n])))))
    foreach(g gcols foreach(n list(nth(3 g) nth(4 g)) when(and(n !member(n gnets)) gnets = cons(n gnets))))
    pinNames = foreach(mapcar p pins car(p))
    need = nil
    foreach(n append(gnets foreach(mapcar e tableToList(netX) car(e)))
      when(and(!member(n list("VDD" "VSS")) !member(n need)
               or(member(n gnets) length(netX[n]) > 1))
        need = cons(n need)))
    nerr = 0
    foreach(n need unless(member(n tracks) paWarnf(sprintf(nil "%s needs a track" n)) nerr = nerr + 1))
    unless(zerop(nerr) error("pa: %s: tracks missing\n" cell))
    foreach(n tracks unless(member(n need) paWarnf(sprintf(nil "track %s is not used" n))))

    ;; order checks: split gates (P track above N track); one column with two routed nets (2 tracks apart)
    foreach(g gcols
      when(and(nth(3 g) nth(4 g) nth(3 g) != nth(4 g)
               paIdx(tracks nth(3 g)) <= paIdx(tracks nth(4 g)))
        paWarnf(sprintf(nil "gate column %d/%d: track %s must be above %s" car(g) cadr(g) nth(3 g) nth(4 g)))))
    foreach(c cols
      when(and(paRouted(nth(3 c)) paRouted(nth(4 c)) nth(3 c) != nth(4 c))
        when(and(paIdx(tracks nth(3 c)) paIdx(tracks nth(4 c))
                 paIdx(tracks nth(3 c)) - paIdx(tracks nth(4 c)) < 2)
          paWarnf(sprintf(nil "column %d/%d: %s and %s share an M3 column" car(c) cadr(c) nth(3 c) nth(4 c))))))

    ;; ---- tap sizes, measured in default pcells (removed again)
    tmpP = dbCreateParamInst(lay dbOpenCellViewByType(paTech "pch" "layout") "paTmpP" list(0.0 0.0) "R0" 1 nil)
    tmpN = dbCreateParamInst(lay dbOpenCellViewByType(paTech "nch" "layout") "paTmpN" list(0.0 0.0) "R0" 1 nil)
    odTP = paUnion(paBoxes(tmpP~>master "OD" list(0:0 "R0" 1.0)))
    odTN = paUnion(paBoxes(tmpN~>master "OD" list(0:0 "R0" 1.0)))
    coL  = setof(b paBoxes(tmpP~>master "CO" list(0:0 "R0" 1.0)) paCX(b) < paCX(odTP))
    m1L  = paUnion(setof(b paBoxes(tmpP~>master "M1" list(0:0 "R0" 1.0)) paCX(b) < paCX(odTP)))
    eOD  = max(leftEdge(paUnion(coL)) - leftEdge(odTP) bottomEdge(paUnion(coL)) - bottomEdge(odTP))
    impN = paMargin(odTN paUnion(paBoxes(tmpN~>master "NP" list(0:0 "R0" 1.0))))
    impP = paMargin(odTP paUnion(paBoxes(tmpP~>master "PP" list(0:0 "R0" 1.0))))
    nwM  = paMargin(odTP paUnion(paBoxes(tmpP~>master "NW" list(0:0 "R0" 1.0))))
    dbDeleteObject(tmpP)  dbDeleteObject(tmpN)
    side = paSnapUp(max(impN impP nwM))
    cw   = rightEdge(car(coL)) - leftEdge(car(coL))
    wT   = paSnapUp(max(0.3 cw + 2 * eOD))
    tapW = paSnap(wT + 2 * side)
    m1w  = max(cw rightEdge(m1L) - leftEdge(m1L))

    ;; ---- extents: the transistor area covers the diffusion and the pcells' own implants and well
    odAll = paUnion(foreach(mapcan i append(pI nI) paBoxes(i~>master "OD" i~>transform)))
    impU  = paUnion(foreach(mapcan i append(pI nI)
              append(paBoxes(i~>master "PP" i~>transform)
                append(paBoxes(i~>master "NP" i~>transform) paBoxes(i~>master "NW" i~>transform)))))
    xT0 = paSnap(min(leftEdge(odAll) - paEdge if(impU leftEdge(impU) leftEdge(odAll))))
    x1  = paSnap(max(rightEdge(odAll) + paEdge if(impU rightEdge(impU) rightEdge(odAll))))
    xL  = paSnap(xT0 - tapW)
    xc  = paSnap(xL + 0.5 * tapW)

    ;; ---- rails, VDD / VSS straps, boundary
    paR(lay "M1" paBox(xL yt - paRailW / 2 x1 yt + paRailW / 2))
    paR(lay "M1" paBox(xL yb - paRailW / 2 x1 yb + paRailW / 2))
    pC = paCols(pI)  nC = paCols(nI)
    foreach(c cols
      when(nth(3 c) == "VDD"
        let((st) st = paNearest(pC nth(2 c))
          paR(lay "M1" paBox(leftEdge(st) bottomEdge(st) rightEdge(st) yt))))
      when(nth(4 c) == "VSS"
        let((st) st = paNearest(nC nth(2 c))
          paR(lay "M1" paBox(leftEdge(st) yb rightEdge(st) topEdge(st))))))
    dbCreatePRBoundary(lay list(list(xL yb) list(x1 yb) list(x1 yt) list(xL yt)))

    ;; ---- landings (via1 + via2 on the contact column) of every routed source / drain

    foreach(c cols
      when(paRouted(nth(3 c)) paLand(nth(2 c) nth(5 c) 1.0 pC))
      when(paRouted(nth(4 c)) paLand(nth(2 c) nth(6 c) -1.0 nC)))

    ;; ---- M3 from the landings to the tracks (or straight between the P and N landing)
    segs = makeTable("segs" nil)

    foreach(c cols
      let((x pn nn)
        x = nth(2 c)  pn = nth(3 c)  nn = nth(4 c)
        if(and(paRouted(pn) paRouted(nn) pn == nn) then
          paSeg(pn x nth(6 c) nth(5 c) 1.0)
          when(tY[pn] paViaE(lay v23 x tY[pn] eT2 eT3))
        else
          when(paRouted(pn)
            paSeg(pn x nth(5 c) or(tY[pn] nth(5 c)) 1.0)
            when(tY[pn] paViaE(lay v23 x tY[pn] eT2 eT3)))
          when(paRouted(nn)
            paSeg(nn x nth(6 c) or(tY[nn] nth(6 c)) -1.0)
            when(tY[nn] paViaE(lay v23 x tY[nn] eT2 eT3))))))

    ;; ---- gate poly and gate contacts: one contact per run of neighbouring gates on the same track;
    ;; the poly bar of a run is as tall as the contact's poly pad, so the pad adds no small steps (v4)
    foreach(g gcols
      let((x gp gn gP gN pb nt)
        x = nth(2 g)  gp = nth(3 g)  gn = nth(4 g)  gP = nth(5 g)  gN = nth(6 g)
        when(gP pb = bottomEdge(gP) + wPO)
        when(gN nt = topEdge(gN) - wPO)
        if(and(gP gN gp == gn) then
          paR(lay "PO" paBox(x - wPO / 2 nt x + wPO / 2 pb))
          pads = cons(list(car(g) cadr(g) x tY[gp] gp) pads)
        else
          when(gP
            paR(lay "PO" paBox(x - wPO / 2 tY[gp] x + wPO / 2 pb))
            pads = cons(list(car(g) cadr(g) x tY[gp] gp) pads))
          when(gN
            paR(lay "PO" paBox(x - wPO / 2 nt x + wPO / 2 tY[gn]))
            pads = cons(list(car(g) cadr(g) x tY[gn] gn) pads)))))
    pads = sort(pads lambda((a b) or(nth(3 a) < nth(3 b) and(nth(3 a) == nth(3 b) car(a) < car(b))
                                      and(nth(3 a) == nth(3 b) car(a) == car(b) cadr(a) < cadr(b)))))
    runs = nil
    foreach(p pads
      if(and(runs let((q) q = car(last(car(runs)))
                     and(nth(3 q) == nth(3 p) car(q) == car(p) cadr(q) + 1 == cadr(p)))) then
        rplaca(runs append(car(runs) list(p)))
      else
        runs = cons(list(p) runs)))
    foreach(r runs
      let((y xa xb pc)
        y = nth(3 car(r))  xa = nth(2 car(r))  xb = nth(2 car(last(r)))
        pc = nth(2 nth(length(r) / 2 r))
        when(length(r) > 1 paR(lay "PO" paBox(xa - wPO / 2 y - hyPO xb + wPO / 2 y + hyPO)))
        paVia(lay vPO pc y)
        paViaE(lay v12 pc y e2 eT2)
        paR(lay "M1" paBox(pc - hxPad y - hyPad pc + hxPad y + hyPad))))
    ;; a split gate column ends in a contact or a poly bar on both tracks: they must be two tracks apart
    foreach(g gcols
      when(and(nth(3 g) nth(4 g) nth(3 g) != nth(4 g)
               abs(paIdx(tracks nth(3 g)) - paIdx(tracks nth(4 g))) < 2)
        paWarnf(sprintf(nil "gate column %d/%d: tracks %s and %s are neighbours" car(g) cadr(g) nth(3 g) nth(4 g)))))

    ;; ---- M2 tracks
    foreach(n tracks
      let((xsN lo hi)
        foreach(r runs when(nth(4 car(r)) == n xsN = cons(nth(2 nth(length(r) / 2 r)) xsN)))
        foreach(c cols
          when(or(and(nth(3 c) == n paRouted(n)) and(nth(4 c) == n paRouted(n)))
            xsN = cons(nth(2 c) xsN)))
        when(xsN
          lo = apply('min xsN) - paExt  hi = apply('max xsN) + paExt
          when(hi - lo < paMinL let((m) m = 0.5 * (lo + hi) lo = m - paMinL / 2 hi = m + paMinL / 2))
          lo = max(lo xL)  hi = min(hi x1)
          paR(lay "M2" paBox(lo tY[n] - paM2W / 2 hi tY[n] + paM2W / 2))
          segs[sprintf(nil "track %s" n)] = list(lo hi))))

    ;; ---- N-well, PP, NP over the transistors (also covering the pcells' own implant and well)
    ppTop = max(yt or(paRowEdge(pI "PP" t) yt))
    nwTop = max(yt or(paRowEdge(pI "NW" t) yt))
    npBot = min(yb or(paRowEdge(nI "NP" nil) yb))
    paR(lay "NW" paBox(xT0 yMid x1 nwTop))
    paR(lay "PP" paBox(xT0 yMid x1 ppTop))
    paR(lay "NP" paBox(xT0 npBot x1 yMid))

    ;; ---- taps at the left end: N-well tap (N+) at the PMOS row, substrate tap (P+) at the NMOS row
    hTN = max(paTapHN paSnapUp(paTapOdA / wT))
    cyP = paSnap(yPb + paTapHP / 2)  cyN = paSnap(yNt - hTN / 2)
    paR(lay "OD" paBox(xc - wT / 2 yPb xc + wT / 2 yPb + paTapHP))
    paR(lay "OD" paBox(xc - wT / 2 yNt - hTN xc + wT / 2 yNt))
    paR(lay "CO" paBox(xc - cw / 2 cyP - cw / 2 xc + cw / 2 cyP + cw / 2))
    paR(lay "CO" paBox(xc - cw / 2 cyN - cw / 2 xc + cw / 2 cyN + cw / 2))
    paR(lay "M1" paBox(xc - m1w / 2 cyP - cw / 2 - 0.05 xc + m1w / 2 yt))
    paR(lay "M1" paBox(xc - m1w / 2 yb xc + m1w / 2 cyN + cw / 2 + 0.05))
    paR(lay "NP" paBox(xL yPb - side xT0 ppTop))
    paR(lay "PP" paBox(xL npBot xT0 max(yMid + 0.2 yPb - side)))
    paR(lay "NW" paBox(xL yMid xT0 nwTop))

    ;; ---- pins
    paPin(lay "VDD" "inputOutput" "M1" paBox(xL yt - paRailW / 2 xL + paPinS yt + paRailW / 2))
    paPin(lay "VSS" "inputOutput" "M1" paBox(xL yb - paRailW / 2 xL + paPinS yb + paRailW / 2))
    foreach(p pins
      let((n s tr)
        n = car(p)
        unless(member(n list("VDD" "VSS"))
          s = car(last(segs[n]))  tr = segs[sprintf(nil "track %s" n)]
          cond(
            (s paPin(lay n cadr(p) "M3" paBox(nth(0 s) - paM3W / 2 nth(1 s) nth(0 s) + paM3W / 2
                                               min(nth(2 s) nth(1 s) + 0.3))))
            (tr paPin(lay n cadr(p) "M2" paBox(car(tr) tY[n] - paM2W / 2 car(tr) + paPinS tY[n] + paM2W / 2)))
            (t paWarnf(sprintf(nil "pin %s has no metal" n)))))))
    dbSave(lay)

    ;; ---- report line
    wid = x1 - xL  hgt = yt - yb
    fit = if(kind == "row"
            sprintf(nil "height %.3f vs Weight SRAM row %.3f: %s" hgt paRowWS if(hgt <= paRowWS + 0.001 "fits" "TOO TALL"))
            sprintf(nil "width %.3f vs columns WS %.3f / DOMEM %.3f: %s / %s" wid paColWS paColDM
                    if(wid <= paColWS + 0.001 "fits" "too wide") if(wid <= paColDM + 0.001 "fits" "too wide")))
    cnt = length(append(pI nI))
    list(cell wid hgt cnt ntr fit paWarn - nwarn0)))

;; ---------------------------------------------------------------- check cell: all cells side by side
;; Layout and schematic of periph_chk. Every pin is renamed <prefix>_<pin>, except VSS: the VSS rails of all
;; cells are tied by one M1 bar (they share the substrate anyway), so VSS is one net and one pin.
procedure(paChkName(pfx n) if(n == "VSS" "VSS" sprintf(nil "%s_%s" pfx n)))

procedure(paBuildChk()
  let((lay sch x yb0 names dirs k sym inst bb xFirst lastX npin)
    lay = dbOpenCellViewByType(paLib paChkCell "layout" "maskLayout" "w")
    unless(lay error("pa: cannot write %s %s layout (is it open in a window?)\n" paLib paChkCell))
    x = 0.0  npin = 0
    foreach(d paDefs
      let((m mbb li)
        m = dbOpenCellViewByType(paLib nth(0 d) "layout" nil "r")
        unless(and(m m~>prBoundary) error("pa: %s has no layout yet\n" nth(0 d)))
        mbb = m~>prBoundary~>bBox
        unless(yb0 yb0 = bottomEdge(mbb))
        when(abs(bottomEdge(mbb) - yb0) > 0.001 paWarnf(sprintf(nil "%s: VSS rail not at the same height" nth(0 d))))
        li = dbCreateInst(lay m sprintf(nil "I_%s" nth(1 d)) list(paSnap(x - leftEdge(mbb)) 0.0) "R0")
        unless(xFirst xFirst = leftEdge(li~>bBox))
        foreach(tm m~>terminals
          unless(tm~>name == "VSS"
            foreach(p tm~>pins
              foreach(f or(p~>figs list(p~>fig))
                paPin(lay paChkName(nth(1 d) tm~>name) tm~>direction f~>layerName
                      dbTransformBBox(f~>bBox li~>transform))
                npin = npin + 1))))
        x = x + rightEdge(mbb) - leftEdge(mbb) + paChkGap
        lastX = x - paChkGap))
    ;; one VSS bar under all cells, on the rails
    paR(lay "M1" paBox(xFirst yb0 - paRailW / 2 lastX yb0 + paRailW / 2))
    paPin(lay "VSS" "inputOutput" "M1" paBox(xFirst yb0 - paRailW / 2 xFirst + paPinS yb0 + paRailW / 2))
    dbSave(lay)

    ;; schematic: the symbols with labelled pins, and a pin for every net
    sch = dbOpenCellViewByType(paLib paChkCell "schematic" "schematic" "w")
    unless(sch error("pa: cannot write %s %s schematic\n" paLib paChkCell))
    names = list("VSS")  dirs = list("inputOutput")
    k = 0
    foreach(d paDefs
      sym = dbOpenCellViewByType(paLib nth(0 d) "symbol" nil "r")
      unless(sym error("pa: %s has no symbol\n" nth(0 d)))
      inst = dbCreateInst(sch sym sprintf(nil "I_%s" nth(1 d)) list(k * 6.0 0.0) "R0")
      paStubs(sch inst foreach(mapcar tm sym~>terminals list(upperCase(tm~>name) paChkName(nth(1 d) tm~>name))))
      foreach(tm sym~>terminals
        unless(member(paChkName(nth(1 d) tm~>name) names)
          names = append(names list(paChkName(nth(1 d) tm~>name)))
          dirs = append(dirs list("inputOutput"))))
      k = k + 1)
    paSchPins(sch names dirs -6.0)
    bb = schCheck(sch)
    dbSave(sch)
    list(npin + 1 length(names) bb)))

;; ---------------------------------------------------------------- everything
procedure(paBuildAll()
  let((lib tf rows sres ck)
    paWarn = 0  paNote = 0
    foreach(cv dbGetOpenCellViews() when(cv~>libName == paLib errset(dbPurge(cv))))
    lib = ddGetObj(paLib)
    unless(lib error("pa: library %s not found - make it first (Library Manager, attach to %s)\n" paLib paTech))
    tf = techGetTechFile(lib)
    unless(tf error("pa: %s is not attached to a technology library\n" paLib))
    printf("\n=== pa: periphery cells in %s (technology %s) ===\n" paLib tf~>libName)
    foreach(d paDefs
      let((r)
        printf("pa: %s ...\n" nth(0 d))
        sres = car(errset(paBuildSch(d) t))
        unless(sres paWarnf(sprintf(nil "%s: schematic failed (message above)" nth(0 d))))
        when(sres
          printf("    schematic: check (errors warnings) %L, symbol %s\n    first device CDF: %L\n    first device wires (pin side): %L\n"
                 car(sres) caddr(sres) cadr(sres) cadddr(sres))
          r = car(errset(paBuildLay(d) t))
          if(r then rows = cons(r rows)
                else paWarnf(sprintf(nil "%s: layout failed (message above)" nth(0 d)))))))
    rows = reverse(rows)
    ck = car(errset(paBuildChk() t))
    printf("\n=== pa: summary ===\n")
    printf(" %-20s %8s %8s %8s %7s  %s\n" "cell" "W (um)" "H (um)" "devices" "tracks" "fit")
    foreach(r rows
      printf(" %-20s %8.3f %8.3f %8d %7d  %s%s\n" nth(0 r) nth(1 r) nth(2 r) nth(3 r) nth(4 r) nth(5 r)
             if(zerop(nth(6 r)) "" sprintf(nil "  (%d warnings)" nth(6 r)))))
    if(ck then
      printf(" check cell %s: layout pins %d, schematic pins %d, schematic check %L\n" paChkCell car(ck) cadr(ck) caddr(ck))
    else
      paWarnf("check cell failed (message above)"))
    printf(" cells built: %d of %d;  warnings: %d;  CDF callbacks that failed: %d\n"
           length(rows) length(paDefs) paWarn paNote)
    printf(" next: DRC and LVS on %s %s\n" paLib paChkCell)
    t))
