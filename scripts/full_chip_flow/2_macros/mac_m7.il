;; mac_m7.il: where dagm_macro uses M7 (read only). Writes every M6 / M7 shape and every via that touches
;; M6 or M7, flattened, with the cell it belongs to, into ~/CRN65GP/mac_dump_m7.txt, and prints per cell
;; how many M7 shapes, M7 pins and M6-M7 vias it has.
;; CIW:
;;   load(simplifyFilename("~/CRN65GP/skill/mac_m7.il"))
;;   macM7Dump()

procedure(m7Box(b) sprintf(nil "%.4f %.4f %.4f %.4f" leftEdge(b) bottomEdge(b) rightEdge(b) topEdge(b)))

procedure(m7ViaName(v)
  or(car(errset(v~>viaHeader~>viaDefName)) car(errset(v~>viaHeader~>viaDef~>name))
     car(errset(v~>viaDefName)) "?"))

procedure(m7Walk(port cv xf depth cnt)
  let((k)
    k = cv~>cellName
    unless(cnt[k] cnt[k] = list(0 0 0 0))
    foreach(s cv~>shapes
      when(and(member(s~>layerName list("M6" "M7")) s~>bBox s~>objType != "label")
        fprintf(port "SHAPE %s %s %s %s\n" s~>layerName s~>purpose m7Box(dbTransformBBox(s~>bBox xf)) k)
        when(s~>layerName == "M7"
          cnt[k] = list(nth(0 cnt[k]) + 1 nth(1 cnt[k]) + if(s~>purpose == "pin" 1 0) nth(2 cnt[k]) nth(3 cnt[k])))))
    foreach(v cv~>vias
      let((nm)
        nm = m7ViaName(v)
        when(rexMatchp("M6|M7" nm)
          fprintf(port "VIA %s %s %s\n" nm m7Box(dbTransformBBox(v~>bBox xf)) k)
          when(rexMatchp("M7" nm)
            cnt[k] = list(nth(0 cnt[k]) nth(1 cnt[k]) nth(2 cnt[k]) + 1 nth(3 cnt[k]))))))
    foreach(tm cv~>terminals
      foreach(p tm~>pins
        foreach(f or(p~>figs list(p~>fig))
          when(and(f f~>bBox f~>layerName == "M7")
            fprintf(port "M7PIN %s %s %s\n" tm~>name m7Box(dbTransformBBox(f~>bBox xf)) k)
            cnt[k] = list(nth(0 cnt[k]) nth(1 cnt[k]) nth(2 cnt[k]) nth(3 cnt[k]) + 1)))))
    foreach(i cv~>instances
      when(and(i~>master i~>transform i~>objType != "mosaicInst" depth < 12)
        m7Walk(port i~>master dbConcatTransform(i~>transform xf) depth + 1 cnt)))
    t))

procedure(macM7Dump()
  let((cv port cnt path)
    path = simplifyFilename("~/CRN65GP/mac_dump_m7.txt")
    cv = dbOpenCellViewByType("AL_1388_final_project" "dagm_macro" "layout" nil "r")
    unless(cv error("mac_m7: cannot open AL_1388_final_project/dagm_macro layout\n"))
    port = outfile(path "w")
    cnt = makeTable("cnt" nil)
    fprintf(port "M7DUMP dagm_macro %s\n" m7Box(cv~>bBox))
    m7Walk(port cv list(0:0 "R0" 1.0) 0 cnt)
    fprintf(port "END\n")
    close(port)
    printf("mac_m7: per cell (one line per placement of the cell): M7 shapes, M7 shape pins, M6-M7 vias, M7 terminal pins\n")
    foreach(k cnt
      when(or(nth(0 cnt[k]) > 0 nth(2 cnt[k]) > 0 nth(3 cnt[k]) > 0)
        printf("   %-28s %L\n" k cnt[k])))
    printf("mac_m7: wrote %s\n" path)
    t))
