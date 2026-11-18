;; b08_dump.il - writes the B08 AMS testbench as text: every pin, every connection, and every
;; transistor with its size, from tb_b08_ams down to the transistors. Read-only: changes nothing.
;;
;; b08_dump.txt holds:
;;   1. CONFIG    the config view's expand.cfg: which view AMS uses for each instance (I_ARR!)
;;   2. TOP       every net of tb_b08_ams and the instance pins on it (stimulus, periph_ctrl, arrays)
;;   3. BOUNDARY  every pin of b08_arrays (I_ARR): outside = the Verilog ports on that net
;;                (periph_ctrl / stimulus), inside = the periphery pins it reaches in the schematic
;;   4. CELLS     each distinct cell once, top-down: views, Verilog module header (RTL ports and
;;                their comments), schematic pins, instances with pin=net, transistors with
;;                w / l / nf / m and their D G S B nets, the cell's nets, transistors below it
;;
;; Usage in CIW (Virtuoso started with ams1388, so the current folder is ~/CRN65GP):
;;   load("~/CRN65GP/b08_ams/b08_dump.il")
;;   b08Dump()                          ; writes ./b08_dump.txt
;;   b08Dump("~/b08_dump.txt")          ; or another file
;; ADE settings (design variables wfbc / wpg, connect rules, analyses) are not stored in the
;; schematics, so they are not in this file; see the netlist (cds_globals.vams) or the ADE state.

