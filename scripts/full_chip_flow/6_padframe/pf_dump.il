;; pf_dump.il -- read-only dump for building the padframe.
;; Every view is opened read-only ("r") and closed again; nothing is edited or saved.
;;
;; CIW:   load("~/CRN65GP/pf_dump.il")
;;        pfDump()
;; Output: ~/CRN65GP/pf_dump.txt
;;   1. tpfn65gpgv2od3, tpan65gpgv2od3, tpbn65v: every cell, its views, layout size,
;;      PR boundary, pins (layer + box) and symbol terminals
;;   2. PadFrame 2x2 and DigAna layout: instances (master, origin, orientation),
;;      top-level shapes, labels and pins
;;   3. PadFrame 2x2 and DigAna schematic: instances and the net on every instance pin
;;   4. every library that has cim_chip_core: its views; the layout size and pins;
;;      the symbol / schematic terminals

pfLibs        = list("tpfn65gpgv2od3" "tpan65gpgv2od3" "tpbn65v")
pfExLib       = "PadFrame"
pfExCells     = list("2x2" "DigAna")
pfCoreCell    = "cim_chip_core"
pfMaxFig      = 24     ; pin shapes written per terminal of a library cell
pfMaxCoreFig  = 400    ; pin shapes written per terminal of the examples / the core
pfMaxShape    = 4000   ; top-level shapes written per example layout
pfLines = 0
pfDone  = 0
pfTotal = 1

procedure( pfB(b)
  if( b
    then sprintf(nil "%.3f %.3f %.3f %.3f" caar(b) cadar(b) caadr(b) cadadr(b))
    else "nil"))

