;; pf_sch.il -- chip_top schematic (AL_core/chip_top) for full-chip LVS against the stage B layout.
;; Same cells and nets as the layout: 7 signal pads, 4 I/O supply pads, 4 VDD_DIG/VSS_DIG pads,
;; 4 VDD_CIM/VSS_CIM pads, PCLAMP1ANA, 260 + 259 DCAP64, the core. Corners, fillers and bond pads
;; have no schematic (as in the PadFrame 2x2 example). Ring nets are globals: VDD!, VSS!, VDDPST!,
;; VSSPST!, POC!. VDD_DIG = VDD!, VSS_DIG = VSS_CIM = VSS!; VDD_CIM is its own net.
;; CIW:   load("~/CRN65GP/pf_sch.il")
;;        pfSch()            (pfSch(t) to rebuild an existing schematic)

pfSchCore = '("I_CORE" "AL_core" "cim_chip_core"
  (("CLK" "CLK_c") ("RST_N" "RST_N_c") ("TEST_SCAN" "TEST_SCAN_c") ("CS_N" "CS_N_c")
   ("MOSI" "MOSI_c") ("MISO" "MISO_c") ("DONE_IRQ" "DONE_IRQ_c")
   ("VSS" "VSS!") ("VDD_CIM" "VDD_CIM") ("VDD_DIG" "VDD!")))

pfSchCells = '(
  ("I_RST_N"      "tpfn65gpgv2od3" "PDIDGZ"     (("PAD" "RST_N")     ("C" "RST_N_c")))
  ("I_TEST_SCAN"  "tpfn65gpgv2od3" "PDDDGZ"     (("PAD" "TEST_SCAN") ("C" "TEST_SCAN_c")))
  ("I_CS_N"       "tpfn65gpgv2od3" "PDIDGZ"     (("PAD" "CS_N")      ("C" "CS_N_c")))
  ("I_CLK"        "tpfn65gpgv2od3" "PDIDGZ"     (("PAD" "CLK")       ("C" "CLK_c")))
  ("I_MOSI"       "tpfn65gpgv2od3" "PDIDGZ"     (("PAD" "MOSI")      ("C" "MOSI_c")))
  ("I_MISO"       "tpfn65gpgv2od3" "PDO02CDG"   (("PAD" "MISO")      ("I" "MISO_c")))
  ("I_DONE_IRQ"   "tpfn65gpgv2od3" "PDO02CDG"   (("PAD" "DONE_IRQ")  ("I" "DONE_IRQ_c")))
  ("I_VDDIO_1"    "tpfn65gpgv2od3" "PVDD2POC"   (("VDDPST" "VDDPST!")))
  ("I_VDDIO_2"    "tpfn65gpgv2od3" "PVDD2DGZ"   (("VDDPST" "VDDPST!")))
  ("I_VSSIO_1"    "tpfn65gpgv2od3" "PVSS2DGZ"   (("VSSPST" "VSSPST!")))
  ("I_VSSIO_2"    "tpfn65gpgv2od3" "PVSS2DGZ"   (("VSSPST" "VSSPST!")))
  ("I_VDD_DIG_1"  "tpfn65gpgv2od3" "PVDD1DGZ"   (("VDD" "VDD!")))
  ("I_VDD_DIG_2"  "tpfn65gpgv2od3" "PVDD1DGZ"   (("VDD" "VDD!")))
  ("I_VSS_DIG_1"  "tpfn65gpgv2od3" "PVSS1DGZ"   (("VSS" "VSS!")))
  ("I_VSS_DIG_2"  "tpfn65gpgv2od3" "PVSS1DGZ"   (("VSS" "VSS!")))
  ("I_VDD_CIM_1"  "tpfn65gpgv2od3" "PVDD1ANA"   (("AVDD" "VDD_CIM")))
  ("I_VDD_CIM_2"  "tpfn65gpgv2od3" "PVDD1ANA"   (("AVDD" "VDD_CIM")))
  ("I_VSS_CIM_1"  "tpfn65gpgv2od3" "PVSS1ANA"   (("AVSS" "VSS!")))
  ("I_VSS_CIM_2"  "tpfn65gpgv2od3" "PVSS1ANA"   (("AVSS" "VSS!")))
  ("I_CLAMP"      "tpfn65gpgv2od3" "PCLAMP1ANA" (("VDDESD" "VDD_CIM") ("VSSESD" "VSS!")))
  ("I_DCAP_CIM<0:259>" "tcbn65gplus" "DCAP64"   (("VDD" "VDD_CIM") ("VSS" "VSS!")))
  ("I_DCAP_DIG<0:258>" "tcbn65gplus" "DCAP64"   (("VDD" "VDD!")    ("VSS" "VSS!")))
)