unless(boundp('b08Lib) b08Lib = "final_project_lib")

b08dStopLibs  = list("analogLib" "basic" "ahdlLib" "functional" "tsmcN65")
b08dMosParams = list("w" "l" "nf" "fingers" "m" "multi" "wr")
b08dMosRe     = pcreCompile("^(nch|pch|nmos|pmos)")
b08dIterRe    = pcreCompile("<(\\d+):(\\d+)>$")
b08dVendorRe  = pcreCompile("^(tcbn|tsmc)")   ; TSMC standard-cell libraries: TSMC IP, insides not written

;; TSMC standard cells (tcbn65gplus INVD1 ...): listed as instances and counted, but their
;; transistor-level insides are TSMC IP, so no CELL section is written for them.
procedure(b08dVendor(lib)
  and(pcreExecute(b08dVendorRe lib) t))

;; ---------------- small helpers ----------------
;; copies in an iterated instance name such as XWS_R0<15:0> (1 if not iterated)
procedure(b08dIter(name)
  if(pcreExecute(b08dIterRe name) then
    plus(abs(difference(atoi(pcreSubstitute(b08dIterRe "\\1"))
                        atoi(pcreSubstitute(b08dIterRe "\\2")))) 1)
  else
    1))

procedure(b08dIterTag(x)
  let((n)
    n = b08dIter(x~>name)
    if(greaterp(n 1) sprintf(nil " x%d" n) "")))

procedure(b08dIsPin(x)
  and(equal(x~>libName "basic") member(x~>cellName list("ipin" "opin" "iopin" "sympin")) t))

procedure(b08dIsMos(x)
  and(!b08dIsPin(x) pcreExecute(b08dMosRe x~>cellName) t))

;; cells we open down to their schematic (not PDK devices, not analogLib sources)
procedure(b08dDescend(lib cell)
  and(!member(lib b08dStopLibs) ddGetObj(lib cell "schematic") t))

procedure(b08dVal(v)
  cond((null(v) "-")
       (stringp(v) v)
       (t sprintf(nil "%L" v))))

procedure(b08dDir(d)
  cond((equal(d "input") "in")
       (equal(d "output") "out")
       (equal(d "inputOutput") "io")
       (t b08dVal(d))))

procedure(b08dNetName(it)
  if(it~>net it~>net~>name "(open)"))

procedure(b08dPinDesc(x it)
  sprintf(nil "%s.%s(%s)" x~>name it~>name b08dDir(it~>term~>direction)))

;; a transistor parameter: the value stored on the instance, else the CDF value
procedure(b08dParam(x name)
  let((pr cdf par)
    pr = dbFindProp(x name)
    cond((pr b08dVal(pr~>value))
         (and(fboundp('cdfGetInstCDF) setq(cdf cdfGetInstCDF(x)) setq(par cdfFindParamByName(cdf name)))
           b08dVal(par~>value))
         (t nil))))

;; transistor pins in the order D G S B, other pins after them by name
procedure(b08dTermRank(n)
  let((m)
    m = member(n list("D" "G" "S" "B"))
    if(m difference(4 length(m)) 9)))

procedure(b08dTermLess(a b)
  let((ra rb)
    ra = b08dTermRank(a~>name)
    rb = b08dTermRank(b~>name)
    if(equal(ra rb) alphalessp(a~>name b~>name) lessp(ra rb))))

procedure(b08dByName(a b)
  alphalessp(a~>name b~>name))

procedure(b08dKeys(tbl)
  let((ks)
    foreach(k tbl ks = cons(k ks))
    ks))

;; ---------------- one instance on one line ----------------
;; "XWS_SA<15:0>  final_project_lib/sense_amp x16  BL=WS_BL<15:0> ..."
;; "M3  tsmcN65/pch  w=4u l=60n m=1 D=WL G=net5 S=VDD B=VDD"
procedure(b08dInstLine(p x)
  let((parts v)
    parts = nil
    when(b08dIsMos(x)
      foreach(nm b08dMosParams
        when(setq(v b08dParam(x nm))
          parts = cons(sprintf(nil "%s=%s" nm v) parts))))
    when(member(x~>libName list("analogLib" "ahdlLib"))
      foreach(pr x~>prop
        parts = cons(sprintf(nil "%s=%s" pr~>name b08dVal(pr~>value)) parts)))
    foreach(it sort(copy(x~>instTerms) 'b08dTermLess)
      parts = cons(sprintf(nil "%s=%s" it~>name b08dNetName(it)) parts))
    fprintf(p "    %s  %s/%s%s  %s\n" x~>name x~>libName x~>cellName b08dIterTag(x)
            buildString(reverse(parts) " "))
    t))

;; net name -> list of "INST.PIN(dir)" and "PIN:name(dir)"
procedure(b08dNetTable(cv)
  let((tbl key)
    tbl = makeTable("b08dNets" nil)
    foreach(tm cv~>terminals
      key = if(tm~>net tm~>net~>name tm~>name)
      tbl[key] = cons(sprintf(nil "PIN:%s(%s)" tm~>name b08dDir(tm~>direction)) tbl[key]))
    foreach(x cv~>instances
      unless(b08dIsPin(x)
        foreach(it x~>instTerms
          key = b08dNetName(it)
          tbl[key] = cons(b08dPinDesc(x it) tbl[key]))))
    tbl))

;; transistors below a cell, iterated instances counted per copy (m and nf not multiplied)
procedure(b08dCount(lib cell memo)
  let((key cv n)
    key = strcat(lib "/" cell)
    n = memo[key]
    unless(n
      n = 0
      when(and(b08dDescend(lib cell) setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
        foreach(x cv~>instances
          cond((b08dIsPin(x) nil)
               (b08dIsMos(x) setq(n plus(n b08dIter(x~>name))))
               (b08dDescend(x~>libName x~>cellName)
                 setq(n plus(n times(b08dIter(x~>name) b08dCount(x~>libName x~>cellName memo))))))))
      memo[key] = n)
    n))

;; ---------------- sections ----------------
;; Verilog view: copy the module header (from "module" to the ");" that closes the ports)
procedure(b08dVerilog(p lib cell)
  let((f in line on done modRe endRe)
    modRe = pcreCompile("^\\s*module\\b")
    endRe = pcreCompile("^\\s*\\)\\s*;")
    f = ddGetObj(lib cell "verilog" "verilog.v")
    in = and(f infile(ddGetObjReadPath(f)))
    if(!in then
      fprintf(p "  (cannot read the verilog view's verilog.v)\n")
    else
      while(and(!done gets(line in))
        when(pcreExecute(modRe line) on = t)
        when(on fprintf(p "  | %s" line))
        when(and(on pcreExecute(endRe line)) done = t))
      close(in))
    t))

procedure(b08dConfig(p lib top)
  let((f in line)
    fprintf(p "\n==== CONFIG %s/%s/config (expand.cfg: view bindings AMS uses)\n" lib top)
    f = ddGetObj(lib top "config" "expand.cfg")
    in = and(f infile(ddGetObjReadPath(f)))
    if(!in then
      fprintf(p "  (no config/expand.cfg found)\n")
    else
      while(gets(line in) fprintf(p "  | %s" line))
      close(in))
    t))

procedure(b08dCell(p lib cell memo)
  let((obj cv nets)
    obj = ddGetObj(lib cell)
    fprintf(p "\n==== CELL %s/%s   views: %s   transistors below: %d\n" lib cell
            if(obj buildString(sort(obj~>views~>name 'alphalessp) " ") "NOT FOUND (check cds.lib)")
            b08dCount(lib cell memo))
    when(ddGetObj(lib cell "verilog")
      fprintf(p "  -- verilog view (digital in AMS), module header:\n")
      b08dVerilog(p lib cell))
    cond((b08dDescend(lib cell)
           setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r"))
           fprintf(p "  -- schematic pins:")
           foreach(tm sort(copy(cv~>terminals) 'b08dByName)
             fprintf(p " %s(%s)" tm~>name b08dDir(tm~>direction)))
           fprintf(p "\n  -- instances (name  lib/cell xN-copies  pin=net; transistors also w l nf m):\n")
           foreach(x sort(copy(cv~>instances) 'b08dByName)
             unless(b08dIsPin(x) b08dInstLine(p x)))
           setq(nets b08dNetTable(cv))
           fprintf(p "  -- nets (net: everything on it):\n")
           foreach(k sort(b08dKeys(nets) 'alphalessp)
             fprintf(p "    %s: %s\n" k buildString(sort(nets[k] 'alphalessp) " "))))
         (setq(cv dbOpenCellViewByType(lib cell "symbol" "" "r"))
           fprintf(p "  -- symbol pins (no schematic):")
           foreach(tm cv~>terminals fprintf(p " %s(%s)" tm~>name b08dDir(tm~>direction)))
           fprintf(p "\n")))
    t))

;; top-level nets, then the RTL / schematic boundary at I_ARR
procedure(b08dTop(p lib top)
  let((cv nets arr acv anets tm inner)
    cv = dbOpenCellViewByType(lib top "schematic" "" "r")
    if(!cv then
      fprintf(p "\n(no %s/%s/schematic)\n" lib top)
    else
      nets = b08dNetTable(cv)
      fprintf(p "\n==== TOP %s/%s: every net (net: instance.pin(direction) ...)\n" lib top)
      foreach(k sort(b08dKeys(nets) 'alphalessp)
        fprintf(p "  %s: %s\n" k buildString(sort(nets[k] 'alphalessp) " ")))
      arr = dbFindAnyInstByName(cv "I_ARR")
      when(and(arr setq(acv dbOpenCellViewByType(arr~>libName arr~>cellName "schematic" "" "r")))
        anets = b08dNetTable(acv)
        fprintf(p "\n==== BOUNDARY: pins of %s/%s (I_ARR)\n" arr~>libName arr~>cellName)
        fprintf(p "  outside = the net in %s and the Verilog ports on it (periph_ctrl / stimulus)\n" top)
        fprintf(p "  inside  = the same pin's net in the %s schematic and the pins on it (transistor side)\n"
                arr~>cellName)
        foreach(it sort(copy(arr~>instTerms) 'b08dByName)
          tm = dbFindTermByName(acv it~>name)
          inner = if(and(tm tm~>net) tm~>net~>name nil)
          fprintf(p "  %s (%s)\n" it~>name b08dDir(it~>term~>direction))
          fprintf(p "     outside %s: %s\n" b08dNetName(it)
                  buildString(sort(setof(s nets[b08dNetName(it)] !rexMatchp("^I_ARR\\." s)) 'alphalessp) " "))
          if(inner then
            fprintf(p "     inside  %s: %s\n" inner
                    buildString(sort(setof(s anets[inner] !rexMatchp("^PIN:" s)) 'alphalessp) " "))
          else
            fprintf(p "     inside  (no pin %s in the schematic)\n" it~>name)))))
    t))

;; every distinct cell once, depth-first in instance-name order
procedure(b08dWalk(p lib cell seen memo)
  let((key cv)
    key = strcat(lib "/" cell)
    unless(seen[key]
      seen[key] = t
      unless(errset(b08dCell(p lib cell memo) t)
        fprintf(p "  (stopped: SKILL error while reading this cell; message in CIW)\n"))
      when(and(b08dDescend(lib cell) setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
        foreach(x sort(copy(cv~>instances) 'b08dByName)
          unless(or(b08dIsPin(x) b08dIsMos(x) member(x~>libName b08dStopLibs) b08dVendor(x~>libName))
            b08dWalk(p x~>libName x~>cellName seen memo)))))
    t))

;; ---------------- entry point ----------------
procedure(b08Dump(@optional (file "b08_dump.txt") (top "tb_b08_ams"))
  let((path p seen memo)
    path = simplifyFilename(file)
    p = outfile(path)
    if(!p then
      printf("B08: cannot write %s\n" path)
      nil
    else
      seen = makeTable("b08dSeen" nil)
      memo = makeTable("b08dMemo" nil)
      fprintf(p "b08_dump.txt: B08 AMS testbench %s/%s as text, from b08Dump() in tb/periph_ctrl/ams/b08_dump.il\n"
              b08Lib top)
      fprintf(p "date: %s\n" getCurrentTime())
      fprintf(p "format: directions in/out/io; iterated instances show xN copies; a bus keeps the name used\n")
      fprintf(p "        at each pin (WS_WLB<3> is bit 3 of WS_WLB<31:0>); transistor counts multiply\n")
      fprintf(p "        iterations but not m or nf.\n")
      fprintf(p "not here: ADE design variables (wfbc, wpg), connect rules, analyses (netlist cds_globals.vams);\n")
      fprintf(p "          insides of TSMC standard cells (tcbn*: TSMC IP, listed as instances and counted only).\n")
      unless(errset(b08dConfig(p b08Lib top) t)
        fprintf(p "(CONFIG stopped: SKILL error, see CIW)\n"))
      unless(errset(b08dTop(p b08Lib top) t)
        fprintf(p "(TOP / BOUNDARY stopped: SKILL error, see CIW)\n"))
      fprintf(p "\n==== CELLS, top-down, each once\n")
      b08dWalk(p b08Lib top seen memo)
      close(p)
      printf("B08: wrote %s (%d cells)\n" path length(b08dKeys(seen)))
      t)))

printf("B08: loaded b08_dump.il; run b08Dump() to write b08_dump.txt\n")
