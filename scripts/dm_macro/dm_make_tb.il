; dm_make_tb.il -- draw the dm_tb testbench (README B2) and its two configs (B3).
;
; In the CIW:
;   load("~/CRN65GP/dm_macro/dm_make_tb.il")
;   dmMakeTb()                 ; library dm_pex; stops if dm_tb/schematic already exists
;   dmMakeTb("dm_pex" t)       ; redraw: overwrites dm_tb schematic, config, config_pex
;                              ; (close any open dm_tb window first)
;
; What it draws:
;   IDM    = <lib>/dm_macro/symbol at the origin
;   every pin of IDM gets a short wire labelled with the pin's own name, copied from the
;   symbol (bus range and bit order included), so the nets match dm_stim.scs;
;   VSS    -> analogLib gnd
;   V_VDD  = analogLib vdc, DC voltage "vdd", + on net VDD, - on gnd
; Then Check and Save, and two config views:
;   config      view list "spectre cmos_sch cmos.sch schematic veriloga ahdl"
;   config_pex  the same with "calibre" first: dm_macro is the only cell in the library
;               with a calibre view, so only it binds to the PEX netlist.
; Open config_pex in the Hierarchy Editor once and check the dm_macro row says calibre.

dmTbExpect = list("dm_wwl" "dm_rwl" "m_wdata" "dm_sensed" "dm_pre" "dm_sae" "dm_wdrv_en" "VDD" "VSS")
dmTbGrid = 0.0625

procedure(dmTbSnap(v) round(v / dmTbGrid) * dmTbGrid)

procedure(dmTbBase(name) car(parseString(name "<")))

; centre of the first pin figure of terminal termName, in the schematic's coordinates
procedure(dmTbPinPt(inst termName)
  let((term bb)
    term = car(setof(x inst~>master~>terminals x~>name == termName))
    when(term && term~>pins
      bb = car(term~>pins)~>fig~>bBox
      dbTransformPoint(
        list(dmTbSnap((xCoord(car(bb)) + xCoord(cadr(bb))) / 2.0)
             dmTbSnap((yCoord(car(bb)) + yCoord(cadr(bb))) / 2.0))
        inst~>transform))))

; which way a stub leaves the symbol: towards the nearest edge of its box
procedure(dmTbDir(bb pt)
  let((x y dl dr db dt m)
    x = xCoord(pt)  y = yCoord(pt)
    dl = x - xCoord(car(bb))  dr = xCoord(cadr(bb)) - x
    db = y - yCoord(car(bb))  dt = yCoord(cadr(bb)) - y
    m = min(dl dr db dt)
    cond((m == dl list(-1 0)) (m == dr list(1 0)) (m == db list(0 -1)) (t list(0 1)))))

; wire from p, len long in direction dir, labelled name at its far end (nil = no label);
; returns the far end
procedure(dmTbStub(cv p dir len name)
  let((q w)
    q = list(xCoord(p) + car(dir) * len  yCoord(p) + cadr(dir) * len)
    w = car(schCreateWire(cv "draw" "full" list(p q) dmTbGrid dmTbGrid 0.0))
    when(name
      schCreateWireLabel(cv w q name
        if(car(dir) < 0 "lowerRight" "lowerLeft")
        if(car(dir) == 0 "R90" "R0")
        "stick" dmTbGrid nil))
    q))

; analogLib gnd with its pin exactly on point p
procedure(dmTbGnd(cv p name)
  let((m bb)
    m = dbOpenCellViewByType("analogLib" "gnd" "symbol")
    bb = car(car(m~>terminals)~>pins)~>fig~>bBox
    schCreateInst(cv m name
      list(xCoord(p) - (xCoord(car(bb)) + xCoord(cadr(bb))) / 2.0
           yCoord(p) - (yCoord(car(bb)) + yCoord(cadr(bb))) / 2.0)
      "R0")))