procedure( pfP(port fmt @rest args)
  apply('fprintf append(list(port fmt) args))
  pfLines = pfLines + 1)

procedure( pfProg(msg)
  printf("[pfDump %3d%s] %s\n"
         if(pfTotal > 0 then (100 * pfDone) / pfTotal else 0) "%" msg))

procedure( pfPRB(port cv)
  let( (r)
    r = errset(cv~>prBoundary)
    when(r && car(r)
      pfP(port " PRB %s\n" pfB(car(r)~>bBox)))))

procedure( pfTerms(port cv maxFig)
  foreach(tm cv~>terminals
    let( (figs k)
      figs = nil
      foreach(p tm~>pins foreach(f p~>figs figs = cons(f figs)))
      pfP(port " TERM %s %s nfig %d\n" tm~>name tm~>direction length(figs))
      k = 0
      foreach(f reverse(figs)
        when(k < maxFig
          pfP(port "  PIN %s %s %s %s\n" tm~>name f~>layerName f~>purpose pfB(f~>bBox)))
        k = k + 1))))

procedure( pfOneCell(port libName c)
  let( (views cv)
    views = ddGetObj(libName c)~>views~>name
    pfP(port "CELL %s %s views %s\n" libName c buildString(views " "))
    when(member("layout" views)
      cv = dbOpenCellViewByType(libName c "layout" nil "r")
      if(cv
        then
          pfP(port " LBOX %s\n" pfB(cv~>bBox))
          pfPRB(port cv)
          pfP(port " NINST %d NSHAPE %d\n" length(cv~>instances) length(cv~>shapes))
          pfTerms(port cv pfMaxFig)
          dbClose(cv)
        else
          pfP(port " LAYOUT_OPEN_FAIL\n")))
    when(member("symbol" views)
      cv = dbOpenCellViewByType(libName c "symbol" nil "r")
      when(cv
        foreach(tm cv~>terminals pfP(port " SYMT %s %s\n" tm~>name tm~>direction))
        dbClose(cv)))
    t))

procedure( pfLibCells(port libName)
  let( (lib cells)
    lib = ddGetObj(libName)
    if( !lib
      then
        pfP(port "LIB %s MISSING\n" libName)
        printf("[pfDump] library %s not found -- check cds.lib\n" libName)
      else
        cells = sort(lib~>cells~>name 'alphalessp)
        pfP(port "LIB %s ncell %d path %s\n" libName length(cells) lib~>readPath)
        foreach(c cells
          unless(errset(pfOneCell(port libName c) t)
            pfP(port "ERR cell %s %s\n" libName c))
          pfDone = pfDone + 1
          when(remainder(pfDone 10) == 0
            pfProg(sprintf(nil "%s %s" libName c))))
        pfProg(sprintf(nil "%s done (%d cells)" libName length(cells))))))

procedure( pfExampleLayout(port lib cell)
  let( (cv k)
    cv = dbOpenCellViewByType(lib cell "layout" nil "r")
    if( !cv
      then pfP(port "EXL %s %s OPEN_FAIL\n" lib cell)
      else
        pfP(port "EXL %s %s LBOX %s\n" lib cell pfB(cv~>bBox))
        pfPRB(port cv)
        foreach(i cv~>instances
          pfP(port " INST %s %s %s %s %.3f %.3f %s BOX %s\n"
              i~>name i~>libName i~>cellName i~>viewName
              car(i~>xy) cadr(i~>xy) i~>orient pfB(i~>bBox)))
        errset(
          foreach(v cv~>vias
            pfP(port " VIA %s %.3f %.3f\n" v~>viaHeader~>viaDefName
                car(v~>origin) cadr(v~>origin))))
        k = 0
        foreach(s cv~>shapes
          when(k < pfMaxShape
            case(s~>objType
              ("label"
                pfP(port " LABEL %s %s %s %.3f %.3f\n" s~>theLabel s~>layerName s~>purpose
                    car(s~>xy) cadr(s~>xy)))
              ("path"
                pfP(port " PATH %s %s w %.3f %s\n" s~>layerName s~>purpose s~>width pfB(s~>bBox)))
              ("pathSeg"
                pfP(port " PSEG %s %s w %.3f %s\n" s~>layerName s~>purpose s~>width pfB(s~>bBox)))
              (t
                pfP(port " SHAPE %s %s %s %s\n" s~>objType s~>layerName s~>purpose pfB(s~>bBox)))))
          k = k + 1)
        pfP(port " NSHAPE %d\n" k)
        pfTerms(port cv pfMaxCoreFig)
        dbClose(cv))
    t))

procedure( pfExampleSch(port lib cell)
  let( (cv)
    cv = dbOpenCellViewByType(lib cell "schematic" nil "r")
    if( !cv
      then pfP(port "EXS %s %s OPEN_FAIL\n" lib cell)
      else
        pfP(port "EXS %s %s\n" lib cell)
        foreach(tm cv~>terminals pfP(port " STERM %s %s\n" tm~>name tm~>direction))
        foreach(i cv~>instances
          pfP(port " SINST %s %s %s\n" i~>name i~>libName i~>cellName)
          foreach(it i~>instTerms
            pfP(port "  IT %s %s\n" it~>name if(it~>net it~>net~>name "-"))))
        foreach(n cv~>nets pfP(port " SNET %s\n" n~>name))
        dbClose(cv))
    t))

procedure( pfCore(port)
  let( (libs cv c)
    libs = nil
    foreach(l ddGetLibList()
      c = ddGetObj(l~>name pfCoreCell)
      when(c
        pfP(port "COREVIEWS %s %s\n" l~>name buildString(c~>views~>name " "))
        when(member("layout" c~>views~>name) libs = cons(l~>name libs))))
    libs = reverse(libs)
    pfP(port "CORELIBS %s\n" buildString(libs " "))
    foreach(ln libs
      cv = dbOpenCellViewByType(ln pfCoreCell "layout" nil "r")
      if( !cv
        then pfP(port "CORE %s OPEN_FAIL\n" ln)
        else
          pfP(port "CORE %s LBOX %s\n" ln pfB(cv~>bBox))
          pfPRB(port cv)
          pfP(port " NINST %d\n" length(cv~>instances))
          pfTerms(port cv pfMaxCoreFig)
          dbClose(cv)))
    foreach(l ddGetLibList()
      foreach(vn list("symbol" "schematic")
        when(ddGetObj(l~>name pfCoreCell vn)
          cv = dbOpenCellViewByType(l~>name pfCoreCell vn nil "r")
          when(cv
            pfP(port "CORE%s %s\n" upperCase(vn) l~>name)
            foreach(tm cv~>terminals pfP(port " T %s %s\n" tm~>name tm~>direction))
            dbClose(cv)))))
    t))

procedure( pfDump()
  let( (path port lib)
    path = simplifyFilename("~/CRN65GP/pf_dump.txt")
    port = outfile(path)
    unless(port error("pfDump: cannot write %s" path))
    pfLines = 0
    pfDone  = 0
    pfTotal = length(pfExCells) * 2 + 1
    foreach(ln pfLibs
      lib = ddGetObj(ln)
      when(lib pfTotal = pfTotal + length(lib~>cells)))
    pfP(port "# pf_dump v1 %s\n" getCurrentTime())
    pfProg(sprintf(nil "start: %d steps" pfTotal))
    foreach(ln pfLibs
      unless(errset(pfLibCells(port ln) t) pfP(port "ERR lib %s\n" ln)))
    foreach(c pfExCells
      unless(errset(pfExampleLayout(port pfExLib c) t) pfP(port "ERR exl %s\n" c))
      pfDone = pfDone + 1
      pfProg(sprintf(nil "%s %s layout" pfExLib c)))
    foreach(c pfExCells
      unless(errset(pfExampleSch(port pfExLib c) t) pfP(port "ERR exs %s\n" c))
      pfDone = pfDone + 1
      pfProg(sprintf(nil "%s %s schematic" pfExLib c)))
    unless(errset(pfCore(port) t) pfP(port "ERR core\n"))
    pfDone = pfTotal
    pfProg(pfCoreCell)
    pfP(port "# end, %d lines before this one\n" pfLines)
    close(port)
    printf("[pfDump] done: %d lines -> %s\n" pfLines path)
    t))

printf("pf_dump.il loaded. Run: pfDump()\n")
