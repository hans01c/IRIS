;; b08_ams_build.il - builds the B08 mixed-signal (AMS) testbench in Virtuoso (Tutorial 6 flow).
;;
;; Creates in library b08Lib (final_project_lib):
;;   periph_ctrl   verilog view (periph_ctrl.v) + symbol
;;   b08_ams_stim  verilog view (b08_ams_stim.v) + symbol: plays 07 and checks every result
;;   b08_arrays    verilog view (b08_arrays.v, ideal arrays for bring-up) + symbol
;;                 + schematic view: the transistor-level arrays and periphery below
;;   tb_b08_ams    schematic (stim + periph_ctrl + b08_arrays + 1 V supply) and config view
;;
;; b08_arrays schematic (full arrays):
;;   09 Weight SRAM : 32 x 16 SJ_1388/fbc8t, 32 wl_buffer, 16 write_driver, 16 bl_precharge,
;;                    16 sense_amp, 32 cutb_driver (one CUTB per row, CUTB<r> = NOT ws_fbcut<r>),
;;                    cutb_driver as the active-low PRE_B driver,
;;                    wl_buffer as buffers for WE / SAE / puf_eval,
;;                    16 puf_pulldown only if final_project_lib/puf_pulldown exists (proposal)
;;   10 DAMEM       : IL_1388_final_project/damem_array16x16, 16 wl_buffer, 16 write_driver, 16 weight_line_buffer
;;   Group MUX      : AL_1388_final_project/group_mux
;;   12 DOMEM       : final_project_lib/domem8t_array16, 32 wl_buffer (16 port-A write WL, 16 port-B
;;                    read WL), 16 write_driver (port A), 16 bl_precharge + 16 sense_amp (port B),
;;                    wl_buffer as WE / SAE buffers, cutb_driver as the PRE_B driver
;;
;; Usage in CIW (package extracted to ~/CRN65GP/b08_ams; close every b08 / tb_b08 window first):
;;   load("~/CRN65GP/b08_ams/b08_ams_build.il")
;;   b08Spec()                         ; writes b08_spec.txt: pins, layout size, transistor sizes
;;   b08Check()                        ; reports missing cells, pins or libraries, changes nothing
;;   b08Build("~/CRN65GP/b08_ams")     ; creates or overwrites the cellviews listed above
;; Every message starts with "B08"; the last line gives the error count.

;; ---------------- settings ----------------
b08Lib     = "final_project_lib"    ; where the testbench is created
b08Hans    = "final_project_lib"    ; wl_buffer, write_driver, bl_precharge, sense_amp, ...
b08Alex    = "SJ_1388"              ; fbc8t (Weight SRAM cell)
b08Irene   = "IL_1388_final_project" ; damem_array16x16; must be the name Irene's own schematics use
                                     ; (her array instantiates IL_1388_final_project/damem_row16)
b08Ana     = "AL_1388_final_project" ; group_mux; Ana's schematics reference their sub-cells
                                     ; under this name (AL_1388_final_project/grp_mux_bit)
b08DomemCell = "domem8t_array16"    ; Hans's 16 x 16 DOMEM array in b08Hans
b08StubLen = 0.5                    ; wire stub drawn from each pin, carries the net label
b08Gap     = 2.0                    ; vertical space between instances in a column
b08ColGap  = 4.0                    ; horizontal space between columns
b08Errors  = 0

;; ---------------- messages ----------------
procedure(b08Err(msg)
  b08Errors = b08Errors + 1
  printf("B08 ERROR: %s\n" msg)
  nil)

procedure(b08Note(msg)
  printf("B08: %s\n" msg)
  t)

procedure(b08HasSym(lib cell)
  if(ddGetObj(lib cell "symbol") then t else nil))

