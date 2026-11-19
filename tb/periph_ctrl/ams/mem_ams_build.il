;; mem_ams_build.il - builds the memory mixed-signal (AMS) testbench tb_mem_ams in Virtuoso (Tutorial 6 flow).
;;
;; Creates in library memLib (final_project_lib):
;;   periph_ctrl   verilog view (periph_ctrl.v) + symbol
;;   mem_ams_driver  verilog view (mem_ams_driver.v) + symbol: plays 07 and checks every result
;;   mem_arrays    verilog view (mem_arrays.v, ideal arrays for bring-up) + symbol
;;                 + schematic view: the transistor-level arrays and periphery below
;;   tb_mem_ams    schematic (stim + periph_ctrl + mem_arrays + 1 V supply) and config view
;;
;; mem_arrays schematic (full arrays):
;;   09 Weight SRAM : 32 x 16 SJ_1388_final_project/fbc8t, 32 wl_buffer, 16 write_driver, 16 bl_precharge,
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
;; Usage in CIW (package extracted to ~/CRN65GP/mem_ams; close every mem / tb_mem window first):
;;   load("~/CRN65GP/mem_ams/mem_ams_build.il")
;;   memSpec()                         ; writes mem_spec.txt: pins, layout size, transistor sizes
;;   memCheck()                        ; reports missing cells, pins or libraries, changes nothing
;;   memBuild("~/CRN65GP/mem_ams")     ; creates or overwrites the cellviews listed above
;;   memPufPulldown()                  ; draws final_project_lib/puf_pulldown (schematic + symbol);
;;                                     ; run it once before memBuild, which then wires 16 of them
;; Every message starts with "MEM"; the last line gives the error count.

;; ---------------- settings ----------------
memLib     = "final_project_lib"    ; where the testbench is created
memHans    = "final_project_lib"    ; wl_buffer, write_driver, bl_precharge, sense_amp, ...
memAlex    = "SJ_1388_final_project" ; fbc8t, weight_sram_array; must be the name Alex's own
                                     ; schematics use (weight_sram_array instantiates
                                     ; SJ_1388_final_project/weight_sram_row16; was SJ_1388 until 11/19)
memIrene   = "IL_1388_final_project" ; damem_array16x16; must be the name Irene's own schematics use
                                     ; (her array instantiates IL_1388_final_project/damem_row16)
memAna     = "AL_1388_final_project" ; group_mux; Ana's schematics reference their sub-cells
                                     ; under this name (AL_1388_final_project/grp_mux_bit)
memDomemCell = "domem8t_array16"    ; Hans's 16 x 16 DOMEM array in memHans
;; Alex's 32 x 16 Weight SRAM array. memBuild uses it instead of placing 32 rows of fbc8t once its
;; symbol has every pin on the left of memWsArrayPins (memCheck prints its real pins; edit the
;; list if Alex names them differently).
memWsArray     = "weight_sram_array"
memWsArrayPins = list(list("WL<31:0>" "WS_WLB<31:0>") list("CUTB<31:0>" "WS_CUTB<31:0>")
                      list("BL<15:0>" "WS_BL<15:0>") list("BLB<15:0>" "WS_BLB<15:0>")
                      list("VDD" "VDD!") list("VSS" "gnd!"))
;; puf_pulldown (memPufPulldown): two identical NMOS, BL -> VSS and BLB -> VSS, gate PEVAL
;; (agreed with Alex on 11/18: nch_mac, W = 480n, L = 60n, mirror-symmetric in layout)
memPufLib  = "tsmcN65"
memPufCell = "nch_mac"
memPufW    = "480n"
memPufL    = "60n"
memStubLen = 0.5                    ; wire stub drawn from each pin, carries the net label
memGap     = 2.0                    ; vertical space between instances in a column
memColGap  = 4.0                    ; horizontal space between columns
memErrors  = 0

;; ---------------- messages ----------------
procedure(memErr(msg)
  memErrors = memErrors + 1
  printf("MEM ERROR: %s\n" msg)
  nil)

procedure(memNote(msg)
  printf("MEM: %s\n" msg)
  t)

procedure(memHasSym(lib cell)
  if(ddGetObj(lib cell "symbol") then t else nil))

;; t if lib/cell has a symbol with every pin in names
procedure(memHasPins(lib cell names)
  let((m have)
    m = and(memHasSym(lib cell) dbOpenCellViewByType(lib cell "symbol" "" "r"))
    have = and(m m~>terminals~>name)
    and(m forall(n names member(n have)) t)))

