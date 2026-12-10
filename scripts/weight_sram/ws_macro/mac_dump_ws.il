;; mac_dump_ws.il - copy of Ana's mac_dump.il (ana 63c0af2) with only the ws core. Run macDump() only, not macDumpWin().
;; mac_dump.il: writes the geometry the macro builder needs into ~/CRN65GP/mac_dump.txt
;; (array outlines, pins and edge shapes; periphery cell outlines, pins and shapes; via sizes).
;; Nothing is changed in any library except a scratch cell AL_periph/mac_probe (not saved).
;; CIW:
;;   load(simplifyFilename("~/CRN65GP/skill/mac_dump.il"))
;;   macDump()        ; all three arrays, outline band only  -> ~/CRN65GP/mac_dump.txt
;;   macDumpWin()     ; dagm_macro: left side, top and right edge in full -> ~/CRN65GP/mac_dump_da.txt

mdPath  = simplifyFilename("~/crn65gp/mac_dump.txt")   ;; Alex: lower-case folder
mdCores = list(  ;; ws only (Alex): dm / da entries removed
  list("ws" "SJ_1388_final_project" "weight_sram_array"))
mdPerLib   = "AL_periph"
mdPerCells = list("wl_buffer" "weight_line_buffer" "cutb_driver" "write_driver" "bl_precharge" "puf_pulldown" "sense_amp")
mdBand  = 2.0     ; core shapes this close to the outline are written (routing obstacles)
mdCoreLay = list("M1" "M2" "M3" "M4" "M5" "M6" "M7" "VIA1" "VIA2" "VIA3" "VIA4" "VIA5" "VIA6")
mdNshape = 0
mdNmos   = 0
mdWin    = nil     ; when set: windows (boxes) instead of the outline band

procedure(mdBoxStr(b) sprintf(nil "%.4f %.4f %.4f %.4f" leftEdge(b) bottomEdge(b) rightEdge(b) topEdge(b)))

procedure(mdInBand(b core)
  ;; is box b within mdBand of the outline of core (i.e. not deep inside)?
  !and(leftEdge(b) > leftEdge(core) + mdBand  rightEdge(b) < rightEdge(core) - mdBand
       bottomEdge(b) > bottomEdge(core) + mdBand  topEdge(b) < topEdge(core) - mdBand))

procedure(mdHitWin(b)
  exists(w mdWin and(leftEdge(b) <= rightEdge(w) rightEdge(b) >= leftEdge(w)
                     bottomEdge(b) <= topEdge(w) topEdge(b) >= bottomEdge(w))))

procedure(mdKeep(b core)
  if(mdWin then mdHitWin(b) else or(null(core) mdInBand(b core))))

procedure(mdShapeOut(port s xf lays core)
  when(and(s~>bBox member(s~>layerName lays) s~>objType != "label")
    let((b)
      b = dbTransformBBox(s~>bBox xf)
      when(mdKeep(b core)
        fprintf(port "SHAPE %s %s %s\n" s~>layerName s~>purpose mdBoxStr(b))
        mdNshape = mdNshape + 1))))

procedure(mdWalk(port cv xf lays core depth)
  foreach(s cv~>shapes mdShapeOut(port s xf lays core))
  foreach(i cv~>instances
    when(and(i~>master i~>transform i~>objType != "mosaicInst")
      let((ixf ib)
        ixf = dbConcatTransform(i~>transform xf)
        ib  = dbTransformBBox(i~>master~>bBox ixf)
        when(and(depth < 12 mdKeep(ib core))
          mdWalk(port i~>master ixf lays core depth + 1)))))
  foreach(m cv~>mosaics
    mdNmos = mdNmos + 1
    errset(
      let((mi mm orient x0 y0)
        mi = car(m~>instanceList)
        mm = mi~>master
        orient = or(car(errset(mi~>orient)) car(errset(m~>orient)) "R0")
        x0 = car(m~>xy)  y0 = cadr(m~>xy)
        when(depth <= 1
          fprintf(port "MOSAIC %s/%s rows %d cols %d uX %.4f uY %.4f xy %.4f %.4f orient %s\n"
                  mm~>libName mm~>cellName m~>rows m~>columns m~>uX m~>uY x0 y0 orient))
        for(r 0 m~>rows - 1
          for(c 0 m~>columns - 1
            let((txf ib)
              txf = dbConcatTransform(list(list(x0 + c * m~>uX y0 + r * m~>uY) orient 1.0) xf)
              ib  = dbTransformBBox(mm~>bBox txf)
              when(mdKeep(ib core)
                mdWalk(port mm txf lays core depth + 1)))))) t)))