;; ---------------- Verilog ports -> pin list ----------------
;; Reads ANSI port declarations, one per line ("input wire [15:0] name,"), up to the ");" that
;; closes the port list, and returns list(list("name<15:0>" "input") ...), inout as "inputOutput".
procedure(b08Ports(file)
  let((in line re endRe ports dir msb lsb name done)
    re = pcreCompile("^\\s*(input|output|inout)\\s+(?:wire\\s+|reg\\s+)?(?:\\[(\\d+):(\\d+)\\]\\s*)?([A-Za-z_][A-Za-z0-9_]*)")
    endRe = pcreCompile("^\\s*\\)\\s*;")
    in = infile(file)
    if(!in then
      b08Err(sprintf(nil "cannot read %s" file))
    else
      while(!done && gets(line in)
        when(pcreExecute(endRe line) done = t)
        when(pcreExecute(re line)
          dir  = pcreSubstitute(re "\\1")
          msb  = pcreSubstitute(re "\\2")
          lsb  = pcreSubstitute(re "\\3")
          name = pcreSubstitute(re "\\4")
          when(msb && msb != ""
            name = sprintf(nil "%s<%s:%s>" name msb lsb))
          when(dir == "inout" dir = "inputOutput")
          ports = cons(list(name dir) ports)))
      close(in))
    reverse(ports)))

;; ---------------- verilog text view + symbol ----------------
;; A verilog view only works for AMS if Virtuoso itself created it (it then holds netlist.oa).
;; A view made by copying files has no netlist.oa and fails with OSSHNL-381, so this does not
;; create views: it refreshes the text of a valid view, or says how to create one.
procedure(b08TextView(lib cell src)
  let((vobj fobj)
    vobj = ddGetObj(lib cell "verilog")
    cond(
      (!isFile(src)
        b08Err(sprintf(nil "missing file %s" src)))
      (or(null(vobj) null(member("netlist.oa" vobj~>files~>name)))
        b08Err(sprintf(nil "%s/%s has no valid verilog view. In Library Manager delete its verilog view if there is one, then File -> New -> Cell View (cell %s, view verilog, type Verilog), replace the text with %s, File -> Save (README step 2)"
                       lib cell cell src)))
      (t
        fobj = ddGetObj(lib cell "verilog" "verilog.v")
        sh(sprintf(nil "cp -f '%s' '%s'" src fobj~>writePath))
        b08Note(sprintf(nil "%s/%s/verilog <- %s" lib cell src))))))

;; The schematic-editor SKILL functions (schCreateInst, schPinListToSymbol, ...) are loaded with the
;; editor. If they are not there yet, open one schematic in a window and close it again.
procedure(b08EnsureSch()
  let((w)
    unless(and(fboundp('schCreateInst) fboundp('schPinListToSymbol))
      w = errset(geOpen(?lib b08Hans ?cell "wl_buffer" ?view "schematic" ?mode "r"))
      when(and(w car(w)) hiCloseWindow(car(w))))
    t))

;; One pin of the fallback symbol: a short line from the pin to the body, the pin square, the
;; terminal, and the pin name inside the body.
procedure(b08SymPin(cv name dir xp xb y just)
  let((r fig net lx)
    r   = 0.03125
    lx  = if(just == "centerLeft" then plus(xb 0.0625) else difference(xb 0.0625))
    dbCreateLine(cv list("device" "drawing") list(list(xp y) list(xb y)))
    fig = dbCreateRect(cv list("pin" "drawing")
                       list(list(difference(xp r) difference(y r)) list(plus(xp r) plus(y r))))
    net = dbMakeNet(cv name)
    dbCreateTerm(net name dir)
    dbCreatePin(net fig name)
    dbCreateLabel(cv list("pin" "label") list(lx y) name just "R0" "stick" 0.0625)
    t))

;; Fallback when schPinListToSymbol is missing: a box with the inputs on the left and the
;; outputs / inouts on the right, 0.125 apart.
procedure(b08MakeSymbol(lib cell ports)
  let((cv ins outs n yb y xl xr)
    ins  = setof(p ports cadr(p) == "input")
    outs = setof(p ports cadr(p) != "input")
    n    = max(length(ins) length(outs))
    yb   = difference(0.0 times(0.125 plus(n 1)))
    xl   = difference(0.0 0.25)
    xr   = 2.25
    cv   = dbOpenCellViewByType(lib cell "symbol" "schematicSymbol" "w")
    if(!cv then
      b08Err(sprintf(nil "cannot create %s/%s/symbol" lib cell))
    else
      dbCreateRect(cv list("device" "drawing") list(list(0.0 0.0) list(2.0 yb)))
      dbCreateRect(cv list("instance" "drawing") list(list(xl 0.25) list(xr yb)))
      errset(let((lb)
               lb = dbCreateLabel(cv list("annotate" "drawing7") list(0.0 0.125)
                                  "[@instanceName]" "lowerLeft" "R0" "stick" 0.0625)
               lb~>labelType = "NLPLabel"))
      y = -0.125
      foreach(p ins  b08SymPin(cv car(p) cadr(p) xl 0.0 y "centerLeft")  y = difference(y 0.125))
      y = -0.125
      foreach(p outs b08SymPin(cv car(p) cadr(p) xr 2.0 y "centerRight") y = difference(y 0.125))
      dbSave(cv)
      dbClose(cv)
      t)))