;; ---------------- Verilog ports -> pin list ----------------
;; Reads ANSI port declarations, one per line ("input wire [15:0] name,"), up to the ");" that
;; closes the port list, and returns list(list("name<15:0>" "input") ...), inout as "inputOutput".
procedure(memPorts(file)
  let((in line re endRe ports dir msb lsb name done)
    re = pcreCompile("^\\s*(input|output|inout)\\s+(?:wire\\s+|reg\\s+)?(?:\\[(\\d+):(\\d+)\\]\\s*)?([A-Za-z_][A-Za-z0-9_]*)")
    endRe = pcreCompile("^\\s*\\)\\s*;")
    in = infile(file)
    if(!in then
      memErr(sprintf(nil "cannot read %s" file))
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
procedure(memTextView(lib cell src)
  let((vobj fobj)
    vobj = ddGetObj(lib cell "verilog")
    cond(
      (!isFile(src)
        memErr(sprintf(nil "missing file %s" src)))
      (or(null(vobj) null(member("netlist.oa" vobj~>files~>name)))
        memErr(sprintf(nil "%s/%s has no valid verilog view. In Library Manager delete its verilog view if there is one, then File -> New -> Cell View (cell %s, view verilog, type Verilog), replace the text with %s, File -> Save (README step 2)"
                       lib cell cell src)))
      (t
        fobj = ddGetObj(lib cell "verilog" "verilog.v")
        sh(sprintf(nil "cp -f '%s' '%s'" src fobj~>writePath))
        memNote(sprintf(nil "%s/%s/verilog <- %s" lib cell src))))))

;; The schematic-editor SKILL functions (schCreateInst, schPinListToSymbol, ...) are loaded with the
;; editor. If they are not there yet, open one schematic in a window and close it again.
procedure(memEnsureSch()
  let((w)
    unless(and(fboundp('schCreateInst) fboundp('schPinListToSymbol))
      w = errset(geOpen(?lib memHans ?cell "wl_buffer" ?view "schematic" ?mode "r"))
      when(and(w car(w)) hiCloseWindow(car(w))))
    t))

;; One pin of the fallback symbol: a short line from the pin to the body, the pin square, the
;; terminal, and the pin name inside the body.
procedure(memSymPin(cv name dir xp xb y just)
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
procedure(memMakeSymbol(lib cell ports)
  let((cv ins outs n yb y xl xr)
    ins  = setof(p ports cadr(p) == "input")
    outs = setof(p ports cadr(p) != "input")
    n    = max(length(ins) length(outs))
    yb   = difference(0.0 times(0.125 plus(n 1)))
    xl   = difference(0.0 0.25)
    xr   = 2.25
    cv   = dbOpenCellViewByType(lib cell "symbol" "schematicSymbol" "w")
    if(!cv then
      memErr(sprintf(nil "cannot create %s/%s/symbol" lib cell))
    else
      dbCreateRect(cv list("device" "drawing") list(list(0.0 0.0) list(2.0 yb)))
      dbCreateRect(cv list("instance" "drawing") list(list(xl 0.25) list(xr yb)))
      errset(let((lb)
               lb = dbCreateLabel(cv list("annotate" "drawing7") list(0.0 0.125)
                                  "[@instanceName]" "lowerLeft" "R0" "stick" 0.0625)
               lb~>labelType = "NLPLabel"))
      y = -0.125
      foreach(p ins  memSymPin(cv car(p) cadr(p) xl 0.0 y "centerLeft")  y = difference(y 0.125))
      y = -0.125
      foreach(p outs memSymPin(cv car(p) cadr(p) xr 2.0 y "centerRight") y = difference(y 0.125))
      dbSave(cv)
      dbClose(cv)
      t)))

procedure(memSymbol(lib cell ports)
  let((old pl ok)
    if(!ports then
      memErr(sprintf(nil "no ports found for %s" cell))
    else
      memFresh(lib cell "symbol")
      old = ddGetObj(lib cell "symbol")
      when(old ddDeleteObj(old))
      if(fboundp('schPinListToSymbol) then
        pl = list(nil 'ports
                  mapcar(lambda((p) list(nil 'name car(p) 'direction cadr(p))) ports))
        ok = schPinListToSymbol(lib cell "symbol" pl)
      else
        memNote("schPinListToSymbol not available: drawing a plain box symbol instead")
        ok = memMakeSymbol(lib cell ports))
      if(ok then
        memNote(sprintf(nil "%s/%s/symbol (%d pins)" lib cell length(ports)))
      else
        memErr(sprintf(nil "symbol generation failed for %s/%s" lib cell))))))

;; ---------------- schematic drawing helpers ----------------
;; The instance's selection box (the dashed "instance" rectangle of the symbol), in schematic
;; coordinates. Pins sit on its edges, so the nearest edge tells which side a pin is on. (The
;; instance bBox also covers pin names and [@partName] text and gives the wrong side.)
;; Without an instance rectangle, use the box of every shape that is not text.
procedure(memInstBox(inst)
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
procedure(memFresh(lib cell view)
  foreach(cv dbGetOpenCellViews()
    when(and(cv~>libName == lib cv~>cellName == cell cv~>viewName == view)
      dbPurge(cv)))
  t)

;; Draw a short wire out of pin `term` of `inst`, away from the symbol, and label it `net`.
procedure(memWire(cv inst term net)
  let((mt fig bb c cx cy ib dl dr dbt dtp m p2 w)
    mt = car(setof(x inst~>master~>terminals x~>name == term))
    if(!mt then
      memErr(sprintf(nil "%s/%s has no pin %s (instance %s)" inst~>libName inst~>cellName term inst~>name))
    else
      fig = car(mt~>pins)~>fig
      bb  = dbTransformBBox(fig~>bBox inst~>transform)
      c   = centerBox(bb)
      cx  = xCoord(c)
      cy  = yCoord(c)
      ib  = memInstBox(inst)
      dl  = difference(cx leftEdge(ib))
      dr  = difference(rightEdge(ib) cx)
      dbt = difference(cy bottomEdge(ib))
      dtp = difference(topEdge(ib) cy)
      m   = min(dl dr dbt dtp)
      p2  = cond(
              ((m == dl)  list(difference(cx memStubLen) cy))
              ((m == dr)  list(plus(cx memStubLen) cy))
              ((m == dtp) list(cx plus(cy memStubLen)))
              (t          list(cx difference(cy memStubLen))))
      w = car(schCreateWire(cv "draw" "direct" list(c p2) 0.0625 0.0625 0.0))
      if(!w then
        memErr(sprintf(nil "no wire drawn for %s pin %s" inst~>name term))
      else
        schCreateWireLabel(cv w p2 net "lowerLeft" "R0" "stick" 0.0625 nil))
      w)))

;; Place lib/cell with the top-left corner of its box at (x, y) and label every (pin net) pair.
procedure(memPut(cv lib cell name x y conns)
  let((master inst ib)
    master = dbOpenCellViewByType(lib cell "symbol" "" "r")
    if(!master then
      memErr(sprintf(nil "no symbol %s/%s" lib cell))
    else
      inst = schCreateInst(cv master name list(x y) "R0")
      ib = inst~>bBox
      dbMoveFig(inst cv list(list(difference(x leftEdge(ib)) difference(y topEdge(ib))) "R0" 1.0))
      foreach(cn conns
        unless(errset(memWire(cv inst car(cn) cadr(cn)) t)
          memErr(sprintf(nil "could not wire %s pin %s to %s (message above)" name car(cn) cadr(cn)))))
      inst)))

;; Stack instances downwards from y = 0; specs = list(list(lib cell name conns) ...).
;; Returns the x where the next column starts.
procedure(memColumn(cv x specs)
  let((y right inst)
    y = 0.0
    right = x
    foreach(s specs
      inst = memPut(cv nth(0 s) nth(1 s) nth(2 s) x y nth(3 s))
      when(inst
        y = bottomEdge(inst~>bBox) - memGap
        right = max(right rightEdge(inst~>bBox))))
    right + memColGap))

;; Schematic pins named like the Verilog ports, so the schematic matches the symbol.
procedure(memPinColumn(cv x ports)
  let((y m pinInst ipin opin iopin)
    ipin  = dbOpenCellViewByType("basic" "ipin"  "symbol" "" "r")
    opin  = dbOpenCellViewByType("basic" "opin"  "symbol" "" "r")
    iopin = dbOpenCellViewByType("basic" "iopin" "symbol" "" "r")
    y = 0.0
    foreach(p ports
      m = cond(((cadr(p) == "input") ipin) ((cadr(p) == "output") opin) (t iopin))
      pinInst = schCreatePin(cv m car(p) cadr(p) nil list(x y) "R0")
      unless(pinInst memErr(sprintf(nil "cannot create pin %s" car(p))))
      y = y - 1.0)
    x + 10.0))

;; Every pin of lib/cell labelled with its own name (used for the top level).
procedure(memSelf(lib cell)
  let((m)
    m = dbOpenCellViewByType(lib cell "symbol" "" "r")
    if(m then mapcar(lambda((n) list(n n)) m~>terminals~>name) else nil)))

procedure(memSup(vdd vss)
  list(list(vdd "VDD!") list(vss "gnd!")))

procedure(memFinish(cv)
  let((r)
    r = schCheck(cv)
    memNote(sprintf(nil "%s/%s schematic checked: %L (errors warnings)" cv~>libName cv~>cellName r))
    when(and(integerp(car(r)) car(r) > 0)
      memErr(sprintf(nil "%s schematic has %d check error(s): open it and look at the markers" cv~>cellName car(r))))
    dbSave(cv)
    dbClose(cv)))

;; ---------------- mem_arrays schematic ----------------
procedure(memArrays(dir)
  let((cv x specs rows hasPuf r)
    memFresh(memLib "mem_arrays" "schematic")
    cv = dbOpenCellViewByType(memLib "mem_arrays" "schematic" "schematic" "w")
    x = memPinColumn(cv 0.0 memPorts(strcat(dir "/mem_arrays.v")))
    hasPuf = memHasSym(memHans "puf_pulldown")

    ;; 09 Weight SRAM periphery
    specs = list(
      list(memHans "wl_buffer"    "XWS_WLD<31:0>" append(list(list("IN" "ws_wl<31:0>") list("WL" "WS_WLB<31:0>")) memSup("VDD" "VSS")))
      list(memHans "wl_buffer"    "XWS_WEB"       append(list(list("IN" "ws_wdrv_en")  list("WL" "WS_WE"))        memSup("VDD" "VSS")))
      list(memHans "wl_buffer"    "XWS_SAEB"      append(list(list("IN" "ws_sae")      list("WL" "WS_SAE"))       memSup("VDD" "VSS")))
      list(memHans "cutb_driver"  "XWS_PRED"      append(list(list("FBCUT" "ws_pre")   list("CUTB" "WS_PREB"))    memSup("VDD" "VSS")))
      list(memHans "cutb_driver"  "XWS_CUTB<31:0>" append(list(list("FBCUT" "ws_fbcut<31:0>") list("CUTB" "WS_CUTB<31:0>")) memSup("VDD" "VSS")))
      list(memHans "write_driver" "XWS_WD<15:0>"  append(list(list("WE" "WS_WE") list("DIN" "m_wdata<15:0>")
                                                              list("BL" "WS_BL<15:0>") list("BLB" "WS_BLB<15:0>")) memSup("VDD" "VSS")))
      list(memHans "bl_precharge" "XWS_PRE<15:0>" list(list("PRE_B" "WS_PREB") list("BL" "WS_BL<15:0>")
                                                       list("BLB" "WS_BLB<15:0>") list("VDD" "VDD!")))
      list(memHans "sense_amp"    "XWS_SA<15:0>"  append(list(list("SAE" "WS_SAE") list("BL" "WS_BL<15:0>") list("BLB" "WS_BLB<15:0>")
                                                              list("DOUT" "ws_sensed<15:0>") list("DOUTB" "WS_DOUTB<15:0>")) memSup("VDD" "VSS"))))
    if(hasPuf then
      specs = append(specs list(
        list(memHans "wl_buffer"    "XWS_PEB"       append(list(list("IN" "puf_eval") list("WL" "WS_PEVAL")) memSup("VDD" "VSS")))
        list(memHans "puf_pulldown" "XWS_PUF<15:0>" list(list("PEVAL" "WS_PEVAL") list("BL" "WS_BL<15:0>")
                                                         list("BLB" "WS_BLB<15:0>") list("VSS" "gnd!")))))
    else
      memNote("puf_pulldown not found: PUF_EVAL runs without BL = BLB = 0 (run memPufPulldown() to create it)"))
    x = memColumn(cv x specs)

    ;; 09 Weight SRAM cells: Alex's array if its pins match memWsArrayPins, else row r = 16 fbc8t
    ;; on wordline WS_WLB<r> and CUTB WS_CUTB<r>
    if(memHasPins(memAlex memWsArray mapcar('car memWsArrayPins)) then
      memNote(sprintf(nil "Weight SRAM: using %s/%s" memAlex memWsArray))
      x = memColumn(cv x list(list(memAlex memWsArray "XWS_ARR" memWsArrayPins)))
    else
      when(memHasSym(memAlex memWsArray)
        memNote(sprintf(nil "%s/%s exists but its pins do not match memWsArrayPins: using 32 rows of fbc8t (memCheck lists its pins)"
                        memAlex memWsArray)))
      rows = nil
      for(r 0 31
        rows = cons(list(memAlex "fbc8t" sprintf(nil "XWS_R%d<15:0>" r)
                         append(list(list("WL" sprintf(nil "WS_WLB<%d>" r)) list("BL" "WS_BL<15:0>")
                                     list("BLB" "WS_BLB<15:0>") list("CUTB" sprintf(nil "WS_CUTB<%d>" r))) memSup("VDD" "VSS")))
                    rows))
      x = memColumn(cv x reverse(rows)))

    ;; 10 DAMEM + Group MUX
    specs = list(
      list(memHans "wl_buffer"          "XDA_WLD<15:0>" append(list(list("IN" "da_wwl<15:0>") list("WL" "DA_WLB<15:0>")) memSup("VDD" "VSS")))
      list(memHans "wl_buffer"          "XDA_WEB"       append(list(list("IN" "da_wdrv_en")   list("WL" "DA_WE"))        memSup("VDD" "VSS")))
      list(memHans "write_driver"       "XDA_WD<15:0>"  append(list(list("WE" "DA_WE") list("DIN" "m_wdata<15:0>")
                                                                    list("BL" "DA_BL<15:0>") list("BLB" "DA_BLB<15:0>")) memSup("VDD" "VSS")))
      list(memHans "weight_line_buffer" "XDA_WLN<15:0>" append(list(list("W_IN" "weight_lines<15:0>") list("W_OUT" "DA_W<15:0>")) memSup("VDD" "VSS"))))
    x = memColumn(cv x specs)
    specs = list(
      list(memIrene "damem_array16x16" "XDA_ARR" append(list(list("wl<15:0>" "DA_WLB<15:0>") list("bl<15:0>" "DA_BL<15:0>")
                                                             list("blb<15:0>" "DA_BLB<15:0>") list("weight<15:0>" "DA_W<15:0>")
                                                             list("dout<255:0>" "DA_DOUT<255:0>")) memSup("vdd" "vss")))
      list(memAna "group_mux" "XGMUX" append(list(list("grp_sel" "grp_sel") list("dout<0:255>" "DA_DOUT<0:255>")
                                                  list("ccu_in<0:127>" "ccu_in<0:127>")) memSup("VDD" "VSS"))))
    x = memColumn(cv x specs)

    ;; 12 DOMEM periphery: port A (write) on DM_BLA/DM_BLBA, port B (read) on DM_BLR/DM_BLBR
    specs = list(
      list(memHans "wl_buffer"    "XDM_WWD<15:0>" append(list(list("IN" "dm_wwl<15:0>") list("WL" "DM_WWLB<15:0>")) memSup("VDD" "VSS")))
      list(memHans "wl_buffer"    "XDM_RWD<15:0>" append(list(list("IN" "dm_rwl<15:0>") list("WL" "DM_RWLB<15:0>")) memSup("VDD" "VSS")))
      list(memHans "wl_buffer"    "XDM_WEB"       append(list(list("IN" "dm_wdrv_en")   list("WL" "DM_WE"))         memSup("VDD" "VSS")))
      list(memHans "wl_buffer"    "XDM_SAEB"      append(list(list("IN" "dm_sae")       list("WL" "DM_SAE"))        memSup("VDD" "VSS")))
      list(memHans "cutb_driver"  "XDM_PRED"      append(list(list("FBCUT" "dm_pre")    list("CUTB" "DM_PREB"))     memSup("VDD" "VSS")))
      list(memHans "write_driver" "XDM_WD<15:0>"  append(list(list("WE" "DM_WE") list("DIN" "m_wdata<15:0>")
                                                              list("BL" "DM_BLA<15:0>") list("BLB" "DM_BLBA<15:0>")) memSup("VDD" "VSS")))
      list(memHans "bl_precharge" "XDM_PRE<15:0>" list(list("PRE_B" "DM_PREB") list("BL" "DM_BLR<15:0>")
                                                       list("BLB" "DM_BLBR<15:0>") list("VDD" "VDD!")))
      list(memHans "sense_amp"    "XDM_SA<15:0>"  append(list(list("SAE" "DM_SAE") list("BL" "DM_BLR<15:0>") list("BLB" "DM_BLBR<15:0>")
                                                              list("DOUT" "dm_sensed<15:0>") list("DOUTB" "DM_DOUTB<15:0>")) memSup("VDD" "VSS"))))
    x = memColumn(cv x specs)

    ;; 12 DOMEM array (16 x 16 domem8t_cell): WL_A<r> / WL_B<r> = row r, BL_x<c> / BLB_x<c> = column c
    specs = list(
      list(memHans memDomemCell "XDM_ARR" append(list(list("WL_A<15:0>" "DM_WWLB<15:0>") list("WL_B<15:0>" "DM_RWLB<15:0>")
                                                      list("BL_A<15:0>" "DM_BLA<15:0>") list("BLB_A<15:0>" "DM_BLBA<15:0>")
                                                      list("BL_B<15:0>" "DM_BLR<15:0>") list("BLB_B<15:0>" "DM_BLBR<15:0>"))
                                                 memSup("VDD" "VSS"))))
    x = memColumn(cv x specs)
    memFinish(cv)))

;; ---------------- tb_mem_ams schematic ----------------
procedure(memTb()
  let((cv x v)
    memFresh(memLib "tb_mem_ams" "schematic")
    cv = dbOpenCellViewByType(memLib "tb_mem_ams" "schematic" "schematic" "w")
    x = memColumn(cv 0.0 list(list(memLib "mem_ams_driver" "I_STIM" memSelf(memLib "mem_ams_driver"))))
    x = plus(x 6.0)
    x = memColumn(cv x list(list(memLib "periph_ctrl" "I_CTRL" memSelf(memLib "periph_ctrl"))))
    x = plus(x 6.0)
    x = memColumn(cv x list(list(memLib "mem_arrays" "I_ARR" memSelf(memLib "mem_arrays"))))
    x = plus(x 6.0)
    v = memPut(cv "analogLib" "vdc" "V0" x 0.0 list(list("PLUS" "VDD!") list("MINUS" "gnd!")))
    when(v dbReplaceProp(v "vdc" "string" "1"))
    memFinish(cv)))

;; ---------------- config view ----------------
procedure(memConfig()
  let((cfg)
    cfg = hdbOpen(memLib "tb_mem_ams" "config" "w")
    if(!cfg then
      memErr("config view not created; make it by hand (README step 4)")
    else
      hdbSetTopCellViewName(cfg memLib "tb_mem_ams" "schematic")
      hdbSetDefaultLibListString(cfg sprintf(nil "%s %s %s %s analogLib basic" memLib memAlex memIrene memAna))
      hdbSetDefaultViewListString(cfg "schematic verilog veriloga spectre")
      hdbSetDefaultStopListString(cfg "verilog veriloga spectre")
      hdbSave(cfg)
      hdbClose(cfg)
      memNote("tb_mem_ams/config: mem_arrays uses its schematic (transistor level)"))))

;; ---------------- hierarchy and spec reports ----------------
;; Walk the schematic hierarchy under lib/cell and report every sub-cell whose library is not
;; defined in cds.lib under the name the schematic uses (the netlister would fail on it).
procedure(memRefs(lib cell seen)
  let((cv key)
    key = strcat(lib "/" cell)
    unless(seen[key]
      seen[key] = t
      when(and(ddGetObj(lib cell "schematic") setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
        foreach(h cv~>instHeaders
          if(!ddGetObj(h~>libName) then
            memErr(sprintf(nil "%s/%s uses %s/%s, but no library is defined as %s in cds.lib (ask the owner for that library's path and DEFINE it under exactly this name)"
                           lib cell h~>libName h~>cellName h~>libName))
          else
            memRefs(h~>libName h~>cellName seen)))))))

;; One cell's pins, layout size and transistor sizes, written to port p.
procedure(memSpecCell(p lib cell)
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

;; Write mem_spec.txt (in the folder Virtuoso was started from) for every cell the testbench uses.
procedure(memSpec()
  let((p)
    p = outfile("mem_spec.txt")
    foreach(c list(list(memHans "wl_buffer") list(memHans "write_driver") list(memHans "bl_precharge")
                   list(memHans "sense_amp") list(memHans "weight_line_buffer") list(memHans "cutb_driver")
                   list(memHans "puf_pulldown") list(memHans memDomemCell) list(memHans "domem8t_cell")
                   list(memAlex "fbc8t") list(memIrene "damem_array16x16") list(memIrene "damem_row16")
                   list(memIrene "damem9t_cell") list(memAna "group_mux"))
      unless(errset(memSpecCell(p car(c) cadr(c)) t)
        fprintf(p "  (stopped: error while reading this cell)\n")))
    close(p)
    printf("MEM: wrote mem_spec.txt\n")
    t))

;; ---------------- puf_pulldown ----------------
;; Set a transistor's W and L through its CDF, then run each parameter's callback so derived
;; parameters follow (errors in a callback are reported, not fatal).
procedure(memMosSize(inst w l)
  let((cdf par)
    cdf = cdfGetInstCDF(inst)
    foreach(pv list(list("w" w) list("l" l))
      par = and(cdf cdfFindParamByName(cdf car(pv)))
      if(!par then
        memErr(sprintf(nil "%s: no CDF parameter %s" inst~>name car(pv)))
      else
        par~>value = cadr(pv)
        when(and(stringp(par~>callback) !equal(par~>callback ""))
          cdfgData = cdf
          unless(errset(evalstring(par~>callback) t)
            memNote(sprintf(nil "%s: callback of %s failed (value is set; check it in the schematic)" inst~>name car(pv)))))))
    memNote(sprintf(nil "%s: %s/%s w = %s, l = %s" inst~>name inst~>libName inst~>cellName w l))
    t))

;; Draw final_project_lib/puf_pulldown: pins PEVAL (in), BL, BLB, VSS (inout); MN_BL: BL -> VSS and
;; MN_BLB: BLB -> VSS, both gated by PEVAL, identical. Then make its symbol. memBuild uses it.
procedure(memPufPulldown()
  let((cv x ports mn)
    memErrors = 0
    memEnsureSch()
    ports = list(list("PEVAL" "input") list("BL" "inputOutput") list("BLB" "inputOutput") list("VSS" "inputOutput"))
    memFresh(memHans "puf_pulldown" "schematic")
    cv = dbOpenCellViewByType(memHans "puf_pulldown" "schematic" "schematic" "w")
    if(!cv then
      memErr(sprintf(nil "cannot create %s/puf_pulldown/schematic" memHans))
    else
      x = memPinColumn(cv 0.0 ports)
      foreach(s list(list("MN_BL" "BL" 0.0) list("MN_BLB" "BLB" 4.0))
        mn = memPut(cv memPufLib memPufCell car(s) plus(x caddr(s)) 0.0
                    list(list("D" cadr(s)) list("G" "PEVAL") list("S" "VSS") list("B" "VSS")))
        when(mn memMosSize(mn memPufW memPufL)))
      memFinish(cv)
      memSymbol(memHans "puf_pulldown" ports))
    printf("MEM: puf_pulldown done, %d error(s); open its schematic and check w = %s, l = %s on both\n"
           memErrors memPufW memPufL)
    memErrors == 0))

;; Does Alex's fbc8t still size its transistors with ADE variables (wfbc, wpg)?
procedure(memFbcVars()
  let((cv vs p)
    when(and(ddGetObj(memAlex "fbc8t" "schematic") setq(cv dbOpenCellViewByType(memAlex "fbc8t" "schematic" "" "r")))
      foreach(i cv~>instances
        p = dbFindProp(i "w")
        when(and(p stringp(p~>value) member(p~>value list("wfbc" "wpg")) !member(p~>value vs))
          vs = cons(p~>value vs)))
      if(vs then
        memNote(sprintf(nil "fbc8t still uses ADE variables %L: set wfbc = 400n, wpg = 120n in ADE (Alex will fix them in the cell)" vs))
      else
        memNote("fbc8t has fixed widths: no ADE variables needed")))
    t))

;; ---------------- entry points ----------------
procedure(memCheckCell(lib cell terms)
  let((m names)
    m = dbOpenCellViewByType(lib cell "symbol" "" "r")
    if(!m then
      memErr(sprintf(nil "no symbol %s/%s (is %s in cds.lib?)" lib cell lib))
    else
      names = m~>terminals~>name
      foreach(tm terms
        unless(member(tm names)
          memErr(sprintf(nil "%s/%s has no pin %s; its pins are %L" lib cell tm names))))
      memNote(sprintf(nil "found %s/%s" lib cell)))))

procedure(memCheck()
  memErrors = 0
  memCheckCell(memHans "wl_buffer"          list("IN" "WL" "VDD" "VSS"))
  memCheckCell(memHans "write_driver"       list("WE" "DIN" "BL" "BLB" "VDD" "VSS"))
  memCheckCell(memHans "bl_precharge"       list("PRE_B" "BL" "BLB" "VDD"))
  memCheckCell(memHans "sense_amp"          list("SAE" "BL" "BLB" "DOUT" "DOUTB" "VDD" "VSS"))
  memCheckCell(memHans "weight_line_buffer" list("W_IN" "W_OUT" "VDD" "VSS"))
  memCheckCell(memHans "cutb_driver"        list("FBCUT" "CUTB" "VDD" "VSS"))
  memCheckCell(memAlex "fbc8t"              list("WL" "BL" "BLB" "CUTB" "VDD" "VSS"))
  memCheckCell(memIrene "damem_array16x16"  list("wl<15:0>" "bl<15:0>" "blb<15:0>" "weight<15:0>" "dout<255:0>" "vdd" "vss"))
  memCheckCell(memAna "group_mux"           list("grp_sel" "dout<0:255>" "ccu_in<0:127>" "VDD" "VSS"))
  memCheckCell(memHans memDomemCell         list("WL_A<15:0>" "WL_B<15:0>" "BL_A<15:0>" "BLB_A<15:0>"
                                                 "BL_B<15:0>" "BLB_B<15:0>" "VDD" "VSS"))
  memCheckCell("analogLib" "vdc"            list("PLUS" "MINUS"))
  if(memHasSym(memHans "puf_pulldown") then
    memCheckCell(memHans "puf_pulldown" list("PEVAL" "BL" "BLB" "VSS"))
  else
    memNote("puf_pulldown not drawn: run memPufPulldown() to create it (PUF_EVAL then gets BL = BLB = 0)"))
  memFbcVars()
  if(memHasSym(memAlex memWsArray) then
    let((m)
      m = dbOpenCellViewByType(memAlex memWsArray "symbol" "" "r")
      memNote(sprintf(nil "%s/%s pins: %L" memAlex memWsArray m~>terminals~>name))
      if(memHasPins(memAlex memWsArray mapcar('car memWsArrayPins)) then
        memNote("  they match memWsArrayPins: memBuild will use this array")
      else
        memNote("  they do not match memWsArrayPins: memBuild keeps 32 rows of fbc8t (edit memWsArrayPins)")))
  else
    memNote(sprintf(nil "%s/%s not found: memBuild places 32 rows of fbc8t" memAlex memWsArray)))
  ;; every library referenced anywhere below the cells we instantiate must be defined in cds.lib
  let((seen)
    seen = makeTable("memseen" nil)
    foreach(c list(list(memAlex "fbc8t") list(memIrene "damem_array16x16") list(memAna "group_mux")
                   list(memHans memDomemCell) list(memHans "wl_buffer") list(memHans "write_driver")
                   list(memHans "bl_precharge") list(memHans "sense_amp") list(memHans "weight_line_buffer")
                   list(memHans "cutb_driver") list(memHans "puf_pulldown") list(memAlex memWsArray))
      when(ddGetObj(car(c) cadr(c))
        memRefs(car(c) cadr(c) seen))))
  ;; SKILL functions memBuild needs (schematic-editor ones are loaded by memEnsureSch)
  memEnsureSch()
  foreach(f '(pcreCompile schCreateInst schCreateWire schCreateWireLabel schCreatePin schCheck
              dbMoveFig hdbOpen)
    unless(fboundp(f) memErr(sprintf(nil "SKILL function %s is not available in this Virtuoso" f))))
  unless(fboundp('schPinListToSymbol)
    memNote("schPinListToSymbol not available: memBuild will draw plain box symbols instead (fine)"))
  printf("MEM: check done, %d error(s)\n" memErrors)
  memErrors == 0)

procedure(memBuild(dir)
  let((d)
    d = simplifyFilename(dir)
    memErrors = 0
    memEnsureSch()
    memFresh(memLib "tb_mem_ams" "schematic")     ; drop copies left open by an earlier run
    memFresh(memLib "mem_arrays" "schematic")
    foreach(m list(list("periph_ctrl" "periph_ctrl.v") list("mem_ams_driver" "mem_ams_driver.v")
                   list("mem_arrays" "mem_arrays.v"))
      memTextView(memLib car(m) strcat(d "/" cadr(m)))
      memSymbol(memLib car(m) memPorts(strcat(d "/" cadr(m)))))
    unless(errset(memArrays(d) t) memErr("mem_arrays schematic stopped early (message above)"))
    unless(errset(memTb() t)      memErr("tb_mem_ams schematic stopped early (message above)"))
    unless(errset(memConfig() t)  memErr("config view not created; make it by hand (README step 4)"))
    printf("MEM: build done, %d error(s)\n" memErrors)
    printf("MEM: NEXT: open each verilog view and File -> Save once (Library Manager -> %s ->\n" memLib)
    printf("MEM:       periph_ctrl, mem_ams_driver, mem_arrays -> verilog) so Virtuoso re-parses the new text.\n")
    memErrors == 0))

printf("MEM: loaded mem_ams_build.il; run memCheck() then memBuild(\"<folder of this file>\"); memPufPulldown() draws puf_pulldown\n")
