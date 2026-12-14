;; mem_dump.il - writes the memory AMS testbench (tb_mem_ams) as text: every pin, every connection, and every
;; transistor with its size, from tb_mem_ams down to the transistors. Read-only: changes nothing.
;;
;; mem_dump.txt holds:
;;   1. CONFIG    the config view's expand.cfg: which view AMS uses for each instance (I_ARR!)
;;   2. TOP       every net of tb_mem_ams and the instance pins on it (stimulus, periph_ctrl, arrays)
;;   3. BOUNDARY  every pin of mem_arrays (I_ARR): outside = the Verilog ports on that net
;;                (periph_ctrl / stimulus), inside = the periphery pins it reaches in the schematic
;;   4. CELLS     each distinct cell once, top-down: views, Verilog module header (RTL ports and
;;                their comments), schematic pins, instances with pin=net, transistors with
;;                w / l / nf / m and their D G S B nets, the cell's nets, transistors below it
;;
;; Usage in CIW (Virtuoso started with ams1388, so the current folder is ~/CRN65GP):
;;   load("~/CRN65GP/mem_ams/mem_dump.il")
;;   memDump()                          ; writes ./mem_dump.txt
;;   memDump("~/mem_dump.txt")          ; or another file
;;   memDump("chip_dump.txt" "tb_chip_ams" "<library of tb_chip_ams>")
;;                                      ; the whole-chip testbench (tb/full_chip_ams/ams): its arrays are
;;                                      ; found inside I_CORE (cim_core)
;; ADE settings (design variables wfbc / wpg, connect rules, analyses) are not stored in the
;; schematics, so they are not in this file; see the netlist (cds_globals.vams) or the ADE state.

