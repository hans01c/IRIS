;; dagm_corridor_probe.il - read-only. Can the periphery reach the dagm_macro pins without
;; changing dagm_macro? For each pin it lists the metal and vias, at every level of the hierarchy,
;; inside three windows (top-level coordinates of dagm_macro):
;;   path   : wl<r>, weight<r> - from the pin to 2 um left of the macro edge (pin y +- 0.5)
;;            bl<c>, blb<c>     - from the pin to 1.5 um above the macro top (pin x +- 0.4)
;;   above  : the pin itself +- 0.3 um, every layer M1..M8 (can a via stack come down onto it?)
;; Transistors (tsmcN65 pcells) are reported only by their outline, not their contents.
;;
;; Usage in CIW (copy to ~/CRN65GP/ first):
;;   load("~/CRN65GP/dagm_corridor_probe.il")
;;   dcpAll()     ; -> dagm_corridor_probe.txt
;;   dcpBand()    ; -> dagm_band_probe.txt: the top band and both side margins of DAMEM, top two
;;                ;    levels only (dagm_macro and the DAMEM array, not the rows and cells)
;; Output in the folder Virtuoso was started from. Changes nothing.

dcpLib  = "AL_1388_final_project"
dcpCell = "dagm_macro"
dcpLayers = list("M1" "M2" "M3" "M4" "M5" "M6" "M7" "M8")
dcpMaxPerLayer = 12

procedure(dcpOver(a b)
  and(leqp(caar(a) caadr(b)) leqp(caar(b) caadr(a)) leqp(cadar(a) cadadr(b)) leqp(cadar(b) cadadr(a))))

procedure(dcpBox(b) sprintf(nil "(%.3f %.3f %.3f %.3f)" caar(b) cadar(b) caadr(b) cadadr(b)))

;; Collect list(layer box where) for everything in cv (transform xf to the top) overlapping win.
procedure(dcpCollect(cv xf win where acc)
  let((b)
    foreach(s cv~>shapes
      when(member(s~>layerName dcpLayers)
        b = dbTransformBBox(s~>bBox xf)
        when(dcpOver(b win) acc = cons(list(s~>layerName b where) acc))))
    foreach(v errset(cv~>vias)
      foreach(x v
        b = dbTransformBBox(x~>bBox xf)
        when(dcpOver(b win)
          acc = cons(list(sprintf(nil "via:%s" or(car(errset(x~>viaHeader~>viaDefName)) "?")) b where) acc))))
    foreach(i cv~>instances
      b = dbTransformBBox(i~>bBox xf)
      when(dcpOver(b win)
        if(equal(i~>libName "tsmcN65")
          then acc = cons(list(sprintf(nil "device:%s" i~>cellName) b where) acc)
          else when(i~>master
                 acc = dcpCollect(i~>master dbConcatTransform(i~>transform xf) win
                                  sprintf(nil "%s/%s(%s)" where i~>name i~>cellName) acc)))))
    when(cv~>mosaics acc = cons(list("note:mosaic-not-searched" cv~>bBox where) acc))
    acc))