procedure(mdTerms(port cv)
  foreach(tm cv~>terminals
    fprintf(port "TERM %s %s\n" tm~>name tm~>direction)
    foreach(p tm~>pins
      foreach(f or(p~>figs list(p~>fig))
        when(and(f f~>bBox)
          fprintf(port "PINFIG %s %s %s %s\n" tm~>name f~>layerName f~>purpose mdBoxStr(f~>bBox)))))))

procedure(mdSym(port lib cell)
  let((sym)
    sym = dbOpenCellViewByType(lib cell "symbol" nil "r")
    if(sym then
      fprintf(port "SYM ok\n")
      foreach(tm sym~>terminals fprintf(port "SYMTERM %s %s\n" tm~>name tm~>direction))
    else
      fprintf(port "SYM missing\n"))
    fprintf(port "SCH %s\n" if(ddGetObj(lib cell "schematic") "ok" "missing"))))

procedure(mdFindCell(cell)
  ;; every library that has cell with a layout view
  let((res)
    foreach(l ddGetLibList()
      when(ddGetObj(l~>name cell "layout") res = cons(l~>name res)))
    reverse(res)))

procedure(mdLayName(tf x)
  cond((stringp(x) x) (integerp(x) techGetLayerName(tf x)) (dbobjectp(x) x~>name) (t nil)))

procedure(mdFindVia(tf a b)
  let((hit l1 l2)
    foreach(vd tf~>viaDefs
      unless(hit
        l1 = mdLayName(tf or(vd~>layer1 vd~>layer1Name vd~>layer1Num))
        l2 = mdLayName(tf or(vd~>layer2 vd~>layer2Name vd~>layer2Num))
        when(or(and(l1 == a l2 == b) and(l1 == b l2 == a)) hit = vd)))
    hit))