pfSchPins = '(("RST_N" "input") ("TEST_SCAN" "input") ("CS_N" "input") ("CLK" "input") ("MOSI" "input")
              ("MISO" "output") ("DONE_IRQ" "output") ("VDD_CIM" "inputOutput"))

procedure(pfsBodyBox(m)
  or(let((bs)
       foreach(sh m~>shapes
         when(and(sh~>layerName == "device" sh~>purpose == "drawing" sh~>objType != "label" sh~>bBox)
           bs = cons(sh~>bBox bs)))
       when(bs list(list(apply('min foreach(mapcar b bs leftEdge(b))) apply('min foreach(mapcar b bs bottomEdge(b))))
                    list(apply('max foreach(mapcar b bs rightEdge(b))) apply('max foreach(mapcar b bs topEdge(b)))))))
     m~>bBox))

procedure(pfsStep(pc dir len)
  cond(((dir == "L") list(car(pc) - len cadr(pc)))
       ((dir == "R") list(car(pc) + len cadr(pc)))
       ((dir == "B") list(car(pc) cadr(pc) - len))
       (t list(car(pc) cadr(pc) + len))))

procedure(pfsHit(a b)
  and(leftEdge(a) <= rightEdge(b) + 0.001 leftEdge(b) <= rightEdge(a) + 0.001
      bottomEdge(a) <= topEdge(b) + 0.001 bottomEdge(b) <= topEdge(a) + 0.001))

procedure(pfsStubs(cv inst nets)
  ;; a short wire with a net label on each listed terminal; returns the number of stubs
  let((body pts done)
    body = dbTransformBBox(pfsBodyBox(inst~>master) inst~>transform)
    foreach(tn nets
      let((tm)
        tm = car(setof(x inst~>master~>terminals upperCase(x~>name) == car(tn)))
        unless(tm error("pfSch: %s (%s) has no terminal %s" inst~>name inst~>cellName car(tn)))
        pts = cons(list(car(tn) cadr(tn) centerBox(dbTransformBBox(car(tm~>pins)~>fig~>bBox inst~>transform))) pts)))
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
              p2 = pfsStep(pc car(c) 0.375)
              bx = list(list(min(car(pc) car(p2)) min(cadr(pc) cadr(p2))) list(max(car(pc) car(p2)) max(cadr(pc) cadr(p2))))
              unless(or(exists(o done pfsHit(bx o))
                        exists(q pts and(car(q) != car(p) pfsHit(bx list(nth(2 q) nth(2 q))))))
                seg = list(p2 bx)))))
        unless(seg error("pfSch: no free side for pin %s of %s" car(p) inst~>name))
        w = car(schCreateWire(cv "draw" "full" list(pc car(seg)) 0.0625 0.0625 0.0))
        unless(w error("pfSch: wire failed on %s %s" inst~>name car(p)))
        schCreateWireLabel(cv w car(seg) cadr(p) "lowerLeft" "R0" "stick" 0.0625 nil)
        done = cons(cadr(seg) done)))
    length(pts)))