procedure(dcpReport(p cv title win)
  let((items tab k n)
    items = dcpCollect(cv list(0:0 "R0" 1.0) win "top" nil)
    fprintf(p "  %s %s: %d objects\n" title dcpBox(win) length(items))
    tab = makeTable("t" nil)
    foreach(it items tab[car(it)] = cons(it tab[car(it)]))
    foreach(k sort(tab~>? 'alphalessp)
      n = 0
      fprintf(p "    %s x%d\n" k length(tab[k]))
      foreach(it tab[k]
        n = plus(n 1)
        when(leqp(n dcpMaxPerLayer)
          fprintf(p "      %s  %s\n" dcpBox(cadr(it)) caddr(it)))))
    t))

procedure(dcpAll()
  let((p cv bb t0 b c x y win nm)
    p = outfile("dagm_corridor_probe.txt")
    cv = dbOpenCellViewByType(dcpLib dcpCell "layout" "" "r")
    if(!cv then printf("DCP: cannot open %s/%s/layout\n" dcpLib dcpCell)
     else
      bb = cv~>bBox
      fprintf(p "dagm_corridor_probe: %s/%s bBox %s (read-only)\n" dcpLib dcpCell dcpBox(bb))
      foreach(tn sort(cv~>terminals~>name 'alphalessp)
        when(or(rexMatchp("^wl<" tn) rexMatchp("^weight<" tn) rexMatchp("^bl<" tn) rexMatchp("^blb<" tn))
          t0 = dbFindTermByName(cv tn)
          b = car(t0~>pins)~>fig~>bBox
          c = centerBox(b)
          x = xCoord(c)
          y = yCoord(c)
          fprintf(p "\n== %s pin %s %s\n" tn car(t0~>pins)~>fig~>layerName dcpBox(b))
          if(or(rexMatchp("^wl<" tn) rexMatchp("^weight<" tn))
            then win = list(list(difference(leftEdge(bb) 2.0) difference(y 0.5)) list(plus(rightEdge(b) 0.3) plus(y 0.5)))
            else win = list(list(difference(x 0.4) difference(bottomEdge(b) 0.3)) list(plus(x 0.4) plus(topEdge(bb) 1.5))))
          dcpReport(p cv "path " win)
          dcpReport(p cv "above" list(list(difference(x 0.3) difference(y 0.3)) list(plus(x 0.3) plus(y 0.3))))))
      dbClose(cv))
    close(p)
    printf("DCP: wrote dagm_corridor_probe.txt\n")
    t))

;; Like dcpCollect but only `depth` levels down (0 = this cellview only).
procedure(dcpCollectD(cv xf win where acc depth)
  let((b)
    foreach(s cv~>shapes
      when(member(s~>layerName dcpLayers)
        b = dbTransformBBox(s~>bBox xf)
        when(dcpOver(b win) acc = cons(list(s~>layerName b where) acc))))
    foreach(v errset(cv~>vias)
      foreach(x v
        b = dbTransformBBox(x~>bBox xf)
        when(dcpOver(b win)
          acc = cons(list(sprintf(nil "via:%s" or(car(errset(x~>viaHeader~>viaDefName)) "?")) b where) acc))))
    foreach(i cv~>instances
      b = dbTransformBBox(i~>bBox xf)
      when(dcpOver(b win)
        if(or(lessp(depth 1) equal(i~>libName "tsmcN65"))
          then acc = cons(list(sprintf(nil "inst:%s" i~>cellName) b sprintf(nil "%s/%s" where i~>name)) acc)
          else when(i~>master
                 acc = dcpCollectD(i~>master dbConcatTransform(i~>transform xf) win
                                   sprintf(nil "%s/%s(%s)" where i~>name i~>cellName) acc difference(depth 1))))))
    acc))

procedure(dcpBand()
  let((p cv items tab)
    p = outfile("dagm_band_probe.txt")
    cv = dbOpenCellViewByType(dcpLib dcpCell "layout" "" "r")
    if(!cv then printf("DCP: cannot open %s/%s/layout\n" dcpLib dcpCell)
     else
      fprintf(p "dagm_band_probe: %s/%s, shapes of dagm_macro and the DAMEM array only (read-only)\n" dcpLib dcpCell)
      foreach(w list(list("top band"     list(list(-1.0 276.0) list(113.2 282.6)))
                     list("left margin"  list(list(-1.0 -1.0)  list(16.2 276.0)))
                     list("right margin" list(list(83.5 -1.0)  list(104.0 276.0))))
        items = dcpCollectD(cv list(0:0 "R0" 1.0) cadr(w) "top" nil 1)
        fprintf(p "\n== %s %s: %d objects\n" car(w) dcpBox(cadr(w)) length(items))
        tab = makeTable("t" nil)
        foreach(it items tab[car(it)] = cons(it tab[car(it)]))
        foreach(k sort(tab~>? 'alphalessp)
          fprintf(p "  %s x%d\n" k length(tab[k]))
          foreach(it sort(tab[k] lambda((a b) lessp(cadar(cadr(a)) cadar(cadr(b)))))
            fprintf(p "    %s  %s\n" dcpBox(cadr(it)) caddr(it)))))
      dbClose(cv))
    close(p)
    printf("DCP: wrote dagm_band_probe.txt\n")
    t))
