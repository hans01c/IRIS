;; mem_layout_probe.il - read-only. Dumps the layout facts needed to floorplan and route the
;; mem_arrays macro: size, pins (layer and position), labels, and the metal layers each cell uses.
;; It opens every layout in read mode and changes nothing.
;;
;; Usage in CIW (copy this file to ~/CRN65GP/ first):
;;   load("~/CRN65GP/mem_layout_probe.il")
;;   probeAll()
;; Output: mem_layout_probe.txt in the folder Virtuoso was started from (for example ~/CRN65GP/).
;; Library names must be the ones in cds.lib (same as mem_ams_build.il).

probeCells = list(
  list("final_project_lib" list("wl_buffer" "write_driver" "bl_precharge" "sense_amp"
                                "weight_line_buffer" "cutb_driver" "puf_pulldown"
                                "domem8t_cell" "domem8t_array16" "mem_arrays"))
  list("SJ_1388_final_project" list("weight_sram_array" "fbc8t"))
  list("IL_1388_final_project" list("damem_array16x16" "damem_row16" "domem8t_row16"))
  list("AL_1388_final_project" list("dagm_macro" "group_mux" "domem_array16")))
probeMaxPins   = 400   ; pins printed per cell
probeMaxLabels = 40    ; text labels printed per cell
probeMetals = list("M1" "M2" "M3" "M4" "M5" "M6" "M7" "M8" "M9" "AP"
                   "VIA1" "VIA2" "VIA3" "VIA4" "VIA5" "VIA6" "VIA7" "VIA8" "RV")
probeMemo = makeTable("probeMemo" nil)

procedure(probeBox(b)
  if(b then sprintf(nil "(%.3f %.3f)-(%.3f %.3f) W %.3f H %.3f"
                    caar(b) cadar(b) caadr(b) cadadr(b)
                    difference(caadr(b) caar(b)) difference(cadadr(b) cadar(b)))
    else "none"))

procedure(probeUnion(a b)
  list(list(min(caar(a) caar(b)) min(cadar(a) cadar(b)))
       list(max(caadr(a) caadr(b)) max(cadadr(a) cadadr(b)))))

;; Every metal / via layer used anywhere at or below cv (memoised per master).
procedure(probeLayers(cv)
  let((key tab)
    key = strcat(cv~>libName "/" cv~>cellName "/" cv~>viewName)
    unless(probeMemo[key]
      tab = makeTable("t" nil)
      foreach(s cv~>shapes
        when(member(s~>layerName probeMetals) tab[s~>layerName] = t))
      foreach(h cv~>instHeaders
        when(h~>master
          foreach(l probeLayers(h~>master) tab[l] = t)))
      probeMemo[key] = cons("-" sort(tab~>? 'alphalessp)))
    cdr(probeMemo[key])))

;; Metal / via shapes drawn at this level only (not inside sub-cells): count and extent.
procedure(probeOwnMetal(p cv)
  let((tab b)
    tab = makeTable("m" nil)
    foreach(s cv~>shapes
      when(member(s~>layerName probeMetals)
        b = tab[s~>layerName]
        tab[s~>layerName] = if(b then list(plus(car(b) 1) probeUnion(cadr(b) s~>bBox))
                              else list(1 s~>bBox))))
    foreach(k sort(tab~>? 'alphalessp)
      fprintf(p "  own %-5s %5d shapes, extent %s\n" k car(tab[k]) probeBox(cadr(tab[k]))))))

procedure(probeCell(p lib cell)
  let((cv n lbl)
    fprintf(p "\n== %s/%s\n" lib cell)
    cond(
      (!ddGetObj(lib) fprintf(p "  library not in cds.lib\n"))
      (!ddGetObj(lib cell "layout") fprintf(p "  no layout view\n"))
      (!setq(cv dbOpenCellViewByType(lib cell "layout" "" "r")) fprintf(p "  layout did not open\n"))
      (t
        fprintf(p "  bBox       %s\n" probeBox(cv~>bBox))
        when(cv~>prBoundary fprintf(p "  prBoundary %s\n" probeBox(cv~>prBoundary~>bBox)))
        fprintf(p "  layers used (all levels): %L\n" probeLayers(cv))
        fprintf(p "  instances: %d;" length(cv~>instances))
        foreach(h cv~>instHeaders
          fprintf(p " %s/%s x%d" h~>libName h~>cellName length(h~>instances)))
        fprintf(p "\n")
        probeOwnMetal(p cv)
        fprintf(p "  terminals: %d\n" length(cv~>terminals))
        n = 0
        foreach(tn sort(cv~>terminals~>name 'alphalessp)
          foreach(pin dbFindTermByName(cv tn)~>pins
            n = plus(n 1)
            when(leqp(n probeMaxPins)
              if(pin~>fig
                then fprintf(p "  pin %-14s %s %s %s\n" tn
                             or(pin~>fig~>layerName "inst") or(pin~>fig~>purpose "-")
                             probeBox(pin~>fig~>bBox))
                else fprintf(p "  pin %-14s (no shape)\n" tn)))))
        when(greaterp(n probeMaxPins) fprintf(p "  ... %d pins in total\n" n))
        lbl = setof(s cv~>shapes equal(s~>objType "label"))
        fprintf(p "  labels: %d\n" length(lbl))
        n = 0
        foreach(s lbl
          n = plus(n 1)
          when(leqp(n probeMaxLabels)
            fprintf(p "  label %-14s %s %s (%.3f %.3f)\n" s~>theLabel s~>layerName s~>purpose
                    car(s~>xy) cadr(s~>xy))))
        dbClose(cv)))
    t))

procedure(probeAll()
  let((p)
    p = outfile("mem_layout_probe.txt")
    fprintf(p "mem_layout_probe: layout facts for the mem_arrays floorplan (read-only)\n")
    foreach(lc probeCells
      foreach(c cadr(lc)
        unless(errset(probeCell(p car(lc) c) t)
          fprintf(p "  (stopped: error while reading %s/%s)\n" car(lc) c))))
    close(p)
    printf("PROBE: wrote mem_layout_probe.txt\n")
    t))