unless(boundp('memLib) memLib = "final_project_lib")

memdStopLibs  = list("analogLib" "basic" "ahdlLib" "functional" "tsmcN65")
memdMosParams = list("w" "l" "nf" "fingers" "m" "multi" "wr")
memdMosRe     = pcreCompile("^(nch|pch|nmos|pmos)")
memdIterRe    = pcreCompile("<(\\d+):(\\d+)>$")
memdVendorRe  = pcreCompile("^(tcbn|tsmc)")   ; TSMC standard-cell libraries: TSMC IP, insides not written

;; TSMC standard cells (tcbn65gplus INVD1 ...): listed as instances and counted, but their
;; transistor-level insides are TSMC IP, so no CELL section is written for them.
procedure(memdVendor(lib)
  and(pcreExecute(memdVendorRe lib) t))

;; ---------------- small helpers ----------------
;; copies in an iterated instance name such as XWS_R0<15:0> (1 if not iterated)
procedure(memdIter(name)
  if(pcreExecute(memdIterRe name) then
    plus(abs(difference(atoi(pcreSubstitute(memdIterRe "\\1"))
                        atoi(pcreSubstitute(memdIterRe "\\2")))) 1)
  else
    1))

procedure(memdIterTag(x)
  let((n)
    n = memdIter(x~>name)
    if(greaterp(n 1) sprintf(nil " x%d" n) "")))

procedure(memdIsPin(x)
  and(equal(x~>libName "basic") member(x~>cellName list("ipin" "opin" "iopin" "sympin")) t))

procedure(memdIsMos(x)
  and(!memdIsPin(x) pcreExecute(memdMosRe x~>cellName) t))

;; cells we open down to their schematic (not PDK devices, not analogLib sources)
procedure(memdDescend(lib cell)
  and(!member(lib memdStopLibs) ddGetObj(lib cell "schematic") t))

procedure(memdVal(v)
  cond((null(v) "-")
       (stringp(v) v)
       (t sprintf(nil "%L" v))))

procedure(memdDir(d)
  cond((equal(d "input") "in")
       (equal(d "output") "out")
       (equal(d "inputOutput") "io")
       (t memdVal(d))))

procedure(memdNetName(it)
  if(it~>net it~>net~>name "(open)"))

procedure(memdPinDesc(x it)
  sprintf(nil "%s.%s(%s)" x~>name it~>name memdDir(it~>term~>direction)))

;; a transistor parameter: the value stored on the instance, else the CDF value
procedure(memdParam(x name)
  let((pr cdf par)
    pr = dbFindProp(x name)
    cond((pr memdVal(pr~>value))
         (and(fboundp('cdfGetInstCDF) setq(cdf cdfGetInstCDF(x)) setq(par cdfFindParamByName(cdf name)))
           memdVal(par~>value))
         (t nil))))

;; transistor pins in the order D G S B, other pins after them by name
procedure(memdTermRank(n)
  let((m)
    m = member(n list("D" "G" "S" "B"))
    if(m difference(4 length(m)) 9)))

procedure(memdTermLess(a b)
  let((ra rb)
    ra = memdTermRank(a~>name)
    rb = memdTermRank(b~>name)
    if(equal(ra rb) alphalessp(a~>name b~>name) lessp(ra rb))))

procedure(memdByName(a b)
  alphalessp(a~>name b~>name))

procedure(memdKeys(tbl)
  let((ks)
    foreach(k tbl ks = cons(k ks))
    ks))

;; ---------------- one instance on one line ----------------
;; "XWS_SA<15:0>  final_project_lib/sense_amp x16  BL=WS_BL<15:0> ..."
;; "M3  tsmcN65/pch  w=4u l=60n m=1 D=WL G=net5 S=VDD B=VDD"
procedure(memdInstLine(p x)
  let((parts v)
    parts = nil
    when(memdIsMos(x)
      foreach(nm memdMosParams
        when(setq(v memdParam(x nm))
          parts = cons(sprintf(nil "%s=%s" nm v) parts))))
    when(member(x~>libName list("analogLib" "ahdlLib"))
      foreach(pr x~>prop
        parts = cons(sprintf(nil "%s=%s" pr~>name memdVal(pr~>value)) parts)))
    foreach(it sort(copy(x~>instTerms) 'memdTermLess)
      parts = cons(sprintf(nil "%s=%s" it~>name memdNetName(it)) parts))
    fprintf(p "    %s  %s/%s%s  %s\n" x~>name x~>libName x~>cellName memdIterTag(x)
            buildString(reverse(parts) " "))
    t))

;; net name -> list of "INST.PIN(dir)" and "PIN:name(dir)"
procedure(memdNetTable(cv)
  let((tbl key)
    tbl = makeTable("memdNets" nil)
    foreach(tm cv~>terminals
      key = if(tm~>net tm~>net~>name tm~>name)
      tbl[key] = cons(sprintf(nil "PIN:%s(%s)" tm~>name memdDir(tm~>direction)) tbl[key]))
    foreach(x cv~>instances
      unless(memdIsPin(x)
        foreach(it x~>instTerms
          key = memdNetName(it)
          tbl[key] = cons(memdPinDesc(x it) tbl[key]))))
    tbl))

;; transistors below a cell, iterated instances counted per copy (m and nf not multiplied)
procedure(memdCount(lib cell memo)
  let((key cv n)
    key = strcat(lib "/" cell)
    n = memo[key]
    unless(n
      n = 0
      when(and(memdDescend(lib cell) setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
        foreach(x cv~>instances
          cond((memdIsPin(x) nil)
               (memdIsMos(x) setq(n plus(n memdIter(x~>name))))
               (memdDescend(x~>libName x~>cellName)
                 setq(n plus(n times(memdIter(x~>name) memdCount(x~>libName x~>cellName memo))))))))
      memo[key] = n)
    n))

;; ---------------- sections ----------------
;; Verilog view: copy the module header (from "module" to the ");" that closes the ports)
procedure(memdVerilog(p lib cell)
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

procedure(memdConfig(p lib top)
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

procedure(memdCell(p lib cell memo)
  let((obj cv nets)
    obj = ddGetObj(lib cell)
    fprintf(p "\n==== CELL %s/%s   views: %s   transistors below: %d\n" lib cell
            if(obj buildString(sort(obj~>views~>name 'alphalessp) " ") "NOT FOUND (check cds.lib)")
            memdCount(lib cell memo))
    when(ddGetObj(lib cell "verilog")
      fprintf(p "  -- verilog view (digital in AMS), module header:\n")
      memdVerilog(p lib cell))
    cond((memdDescend(lib cell)
           setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r"))
           fprintf(p "  -- schematic pins:")
           foreach(tm sort(copy(cv~>terminals) 'memdByName)
             fprintf(p " %s(%s)" tm~>name memdDir(tm~>direction)))
           fprintf(p "\n  -- instances (name  lib/cell xN-copies  pin=net; transistors also w l nf m):\n")
           foreach(x sort(copy(cv~>instances) 'memdByName)
             unless(memdIsPin(x) memdInstLine(p x)))
           setq(nets memdNetTable(cv))
           fprintf(p "  -- nets (net: everything on it):\n")
           foreach(k sort(memdKeys(nets) 'alphalessp)
             fprintf(p "    %s: %s\n" k buildString(sort(nets[k] 'alphalessp) " "))))
         (setq(cv dbOpenCellViewByType(lib cell "symbol" "" "r"))
           fprintf(p "  -- symbol pins (no schematic):")
           foreach(tm cv~>terminals fprintf(p " %s(%s)" tm~>name memdDir(tm~>direction)))
           fprintf(p "\n")))
    t))

;; top-level nets, then the RTL / schematic boundary at I_ARR
procedure(memdTop(p lib top)
  let((cv nets arr acv anets tm inner)
    cv = dbOpenCellViewByType(lib top "schematic" "" "r")
    if(!cv then
      fprintf(p "\n(no %s/%s/schematic)\n" lib top)
    else
      nets = memdNetTable(cv)
      fprintf(p "\n==== TOP %s/%s: every net (net: instance.pin(direction) ...)\n" lib top)
      foreach(k sort(memdKeys(nets) 'alphalessp)
        fprintf(p "  %s: %s\n" k buildString(sort(nets[k] 'alphalessp) " ")))
      arr = dbFindAnyInstByName(cv "I_ARR")
      ;; whole-chip testbench: the arrays sit one level down, I_CORE (cim_core) / I_ARR
      when(and(!arr setq(arr dbFindAnyInstByName(cv "I_CORE"))
               setq(cv dbOpenCellViewByType(arr~>libName arr~>cellName "schematic" "" "r")))
        nets = memdNetTable(cv)
        top  = sprintf(nil "%s (I_CORE)" cv~>cellName)
        arr  = dbFindAnyInstByName(cv "I_ARR"))
      when(and(arr setq(acv dbOpenCellViewByType(arr~>libName arr~>cellName "schematic" "" "r")))
        anets = memdNetTable(acv)
        fprintf(p "\n==== BOUNDARY: pins of %s/%s (I_ARR)\n" arr~>libName arr~>cellName)
        fprintf(p "  outside = the net in %s and the Verilog ports on it (digital blocks / driver)\n" top)
        fprintf(p "  inside  = the same pin's net in the %s schematic and the pins on it (transistor side)\n"
                arr~>cellName)
        foreach(it sort(copy(arr~>instTerms) 'memdByName)
          tm = dbFindTermByName(acv it~>name)
          inner = if(and(tm tm~>net) tm~>net~>name nil)
          fprintf(p "  %s (%s)\n" it~>name memdDir(it~>term~>direction))
          fprintf(p "     outside %s: %s\n" memdNetName(it)
                  buildString(sort(setof(s nets[memdNetName(it)] !rexMatchp("^I_ARR\\." s)) 'alphalessp) " "))
          if(inner then
            fprintf(p "     inside  %s: %s\n" inner
                    buildString(sort(setof(s anets[inner] !rexMatchp("^PIN:" s)) 'alphalessp) " "))
          else
            fprintf(p "     inside  (no pin %s in the schematic)\n" it~>name)))))
    t))

;; every distinct cell once, depth-first in instance-name order
procedure(memdWalk(p lib cell seen memo)
  let((key cv)
    key = strcat(lib "/" cell)
    unless(seen[key]
      seen[key] = t
      unless(errset(memdCell(p lib cell memo) t)
        fprintf(p "  (stopped: SKILL error while reading this cell; message in CIW)\n"))
      when(and(memdDescend(lib cell) setq(cv dbOpenCellViewByType(lib cell "schematic" "" "r")))
        foreach(x sort(copy(cv~>instances) 'memdByName)
          unless(or(memdIsPin(x) memdIsMos(x) member(x~>libName memdStopLibs) memdVendor(x~>libName))
            memdWalk(p x~>libName x~>cellName seen memo)))))
    t))

;; ---------------- entry point ----------------
procedure(memDump(@optional (file "mem_dump.txt") (top "tb_mem_ams") (lib memLib))
  let((path p seen memo)
    path = simplifyFilename(file)
    p = outfile(path)
    if(!p then
      printf("MEM: cannot write %s\n" path)
      nil
    else
      seen = makeTable("memdSeen" nil)
      memo = makeTable("memdMemo" nil)
      fprintf(p "%s: AMS testbench %s/%s as text, from memDump() in tb/periph_ctrl/ams/mem_dump.il\n"
              car(last(parseString(path "/"))) lib top)
      fprintf(p "date: %s\n" getCurrentTime())
      fprintf(p "format: directions in/out/io; iterated instances show xN copies; a bus keeps the name used\n")
      fprintf(p "        at each pin (WS_WLB<3> is bit 3 of WS_WLB<31:0>); transistor counts multiply\n")
      fprintf(p "        iterations but not m or nf.\n")
      fprintf(p "not here: ADE design variables (wfbc, wpg), connect rules, analyses (netlist cds_globals.vams);\n")
      fprintf(p "          insides of TSMC standard cells (tcbn*: TSMC IP, listed as instances and counted only).\n")
      unless(errset(memdConfig(p lib top) t)
        fprintf(p "(CONFIG stopped: SKILL error, see CIW)\n"))
      unless(errset(memdTop(p lib top) t)
        fprintf(p "(TOP / BOUNDARY stopped: SKILL error, see CIW)\n"))
      fprintf(p "\n==== CELLS, top-down, each once\n")
      memdWalk(p lib top seen memo)
      close(p)
      printf("MEM: wrote %s (%d cells)\n" path length(memdKeys(seen)))
      t)))

printf("MEM: loaded mem_dump.il; run memDump() to write mem_dump.txt\n")