procedure(pfSch(@optional (overwrite nil))
  let((cv sym ci bb x0 k n ck total ipin opin iopin m pt w pct pitch ni)
    when(ddGetObj("AL_core" "chip_top" "schematic") && !overwrite
      error("pfSch: AL_core/chip_top schematic exists; run pfSch(t) to rebuild it"))
    total = length(pfSchCells) + 2
    cv = dbOpenCellViewByType("AL_core" "chip_top" "schematic" "schematic" "w")
    unless(cv error("pfSch: cannot write AL_core/chip_top schematic (is it open in a window?)"))
    printf("[pfSch   0%s] schematic opened\n" "%")
    sym = dbOpenCellViewByType(nth(1 pfSchCore) nth(2 pfSchCore) "symbol" nil "r")
    unless(sym error("pfSch: no symbol for %s/%s" nth(1 pfSchCore) nth(2 pfSchCore)))
    ci = schCreateInst(cv sym car(pfSchCore) list(0.0 0.0) "R0")
    n = pfsStubs(cv ci nth(3 pfSchCore))
    pct = 100 / total
    printf("[pfSch %3d%s] core placed, %d stubs\n" pct "%" n)
    bb = ci~>bBox
    x0 = rightEdge(bb) + 4.0
    pitch = 0.0
    foreach(d pfSchCells                   ; grid pitch from the largest symbol, so no stub reaches a neighbour
      let((s sb)
        s = dbOpenCellViewByType(nth(1 d) nth(2 d) "symbol" nil "r")
        unless(s error("pfSch: no symbol for %s/%s" nth(1 d) nth(2 d)))
        sb = s~>bBox
        pitch = max(pitch rightEdge(sb) - leftEdge(sb) topEdge(sb) - bottomEdge(sb))))
    pitch = pitch + 3.0
    printf("[pfSch %3d%s] symbol grid pitch %g\n" pct "%" pitch)
    k = 0
    foreach(d pfSchCells
      let((s i px py)
        s = dbOpenCellViewByType(nth(1 d) nth(2 d) "symbol" nil "r")
        px = x0 + mod(k 6) * pitch
        py = topEdge(bb) - (k / 6) * pitch
        i = schCreateInst(cv s car(d) list(px py) "R0")
        unless(i error("pfSch: cannot place %s" car(d)))
        n = n + pfsStubs(cv i nth(3 d))
        k = k + 1
        pct = (90 * (k + 1)) / total
        printf("[pfSch %3d%s] %-18s %s/%s\n" pct "%" car(d) nth(1 d) nth(2 d))))
    ipin  = dbOpenCellViewByType("basic" "ipin" "symbol" nil "r")
    opin  = dbOpenCellViewByType("basic" "opin" "symbol" nil "r")
    iopin = dbOpenCellViewByType("basic" "iopin" "symbol" nil "r")
    k = 0
    foreach(p pfSchPins
      m = cond((cadr(p) == "input" ipin) (cadr(p) == "output" opin) (t iopin))
      pt = list(leftEdge(bb) - 4.0 topEdge(bb) - k * 0.75)
      schCreatePin(cv m car(p) cadr(p) nil pt "R0")
      w = car(schCreateWire(cv "draw" "full" list(pt list(car(pt) + 0.5 cadr(pt))) 0.0625 0.0625 0.0))
      when(w schCreateWireLabel(cv w list(car(pt) + 0.5 cadr(pt)) car(p) "lowerLeft" "R0" "stick" 0.0625 nil))
      k = k + 1)
    printf("[pfSch  92%s] %d pins\n" "%" k)
    ck = schCheck(cv)
    printf("[pfSch  95%s] check and save: %L (errors warnings)\n" "%" ck)
    dbSave(cv)
    dbClose(cv)
    ni = length(pfSchCells) + 1
    printf("[pfSch 100%s] done: %d instances, %d stubs, %d pins\n" "%" ni n k)
    ck))

printf("pf_sch.il loaded. Run: pfSch()\n")