procedure(dmTbConfig(lib view viewList)
  let((cfg)
    cfg = hdbOpen(lib "dm_tb" view "w")
    unless(cfg error("dmMakeTb: cannot open %s/dm_tb/%s for writing\n" lib view))
    hdbSetTopCellViewName(cfg lib "dm_tb" "schematic")
    hdbSetDefaultViewListString(cfg viewList)
    hdbSetDefaultStopListString(cfg "spectre")
    hdbSave(cfg)
    hdbClose(cfg)
    printf("  %s/dm_tb/%s: view list \"%s\"\n" lib view viewList)))

procedure(dmMakeTb(@optional (lib "dm_pex") (overwrite nil))
  let((sym cv inst bb names miss p dir vm vi cdf chk views)
    sym = dbOpenCellViewByType(lib "dm_macro" "symbol")
    unless(sym error("dmMakeTb: %s/dm_macro/symbol not found\n" lib))
    when(!overwrite && (ddGetObj(lib "dm_tb" "schematic") || ddGetObj(lib "dm_tb" "config")
                        || ddGetObj(lib "dm_tb" "config_pex"))
      error("dmMakeTb: %s/dm_tb already has a schematic or config. Close it and run dmMakeTb(\"%s\" t) to redraw.\n" lib lib))

    names = sym~>terminals~>name
    miss = setof(e dmTbExpect !member(e mapcar('dmTbBase names)))
    when(miss printf("WARNING: dm_macro symbol has no pin for %L; check the symbol\n" miss))

    cv = dbOpenCellViewByType(lib "dm_tb" "schematic" "schematic" "w")
    unless(cv error("dmMakeTb: cannot open %s/dm_tb/schematic for writing (open in a window?)\n" lib))
    inst = schCreateInst(cv sym "IDM" list(0 0) "R0")
    bb = inst~>bBox

    printf("dmMakeTb: pins of IDM -> nets\n")
    foreach(n names
      p = dmTbPinPt(inst n)
      if(!p then
        printf("  %-18s no pin figure, skipped\n" n)
      else
        dir = dmTbDir(bb p)
        if(n == "VSS" then
          dmTbGnd(cv dmTbStub(cv p dir 0.25 nil) "IGND0")
          printf("  %-18s -> gnd\n" n)
        else
          dmTbStub(cv p dir 0.5 n)
          printf("  %-18s -> %s\n" n n))))

    ; supply: V_VDD left of the macro, + to net VDD, - to gnd
    vm = dbOpenCellViewByType("analogLib" "vdc" "symbol")
    vi = schCreateInst(cv vm "V_VDD"
           list(dmTbSnap(xCoord(car(bb)) - 3.0) dmTbSnap(yCoord(car(bb)) + 1.0)) "R0")
    cdf = cdfGetInstCDF(vi)
    cdf~>vdc~>value = "vdd"
    dmTbStub(cv dmTbPinPt(vi "PLUS") list(0 1) 0.5 "VDD")
    dmTbGnd(cv dmTbStub(cv dmTbPinPt(vi "MINUS") list(0 -1) 0.25 nil) "IGND1")
    printf("  V_VDD (vdc = %s) from VDD to gnd\n" cdf~>vdc~>value)

    chk = schCheck(cv)
    dbSave(cv)
    dbClose(cv)
    printf("dmMakeTb: Check and Save: %L errors, %L warnings (%s/dm_tb/schematic)\n"
           car(chk) cadr(chk) lib)
    when(car(chk) > 0
      printf("  open the schematic and press X to see the errors\n"))

    views = "spectre cmos_sch cmos.sch schematic veriloga ahdl"
    dmTbConfig(lib "config" views)
    dmTbConfig(lib "config_pex" strcat("calibre " views))
    unless(ddGetObj(lib "dm_macro" "calibre")
      printf("WARNING: %s/dm_macro has no calibre view yet; config_pex will fall back to schematic\n" lib))
    printf("dmMakeTb: done. Open config_pex in the Hierarchy Editor and check dm_macro -> calibre.\n")
    t))