procedure(b08Symbol(lib cell ports)
  let((old pl ok)
    if(!ports then
      b08Err(sprintf(nil "no ports found for %s" cell))
    else
      b08Fresh(lib cell "symbol")
      old = ddGetObj(lib cell "symbol")
      when(old ddDeleteObj(old))
      if(fboundp('schPinListToSymbol) then
        pl = list(nil 'ports
                  mapcar(lambda((p) list(nil 'name car(p) 'direction cadr(p))) ports))
        ok = schPinListToSymbol(lib cell "symbol" pl)
      else
        b08Note("schPinListToSymbol not available: drawing a plain box symbol instead")
        ok = b08MakeSymbol(lib cell ports))
      if(ok then
        b08Note(sprintf(nil "%s/%s/symbol (%d pins)" lib cell length(ports)))
      else
        b08Err(sprintf(nil "symbol generation failed for %s/%s" lib cell))))))

;; ---------------- schematic drawing helpers ----------------
;; The instance's selection box (the dashed "instance" rectangle of the symbol), in schematic
;; coordinates. Pins sit on its edges, so the nearest edge tells which side a pin is on. (The
;; instance bBox also covers pin names and [@partName] text and gives the wrong side.)
;; Without an instance rectangle, use the box of every shape that is not text.
procedure(b08InstBox(inst)
  let((s bb l b r tp)
    s = car(setof(x inst~>master~>shapes x~>layerName == "instance"))
    if(s then
      dbTransformBBox(s~>bBox inst~>transform)
    else
      foreach(x inst~>master~>shapes
        unless(member(x~>objType list("label" "textDisplay"))
          bb = x~>bBox
          l  = if(l  then min(l leftEdge(bb))    else leftEdge(bb))
          b  = if(b  then min(b bottomEdge(bb))  else bottomEdge(bb))
          r  = if(r  then max(r rightEdge(bb))   else rightEdge(bb))
          tp = if(tp then max(tp topEdge(bb))    else topEdge(bb))))
      if(l then dbTransformBBox(list(list(l b) list(r tp)) inst~>transform) else inst~>bBox))))

;; Purge an open copy of a cellview (e.g. left open by a run that stopped) before rewriting it.
procedure(b08Fresh(lib cell view)
  foreach(cv dbGetOpenCellViews()
    when(and(cv~>libName == lib cv~>cellName == cell cv~>viewName == view)
      dbPurge(cv)))
  t)

;; Draw a short wire out of pin `term` of `inst`, away from the symbol, and label it `net`.
procedure(b08Wire(cv inst term net)
  let((mt fig bb c cx cy ib dl dr dbt dtp m p2 w)
    mt = car(setof(x inst~>master~>terminals x~>name == term))
    if(!mt then
      b08Err(sprintf(nil "%s/%s has no pin %s (instance %s)" inst~>libName inst~>cellName term inst~>name))
    else
      fig = car(mt~>pins)~>fig
      bb  = dbTransformBBox(fig~>bBox inst~>transform)
      c   = centerBox(bb)
      cx  = xCoord(c)
      cy  = yCoord(c)
      ib  = b08InstBox(inst)
      dl  = difference(cx leftEdge(ib))
      dr  = difference(rightEdge(ib) cx)
      dbt = difference(cy bottomEdge(ib))
      dtp = difference(topEdge(ib) cy)
      m   = min(dl dr dbt dtp)
      p2  = cond(
              ((m == dl)  list(difference(cx b08StubLen) cy))
              ((m == dr)  list(plus(cx b08StubLen) cy))
              ((m == dtp) list(cx plus(cy b08StubLen)))
              (t          list(cx difference(cy b08StubLen))))
      w = car(schCreateWire(cv "draw" "direct" list(c p2) 0.0625 0.0625 0.0))
      if(!w then
        b08Err(sprintf(nil "no wire drawn for %s pin %s" inst~>name term))
      else
        schCreateWireLabel(cv w p2 net "lowerLeft" "R0" "stick" 0.0625 nil))
      w)))

;; Place lib/cell with the top-left corner of its box at (x, y) and label every (pin net) pair.
procedure(b08Put(cv lib cell name x y conns)
  let((master inst ib)
    master = dbOpenCellViewByType(lib cell "symbol" "" "r")
    if(!master then
      b08Err(sprintf(nil "no symbol %s/%s" lib cell))
    else
      inst = schCreateInst(cv master name list(x y) "R0")
      ib = inst~>bBox
      dbMoveFig(inst cv list(list(difference(x leftEdge(ib)) difference(y topEdge(ib))) "R0" 1.0))
      foreach(cn conns
        unless(errset(b08Wire(cv inst car(cn) cadr(cn)) t)
          b08Err(sprintf(nil "could not wire %s pin %s to %s (message above)" name car(cn) cadr(cn)))))
      inst)))

;; Stack instances downwards from y = 0; specs = list(list(lib cell name conns) ...).
;; Returns the x where the next column starts.
procedure(b08Column(cv x specs)
  let((y right inst)
    y = 0.0
    right = x
    foreach(s specs
      inst = b08Put(cv nth(0 s) nth(1 s) nth(2 s) x y nth(3 s))
      when(inst
        y = bottomEdge(inst~>bBox) - b08Gap
        right = max(right rightEdge(inst~>bBox))))
    right + b08ColGap))

;; Schematic pins named like the Verilog ports, so the schematic matches the symbol.
procedure(b08PinColumn(cv x ports)
  let((y m pinInst ipin opin iopin)
    ipin  = dbOpenCellViewByType("basic" "ipin"  "symbol" "" "r")
    opin  = dbOpenCellViewByType("basic" "opin"  "symbol" "" "r")
    iopin = dbOpenCellViewByType("basic" "iopin" "symbol" "" "r")
    y = 0.0
    foreach(p ports
      m = cond(((cadr(p) == "input") ipin) ((cadr(p) == "output") opin) (t iopin))
      pinInst = schCreatePin(cv m car(p) cadr(p) nil list(x y) "R0")
      unless(pinInst b08Err(sprintf(nil "cannot create pin %s" car(p))))
      y = y - 1.0)
    x + 10.0))

;; Every pin of lib/cell labelled with its own name (used for the top level).
procedure(b08Self(lib cell)
  let((m)
    m = dbOpenCellViewByType(lib cell "symbol" "" "r")
    if(m then mapcar(lambda((n) list(n n)) m~>terminals~>name) else nil)))

procedure(b08Sup(vdd vss)
  list(list(vdd "VDD!") list(vss "gnd!")))

procedure(b08Finish(cv)
  let((r)
    r = schCheck(cv)
    b08Note(sprintf(nil "%s/%s schematic checked: %L (errors warnings)" cv~>libName cv~>cellName r))
    when(and(integerp(car(r)) car(r) > 0)
      b08Err(sprintf(nil "%s schematic has %d check error(s): open it and look at the markers" cv~>cellName car(r))))
    dbSave(cv)
    dbClose(cv)))

;; ---------------- b08_arrays schematic ----------------
procedure(b08Arrays(dir)
  let((cv x specs rows hasPuf r)
    b08Fresh(b08Lib "b08_arrays" "schematic")
    cv = dbOpenCellViewByType(b08Lib "b08_arrays" "schematic" "schematic" "w")
    x = b08PinColumn(cv 0.0 b08Ports(strcat(dir "/b08_arrays.v")))
    hasPuf = b08HasSym(b08Hans "puf_pulldown")

    ;; 09 Weight SRAM periphery
    specs = list(
      list(b08Hans "wl_buffer"    "XWS_WLD<31:0>" append(list(list("IN" "ws_wl<31:0>") list("WL" "WS_WLB<31:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "wl_buffer"    "XWS_WEB"       append(list(list("IN" "ws_wdrv_en")  list("WL" "WS_WE"))        b08Sup("VDD" "VSS")))
      list(b08Hans "wl_buffer"    "XWS_SAEB"      append(list(list("IN" "ws_sae")      list("WL" "WS_SAE"))       b08Sup("VDD" "VSS")))
      list(b08Hans "cutb_driver"  "XWS_PRED"      append(list(list("FBCUT" "ws_pre")   list("CUTB" "WS_PREB"))    b08Sup("VDD" "VSS")))
      list(b08Hans "cutb_driver"  "XWS_CUTB<31:0>" append(list(list("FBCUT" "ws_fbcut<31:0>") list("CUTB" "WS_CUTB<31:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "write_driver" "XWS_WD<15:0>"  append(list(list("WE" "WS_WE") list("DIN" "m_wdata<15:0>")
                                                              list("BL" "WS_BL<15:0>") list("BLB" "WS_BLB<15:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "bl_precharge" "XWS_PRE<15:0>" list(list("PRE_B" "WS_PREB") list("BL" "WS_BL<15:0>")
                                                       list("BLB" "WS_BLB<15:0>") list("VDD" "VDD!")))
      list(b08Hans "sense_amp"    "XWS_SA<15:0>"  append(list(list("SAE" "WS_SAE") list("BL" "WS_BL<15:0>") list("BLB" "WS_BLB<15:0>")
                                                              list("DOUT" "ws_sensed<15:0>") list("DOUTB" "WS_DOUTB<15:0>")) b08Sup("VDD" "VSS"))))
    if(hasPuf then
      specs = append(specs list(
        list(b08Hans "wl_buffer"    "XWS_PEB"       append(list(list("IN" "puf_eval") list("WL" "WS_PEVAL")) b08Sup("VDD" "VSS")))
        list(b08Hans "puf_pulldown" "XWS_PUF<15:0>" list(list("PEVAL" "WS_PEVAL") list("BL" "WS_BL<15:0>")
                                                         list("BLB" "WS_BLB<15:0>") list("VSS" "gnd!")))))
    else
      b08Note("puf_pulldown not found: PUF_EVAL runs without BL = BLB = 0 (README, item PUF)"))
    x = b08Column(cv x specs)

    ;; 09 Weight SRAM cells: row r = 16 fbc8t on wordline WS_WLB<r>
    rows = nil
    for(r 0 31
      rows = cons(list(b08Alex "fbc8t" sprintf(nil "XWS_R%d<15:0>" r)
                       append(list(list("WL" sprintf(nil "WS_WLB<%d>" r)) list("BL" "WS_BL<15:0>")
                                   list("BLB" "WS_BLB<15:0>") list("CUTB" sprintf(nil "WS_CUTB<%d>" r))) b08Sup("VDD" "VSS")))
                  rows))
    x = b08Column(cv x reverse(rows))

    ;; 10 DAMEM + Group MUX
    specs = list(
      list(b08Hans "wl_buffer"          "XDA_WLD<15:0>" append(list(list("IN" "da_wwl<15:0>") list("WL" "DA_WLB<15:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "wl_buffer"          "XDA_WEB"       append(list(list("IN" "da_wdrv_en")   list("WL" "DA_WE"))        b08Sup("VDD" "VSS")))
      list(b08Hans "write_driver"       "XDA_WD<15:0>"  append(list(list("WE" "DA_WE") list("DIN" "m_wdata<15:0>")
                                                                    list("BL" "DA_BL<15:0>") list("BLB" "DA_BLB<15:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "weight_line_buffer" "XDA_WLN<15:0>" append(list(list("W_IN" "weight_lines<15:0>") list("W_OUT" "DA_W<15:0>")) b08Sup("VDD" "VSS"))))
    x = b08Column(cv x specs)
    specs = list(
      list(b08Irene "damem_array16x16" "XDA_ARR" append(list(list("wl<15:0>" "DA_WLB<15:0>") list("bl<15:0>" "DA_BL<15:0>")
                                                             list("blb<15:0>" "DA_BLB<15:0>") list("weight<15:0>" "DA_W<15:0>")
                                                             list("dout<255:0>" "DA_DOUT<255:0>")) b08Sup("vdd" "vss")))
      list(b08Ana "group_mux" "XGMUX" append(list(list("grp_sel" "grp_sel") list("dout<0:255>" "DA_DOUT<0:255>")
                                                  list("ccu_in<0:127>" "ccu_in<0:127>")) b08Sup("VDD" "VSS"))))
    x = b08Column(cv x specs)

    ;; 12 DOMEM periphery: port A (write) on DM_BLA/DM_BLBA, port B (read) on DM_BLR/DM_BLBR
    specs = list(
      list(b08Hans "wl_buffer"    "XDM_WWD<15:0>" append(list(list("IN" "dm_wwl<15:0>") list("WL" "DM_WWLB<15:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "wl_buffer"    "XDM_RWD<15:0>" append(list(list("IN" "dm_rwl<15:0>") list("WL" "DM_RWLB<15:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "wl_buffer"    "XDM_WEB"       append(list(list("IN" "dm_wdrv_en")   list("WL" "DM_WE"))         b08Sup("VDD" "VSS")))
      list(b08Hans "wl_buffer"    "XDM_SAEB"      append(list(list("IN" "dm_sae")       list("WL" "DM_SAE"))        b08Sup("VDD" "VSS")))
      list(b08Hans "cutb_driver"  "XDM_PRED"      append(list(list("FBCUT" "dm_pre")    list("CUTB" "DM_PREB"))     b08Sup("VDD" "VSS")))
      list(b08Hans "write_driver" "XDM_WD<15:0>"  append(list(list("WE" "DM_WE") list("DIN" "m_wdata<15:0>")
                                                              list("BL" "DM_BLA<15:0>") list("BLB" "DM_BLBA<15:0>")) b08Sup("VDD" "VSS")))
      list(b08Hans "bl_precharge" "XDM_PRE<15:0>" list(list("PRE_B" "DM_PREB") list("BL" "DM_BLR<15:0>")
                                                       list("BLB" "DM_BLBR<15:0>") list("VDD" "VDD!")))
      list(b08Hans "sense_amp"    "XDM_SA<15:0>"  append(list(list("SAE" "DM_SAE") list("BL" "DM_BLR<15:0>") list("BLB" "DM_BLBR<15:0>")
                                                              list("DOUT" "dm_sensed<15:0>") list("DOUTB" "DM_DOUTB<15:0>")) b08Sup("VDD" "VSS"))))
    x = b08Column(cv x specs)

    ;; 12 DOMEM array (16 x 16 domem8t_cell): WL_A<r> / WL_B<r> = row r, BL_x<c> / BLB_x<c> = column c
    specs = list(
      list(b08Hans b08DomemCell "XDM_ARR" append(list(list("WL_A<15:0>" "DM_WWLB<15:0>") list("WL_B<15:0>" "DM_RWLB<15:0>")
                                                      list("BL_A<15:0>" "DM_BLA<15:0>") list("BLB_A<15:0>" "DM_BLBA<15:0>")
                                                      list("BL_B<15:0>" "DM_BLR<15:0>") list("BLB_B<15:0>" "DM_BLBR<15:0>"))
                                                 b08Sup("VDD" "VSS"))))
    x = b08Column(cv x specs)
    b08Finish(cv)))

;; ---------------- tb_b08_ams schematic ----------------
procedure(b08Tb()
  let((cv x v)
    b08Fresh(b08Lib "tb_b08_ams" "schematic")
    cv = dbOpenCellViewByType(b08Lib "tb_b08_ams" "schematic" "schematic" "w")
    x = b08Column(cv 0.0 list(list(b08Lib "b08_ams_stim" "I_STIM" b08Self(b08Lib "b08_ams_stim"))))
    x = plus(x 6.0)
    x = b08Column(cv x list(list(b08Lib "periph_ctrl" "I_CTRL" b08Self(b08Lib "periph_ctrl"))))
    x = plus(x 6.0)
    x = b08Column(cv x list(list(b08Lib "b08_arrays" "I_ARR" b08Self(b08Lib "b08_arrays"))))
    x = plus(x 6.0)
    v = b08Put(cv "analogLib" "vdc" "V0" x 0.0 list(list("PLUS" "VDD!") list("MINUS" "gnd!")))
    when(v dbReplaceProp(v "vdc" "string" "1"))
    b08Finish(cv)))

;; ---------------- config view ----------------
procedure(b08Config()
  let((cfg)
    cfg = hdbOpen(b08Lib "tb_b08_ams" "config" "w")
    if(!cfg then
      b08Err("config view not created; make it by hand (README step 4)")
    else
      hdbSetTopCellViewName(cfg b08Lib "tb_b08_ams" "schematic")
      hdbSetDefaultLibListString(cfg sprintf(nil "%s %s %s %s analogLib basic" b08Lib b08Alex b08Irene b08Ana))
      hdbSetDefaultViewListString(cfg "schematic verilog veriloga spectre")
      hdbSetDefaultStopListString(cfg "verilog veriloga spectre")
      hdbSave(cfg)
      hdbClose(cfg)
      b08Note("tb_b08_ams/config: b08_arrays uses its schematic (transistor level)"))))

;; ---------------- hierarchy and spec reports ----------------
;; Walk the schematic hierarchy under lib/cell and report every sub-cell whose library is not
;; defined in cds.lib under the name the schematic uses (the netlister would fail on it).
procedure(b08Refs(lib cell seen)
  let((cv key)
    key = strcat(lib "/" cell)
    unless(seen[key]
      seen[key] = t
      when(and(ddGetObj(lib cell "schematic") setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
        foreach(h cv~>instHeaders
          if(!ddGetObj(h~>libName) then
            b08Err(sprintf(nil "%s/%s uses %s/%s, but no library is defined as %s in cds.lib (ask the owner for that library's path and DEFINE it under exactly this name)"
                           lib cell h~>libName h~>cellName h~>libName))
          else
            b08Refs(h~>libName h~>cellName seen)))))))

;; One cell's pins, layout size and transistor sizes, written to port p.
procedure(b08SpecCell(p lib cell)
  let((cv)
    fprintf(p "== %s/%s\n" lib cell)
    unless(ddGetObj(lib cell) fprintf(p "  NOT FOUND (check cds.lib)\n"))
    when(and(ddGetObj(lib cell "symbol") setq(cv dbOpenCellViewByType(lib cell "symbol" "" "r")))
      fprintf(p "  pins:")
      foreach(x cv~>terminals fprintf(p " %s/%s" x~>name x~>direction))
      fprintf(p "\n"))
    when(and(ddGetObj(lib cell "layout") setq(cv dbOpenCellViewByType(lib cell "layout" "" "r")))
      fprintf(p "  layout W x H: %g x %g um\n"
              difference(rightEdge(cv~>bBox) leftEdge(cv~>bBox))
              difference(topEdge(cv~>bBox) bottomEdge(cv~>bBox))))
    when(and(ddGetObj(lib cell "schematic") setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
      fprintf(p "  schematic: %d instances; sub-cells:" length(cv~>instances))
      foreach(h cv~>instHeaders fprintf(p " %s/%s" h~>libName h~>cellName))
      fprintf(p "\n")
      foreach(x cv~>instances
        when(member(x~>cellName list("nch" "pch"))
          fprintf(p "    %s %s w=%L l=%L\n" x~>name x~>cellName x~>w x~>l))))
    t))

;; Write b08_spec.txt (in the folder Virtuoso was started from) for every cell the testbench uses.
procedure(b08Spec()
  let((p)
    p = outfile("b08_spec.txt")
    foreach(c list(list(b08Hans "wl_buffer") list(b08Hans "write_driver") list(b08Hans "bl_precharge")
                   list(b08Hans "sense_amp") list(b08Hans "weight_line_buffer") list(b08Hans "cutb_driver")
                   list(b08Hans "puf_pulldown") list(b08Hans b08DomemCell) list(b08Hans "domem8t_cell")
                   list(b08Alex "fbc8t") list(b08Irene "damem_array16x16") list(b08Irene "damem_row16")
                   list(b08Irene "damem9t_cell") list(b08Ana "group_mux"))
      unless(errset(b08SpecCell(p car(c) cadr(c)) t)
        fprintf(p "  (stopped: error while reading this cell)\n")))
    close(p)
    printf("B08: wrote b08_spec.txt\n")
    t))

;; ---------------- entry points ----------------
procedure(b08CheckCell(lib cell terms)
  let((m names)
    m = dbOpenCellViewByType(lib cell "symbol" "" "r")
    if(!m then
      b08Err(sprintf(nil "no symbol %s/%s (is %s in cds.lib?)" lib cell lib))
    else
      names = m~>terminals~>name
      foreach(tm terms
        unless(member(tm names)
          b08Err(sprintf(nil "%s/%s has no pin %s; its pins are %L" lib cell tm names))))
      b08Note(sprintf(nil "found %s/%s" lib cell)))))

procedure(b08Check()
  b08Errors = 0
  b08CheckCell(b08Hans "wl_buffer"          list("IN" "WL" "VDD" "VSS"))
  b08CheckCell(b08Hans "write_driver"       list("WE" "DIN" "BL" "BLB" "VDD" "VSS"))
  b08CheckCell(b08Hans "bl_precharge"       list("PRE_B" "BL" "BLB" "VDD"))
  b08CheckCell(b08Hans "sense_amp"          list("SAE" "BL" "BLB" "DOUT" "DOUTB" "VDD" "VSS"))
  b08CheckCell(b08Hans "weight_line_buffer" list("W_IN" "W_OUT" "VDD" "VSS"))
  b08CheckCell(b08Hans "cutb_driver"        list("FBCUT" "CUTB" "VDD" "VSS"))
  b08CheckCell(b08Alex "fbc8t"              list("WL" "BL" "BLB" "CUTB" "VDD" "VSS"))
  b08CheckCell(b08Irene "damem_array16x16"  list("wl<15:0>" "bl<15:0>" "blb<15:0>" "weight<15:0>" "dout<255:0>" "vdd" "vss"))
  b08CheckCell(b08Ana "group_mux"           list("grp_sel" "dout<0:255>" "ccu_in<0:127>" "VDD" "VSS"))
  b08CheckCell(b08Hans b08DomemCell         list("WL_A<15:0>" "WL_B<15:0>" "BL_A<15:0>" "BLB_A<15:0>"
                                                 "BL_B<15:0>" "BLB_B<15:0>" "VDD" "VSS"))
  b08CheckCell("analogLib" "vdc"            list("PLUS" "MINUS"))
  if(b08HasSym(b08Hans "puf_pulldown") then
    b08CheckCell(b08Hans "puf_pulldown" list("PEVAL" "BL" "BLB" "VSS"))
  else
    b08Note("puf_pulldown not drawn: optional, PUF_EVAL then runs without BL = BLB = 0"))
  ;; every library referenced anywhere below the cells we instantiate must be defined in cds.lib
  let((seen)
    seen = makeTable("b08seen" nil)
    foreach(c list(list(b08Alex "fbc8t") list(b08Irene "damem_array16x16") list(b08Ana "group_mux")
                   list(b08Hans b08DomemCell) list(b08Hans "wl_buffer") list(b08Hans "write_driver")
                   list(b08Hans "bl_precharge") list(b08Hans "sense_amp") list(b08Hans "weight_line_buffer")
                   list(b08Hans "cutb_driver"))
      b08Refs(car(c) cadr(c) seen)))
  ;; SKILL functions b08Build needs (schematic-editor ones are loaded by b08EnsureSch)
  b08EnsureSch()
  foreach(f '(pcreCompile schCreateInst schCreateWire schCreateWireLabel schCreatePin schCheck
              dbMoveFig hdbOpen)
    unless(fboundp(f) b08Err(sprintf(nil "SKILL function %s is not available in this Virtuoso" f))))
  unless(fboundp('schPinListToSymbol)
    b08Note("schPinListToSymbol not available: b08Build will draw plain box symbols instead (fine)"))
  printf("B08: check done, %d error(s)\n" b08Errors)
  b08Errors == 0)

procedure(b08Build(dir)
  let((d)
    d = simplifyFilename(dir)
    b08Errors = 0
    b08EnsureSch()
    b08Fresh(b08Lib "tb_b08_ams" "schematic")     ; drop copies left open by an earlier run
    b08Fresh(b08Lib "b08_arrays" "schematic")
    foreach(m list(list("periph_ctrl" "periph_ctrl.v") list("b08_ams_stim" "b08_ams_stim.v")
                   list("b08_arrays" "b08_arrays.v"))
      b08TextView(b08Lib car(m) strcat(d "/" cadr(m)))
      b08Symbol(b08Lib car(m) b08Ports(strcat(d "/" cadr(m)))))
    unless(errset(b08Arrays(d) t) b08Err("b08_arrays schematic stopped early (message above)"))
    unless(errset(b08Tb() t)      b08Err("tb_b08_ams schematic stopped early (message above)"))
    unless(errset(b08Config() t)  b08Err("config view not created; make it by hand (README step 4)"))
    printf("B08: build done, %d error(s)\n" b08Errors)
    printf("B08: NEXT: open each verilog view and File -> Save once (Library Manager -> %s ->\n" b08Lib)
    printf("B08:       periph_ctrl, b08_ams_stim, b08_arrays -> verilog) so Virtuoso re-parses the new text.\n")
    b08Errors == 0))

printf("B08: loaded b08_ams_build.il; run b08Check() then b08Build(\"<folder of this file>\")\n")
