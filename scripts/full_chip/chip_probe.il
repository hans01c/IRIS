;; chip_probe.il - read-only probes for scripts/full_chip/chip_gen.py. Every layout and schematic is
;; opened in read mode; nothing is changed or saved.
;;
;; Usage in CIW (pack_full_chip.sh puts this file in ~/CRN65GP/full_chip/; the pad libraries and
;; ExamplePadframe must be in cds.lib, TUT05 1.2):
;;   load("~/CRN65GP/full_chip/chip_probe.il")
;;   chProbePads("ExamplePadframe" "<the analog + digital example cell>")
;;       -> padframe_probe.txt: the example's instances, every cell it uses (size, pins), its
;;          top-level labels and pins, and its schematic connections (if it has a schematic)
;;   chProbePads("ExamplePadframe" "<cell>" '(("tpfn65gpgv2od3" "<cell>") ("tpan65gpgv2od3" "<cell>")))
;;       -> the same, plus cells the example does not use (for example an input pad with pull-down)
;;   chProbeBlock("final_project_lib" "cim_core")                -> cim_core_probe.txt
;;   chProbeBlock("<digital_top import library>" "digital_top")  -> digital_top_probe.txt
;;       -> the block's box, its pins, and the labels within chProbeEdgeTol of its edge, with the
;;          metal under each label (the imported digital_top has text labels only)
;; The files are written in the folder Virtuoso was started from (for example ~/CRN65GP/).
;; Copy them back to reports/full_chip/local/ (scp -O). They stay local: they list TSMC pad-cell
;; sizes and pin shapes.

chProbeEdgeTol  = 2.0   ; chProbeBlock: labels / pins this close to the block's box edge (um)
chProbeDepth    = 1     ; chProbeBlock: levels below the block searched for labels and pins
                        ; (1: the sub-blocks of cim_core; standard cells and pad cells are never entered)
chProbeSkipLibs = list("tcbn65gplus" "tsmcN65" "tpfn65gpgv2od3" "tpan65gpgv2od3" "tpbn65v" "basic" "analogLib")

procedure(chFmtBox(b)
  if(b then sprintf(nil "%.4f %.4f %.4f %.4f" caar(b) cadar(b) caadr(b) cadadr(b)) else "- - - -"))

procedure(chWord(s)
  if(and(s stringp(s) s != "") then buildString(parseString(s " ") "_") else "-"))

procedure(chPrb(cv)
  let((p)
    p = car(errset(cv~>prBoundary))
    if(p then p~>bBox else nil)))

;; MASTER line (box, PR boundary) and one MPIN line per pin shape of lib/cell, once per cell.
procedure(chMaster(p lib cell seen)
  let((key m)
    key = strcat(lib "/" cell)
    unless(seen[key]
      seen[key] = t
      m = and(ddGetObj(lib cell "layout") dbOpenCellViewByType(lib cell "layout" "" "r"))
      if(!m then
        fprintf(p "NOMASTER %s %s\n" lib cell)
       else
        fprintf(p "MASTER %s %s %s %s\n" lib cell chFmtBox(m~>bBox) chFmtBox(chPrb(m)))
        foreach(tm m~>terminals
          foreach(pin tm~>pins
            when(and(pin~>fig pin~>fig~>bBox)
              fprintf(p "MPIN %s %s %s %s %s %s %s\n" lib cell chWord(tm~>name) tm~>direction
                      or(pin~>fig~>layerName "-") or(pin~>fig~>purpose "-") chFmtBox(pin~>fig~>bBox)))))))
    t))

;; TPIN lines: the pin shapes of cv's own terminals, transformed by xf.
procedure(chPins(p cv xf)
  foreach(tm cv~>terminals
    foreach(pin tm~>pins
      when(and(pin~>fig pin~>fig~>bBox)
        fprintf(p "TPIN %s %s %s %s %s\n" chWord(tm~>name) tm~>direction
                or(pin~>fig~>layerName "-") or(pin~>fig~>purpose "-")
                chFmtBox(dbTransformBBox(pin~>fig~>bBox xf)))))))

;; The metal (purpose drawing) under a label, in cv's own coordinates, or nil.
procedure(chUnder(cv s)
  let((pt hits)
    pt = s~>xy
    hits = car(errset(dbGetOverlaps(cv list(pt pt) list(s~>layerName "drawing") 0 0)))
    hits = setof(h hits and(!listp(h) h~>objType != "label" h~>bBox))
    if(hits then car(hits)~>bBox else nil)))

procedure(chNearEdge(pt bb tol)
  let((x y)
    x = car(pt)
    y = cadr(pt)
    and(geqp(x difference(caar(bb) tol)) leqp(x plus(caadr(bb) tol))
        geqp(y difference(cadar(bb) tol)) leqp(y plus(cadadr(bb) tol))
        or(leqp(abs(difference(x caar(bb))) tol) leqp(abs(difference(x caadr(bb))) tol)
           leqp(abs(difference(y cadar(bb))) tol) leqp(abs(difference(y cadadr(bb))) tol)))))

;; Labels and pins of cv and of its sub-blocks down to `depth` levels, near the edge of bb.
procedure(chEdgeFacts(p cv xf depth bb)
  let((pt sb n)
    n = 0
    foreach(s cv~>shapes
      when(s~>objType == "label"
        pt = dbTransformPoint(s~>xy xf)
        when(chNearEdge(pt bb chProbeEdgeTol)
          sb = chUnder(cv s)
          fprintf(p "LABEL %s %s %s %.4f %.4f %s\n" chWord(s~>theLabel) s~>layerName s~>purpose
                  car(pt) cadr(pt) chFmtBox(if(sb then dbTransformBBox(sb xf) else nil)))
          n = plus(n 1))))
    when(greaterp(depth 0)
      foreach(i cv~>instances
        when(and(i~>master !member(i~>libName chProbeSkipLibs))
          chPins(p i~>master dbConcatTransform(i~>transform xf))
          n = plus(n chEdgeFacts(p i~>master dbConcatTransform(i~>transform xf) difference(depth 1) bb)))))
    n))

procedure(chProbePads(exLib exCell @optional extra)
  let((p cv sch seen file)
    file = "padframe_probe.txt"
    seen = makeTable("chSeen" nil)
    p = outfile(file)
    fprintf(p "# chip_probe padframe %s %s: read-only, for scripts/full_chip/chip_gen.py\n" exLib exCell)
    cv = and(ddGetObj(exLib exCell "layout") dbOpenCellViewByType(exLib exCell "layout" "" "r"))
    if(!cv then
      fprintf(p "ERROR no layout %s/%s\n" exLib exCell)
      printf("CHPROBE ERROR: no layout %s/%s (cds.lib? TUT05 1.2)\n" exLib exCell)
     else
      fprintf(p "CELL %s %s %s %s\n" exLib exCell chFmtBox(cv~>bBox) chFmtBox(chPrb(cv)))
      foreach(i cv~>instances
        fprintf(p "INST %s %s %s %.4f %.4f %s %s\n" chWord(i~>name) i~>libName i~>cellName
                car(i~>xy) cadr(i~>xy) i~>orient chFmtBox(i~>bBox)))
      when(cv~>mosaics fprintf(p "# %d mosaics not listed\n" length(cv~>mosaics)))
      foreach(h cv~>instHeaders chMaster(p h~>libName h~>cellName seen))
      foreach(s cv~>shapes
        when(s~>objType == "label"
          fprintf(p "LABEL %s %s %s %.4f %.4f - - - -\n" chWord(s~>theLabel) s~>layerName s~>purpose
                  car(s~>xy) cadr(s~>xy))))
      chPins(p cv list(list(0.0 0.0) "R0" 1.0))
      dbClose(cv))
    foreach(lc extra chMaster(p car(lc) cadr(lc) seen))
    sch = and(ddGetObj(exLib exCell "schematic") dbOpenCellViewByType(exLib exCell "schematic" "" "r"))
    if(!sch then
      fprintf(p "# no schematic view\n")
     else
      foreach(tm sch~>terminals fprintf(p "STERM %s %s\n" chWord(tm~>name) tm~>direction))
      foreach(i sch~>instances
        unless(member(i~>cellName list("ipin" "opin" "iopin"))
          fprintf(p "SINST %s %s %s\n" chWord(i~>name) i~>libName i~>cellName)
          foreach(it i~>instTerms
            fprintf(p "SCONN %s %s %s\n" chWord(i~>name) chWord(it~>name)
                    chWord(if(it~>net it~>net~>name nil))))))
      dbClose(sch))
    close(p)
    printf("CHPROBE: wrote %s\n" file)
    t))

procedure(chProbeBlock(lib cell @optional file)
  let((p cv n)
    file = or(file sprintf(nil "%s_probe.txt" cell))
    p = outfile(file)
    fprintf(p "# chip_probe block %s %s: read-only, for scripts/full_chip/chip_gen.py\n" lib cell)
    cv = and(ddGetObj(lib cell "layout") dbOpenCellViewByType(lib cell "layout" "" "r"))
    if(!cv then
      fprintf(p "ERROR no layout %s/%s\n" lib cell)
      printf("CHPROBE ERROR: no layout %s/%s\n" lib cell)
     else
      fprintf(p "CELL %s %s %s %s\n" lib cell chFmtBox(cv~>bBox) chFmtBox(chPrb(cv)))
      chPins(p cv list(list(0.0 0.0) "R0" 1.0))
      n = chEdgeFacts(p cv list(list(0.0 0.0) "R0" 1.0) chProbeDepth cv~>bBox)
      fprintf(p "# %d labels near the edge\n" n)
      dbClose(cv))
    close(p)
    printf("CHPROBE: wrote %s\n" file)
    t))