procedure(macDump()
  let((port lib tf probe ncore nper)
    port = outfile(mdPath "w")
    unless(port error("mac_dump: cannot write %s\n" mdPath))
    mdNshape = 0  mdNmos = 0  ncore = 0  nper = 0
    fprintf(port "MACDUMP 1\n")
    ;; ---- cores
    foreach(c mdCores
      let((tag lib0 cell cv libs)
        tag = nth(0 c)  lib0 = nth(1 c)  cell = nth(2 c)
        libs = mdFindCell(cell)
        fprintf(port "FOUND %s %s %L\n" tag cell libs)
        unless(member(lib0 libs) when(libs lib0 = car(libs)))
        cv = when(member(lib0 libs) dbOpenCellViewByType(lib0 cell "layout" nil "r"))
        if(cv then
          fprintf(port "CORE %s %s %s ok\n" tag lib0 cell)
          fprintf(port "BBOX %s\n" mdBoxStr(cv~>bBox))
          when(cv~>prBoundary fprintf(port "PRB %s\n" mdBoxStr(cv~>prBoundary~>bBox)))
          mdTerms(port cv)
          mdSym(port lib0 cell)
          mdWalk(port cv list(0:0 "R0" 1.0) mdCoreLay cv~>bBox 0)
          fprintf(port "ENDCORE %s\n" tag)
          printf("mac_dump: core %s = %s/%s  %.3f x %.3f um, %d terminals\n" tag lib0 cell
                 rightEdge(cv~>bBox) - leftEdge(cv~>bBox) topEdge(cv~>bBox) - bottomEdge(cv~>bBox)
                 length(cv~>terminals))
          ncore = ncore + 1
        else
          fprintf(port "CORE %s %s %s missing\n" tag lib0 cell)
          printf("mac_dump: core %s: cannot open %s/%s layout (libraries with it: %L)\n" tag lib0 cell libs))))
    ;; ---- periphery cells
    foreach(cell mdPerCells
      let((cv)
        cv = dbOpenCellViewByType(mdPerLib cell "layout" nil "r")
        if(cv then
          fprintf(port "PER %s ok\n" cell)
          fprintf(port "BBOX %s\n" mdBoxStr(cv~>bBox))
          when(cv~>prBoundary fprintf(port "PRB %s\n" mdBoxStr(cv~>prBoundary~>bBox)))
          mdTerms(port cv)
          mdSym(port mdPerLib cell)
          mdWalk(port cv list(0:0 "R0" 1.0) list("M1" "M2" "M3" "M4" "OD" "PO" "NW" "PP" "NP" "CO" "VIA1" "VIA2") nil 0)
          fprintf(port "ENDPER %s\n" cell)
          nper = nper + 1
        else
          fprintf(port "PER %s missing\n" cell)
          printf("mac_dump: cannot open %s/%s layout\n" mdPerLib cell))))
    ;; ---- vias and layer rules
    lib = ddGetObj(mdPerLib)
    tf = techGetTechFile(lib)
    probe = dbOpenCellViewByType(mdPerLib "mac_probe" "layout" "maskLayout" "w")
    foreach(pr list(list("M1" "M2") list("M2" "M3") list("M3" "M4") list("M4" "M5") list("M5" "M6") list("M6" "M7"))
      let((vd v v2 cut)
        vd = mdFindVia(tf car(pr) cadr(pr))
        if(vd then
          v = dbCreateVia(probe vd list(0.0 0.0) "R0")
          v2 = car(errset(dbCreateVia(probe vd list(5.0 0.0) "R0"
                        list(list("layer1Enc" list(0.04 0.04)) list("layer2Enc" list(0.04 0.04))))))
          fprintf(port "VIA %s %s %s default %s enc04 %s\n" car(pr) cadr(pr) vd~>name mdBoxStr(v~>bBox)
                  if(v2 mdBoxStr(list(list(leftEdge(v2~>bBox) - 5.0 bottomEdge(v2~>bBox))
                                      list(rightEdge(v2~>bBox) - 5.0 topEdge(v2~>bBox)))) "refused"))
          fprintf(port "VIAPARAMS %s %L\n" vd~>name v~>params)
        else
          fprintf(port "VIA %s %s none\n" car(pr) cadr(pr)))))
    foreach(l list("M1" "M2" "M3" "M4" "M5" "M6" "M7")
      fprintf(port "RULE %s %L %L %L\n" l
              car(errset(techGetSpacingRule(tf "minWidth" l)))
              car(errset(techGetSpacingRule(tf "minSpacing" l)))
              car(errset(techGetSpacingRule(tf "minArea" l)))))
    when(probe dbClose(probe))
    fprintf(port "END\n")
    close(port)
    printf("mac_dump: cores %d of 3, periphery cells %d of 7, shapes %d, mosaics %d\n" ncore nper mdNshape mdNmos)
    printf("mac_dump: wrote %s\n" mdPath)
    t))

procedure(macDumpWin()
  ;; dagm_macro shapes in three windows (left 24 um, top 14 um, right 7 um), every metal layer
  let((port cv path)
    path = simplifyFilename("~/CRN65GP/mac_dump_da.txt")
    cv = dbOpenCellViewByType("AL_1388_final_project" "dagm_macro" "layout" nil "r")
    unless(cv error("mac_dump: cannot open AL_1388_final_project/dagm_macro layout\n"))
    port = outfile(path "w")
    mdNshape = 0  mdNmos = 0
    mdWin = list(list(list(-1.0 -1.0) list(24.0 283.0)) list(list(-1.0 268.0) list(113.0 283.0))
                 list(list(106.0 -1.0) list(113.0 283.0)))
    fprintf(port "MACDUMP 1\n")
    fprintf(port "CORE da AL_1388_final_project dagm_macro ok\n")
    fprintf(port "BBOX %s\n" mdBoxStr(cv~>bBox))
    when(cv~>prBoundary fprintf(port "PRB %s\n" mdBoxStr(cv~>prBoundary~>bBox)))
    mdTerms(port cv)
    mdWalk(port cv list(0:0 "R0" 1.0) mdCoreLay cv~>bBox 0)
    fprintf(port "ENDCORE da\n")
    fprintf(port "END\n")
    close(port)
    mdWin = nil
    printf("mac_dump: dagm_macro windows: %d shapes, %d mosaics -> %s\n" mdNshape mdNmos path)
    t))
