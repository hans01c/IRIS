;; pf_dump3.il -- read-only dump for the pad-to-core wiring (stage B).
;; Every view is opened read-only and closed again; nothing is edited or saved.
;; CIW:   load("~/CRN65GP/pf_dump3.il")
;;        pfDump3()
;; Output: ~/CRN65GP/pf_dump3.txt
;;   1. AL_core/cim_chip_core layout: every top-level shape, via and label within 10 um of the
;;      four core edges (rings, stripe ends, pins)
;;   2. all pin shapes (no limit) of the pad cells used, the PCLAMP and the DCAP64 decap cell

pf3Pads = list(list("tpfn65gpgv2od3" "PVDD1DGZ") list("tpfn65gpgv2od3" "PVSS1DGZ")
               list("tpfn65gpgv2od3" "PVDD1ANA") list("tpfn65gpgv2od3" "PVSS1ANA")
               list("tpfn65gpgv2od3" "PDIDGZ")   list("tpfn65gpgv2od3" "PDDDGZ")
               list("tpfn65gpgv2od3" "PDO02CDG") list("tpfn65gpgv2od3" "PVDD2POC")
               list("tpfn65gpgv2od3" "PCLAMP1ANA") list("tcbn65gplus" "DCAP64"))

procedure( pf3S(x) sprintf(nil "%L" x))

procedure( pf3Band(port cv name box)
  let( (objs n)
    objs = dbGetOverlaps(cv box nil 0)
    n = 0
    fprintf(port "BAND %s %s nobj %d\n" name pf3S(box) length(objs))
    foreach(o objs
      errset(
        cond(
          (member(o~>objType list("rect" "path" "polygon" "pathSeg"))
            fprintf(port " S %s %s %s w %s box %s\n" o~>objType pf3S(o~>layerName) pf3S(o~>purpose)
                    pf3S(o~>width) pf3S(o~>bBox))
            n = n + 1)
          ((o~>objType == "label" || o~>objType == "textDisplay")
            fprintf(port " L %s %s %s xy %s\n" pf3S(o~>theLabel) pf3S(o~>layerName) pf3S(o~>purpose) pf3S(o~>xy))
            n = n + 1)
          ((o~>objType == "stdVia" || o~>objType == "customVia")
            fprintf(port " V %s %s box %s\n" pf3S(o~>viaHeader~>viaDefName) pf3S(o~>origin) pf3S(o~>bBox))
            n = n + 1)
          (t nil)) t))
    fprintf(port " NWRITTEN %d\n" n)
    n))

procedure( pf3Cell(port lib cell)
  let( (cv)
    cv = dbOpenCellViewByType(lib cell "layout" nil "r")
    if( !cv
      then fprintf(port "CELL %s %s OPEN_FAIL\n" lib cell)
      else
        fprintf(port "CELL %s %s bBox %s prb %s\n" lib cell pf3S(cv~>bBox)
                pf3S(car(errset(cv~>prBoundary~>bBox))))
        foreach(tm cv~>terminals
          foreach(p tm~>pins
            foreach(f p~>figs
              fprintf(port " P %s %s %s %s\n" tm~>name pf3S(f~>layerName) pf3S(f~>purpose) pf3S(f~>bBox)))))
        dbClose(cv))
    t))

procedure( pfDump3()
  let( (path port cv b x1 y1 x0r y0t k)
    path = simplifyFilename("~/CRN65GP/pf_dump3.txt")
    port = outfile(path)
    unless(port error("pfDump3: cannot write %s" path))
    fprintf(port "# pf_dump3 v1 %s\n" getCurrentTime())
    cv = dbOpenCellViewByType("AL_core" "cim_chip_core" "layout" nil "r")
    unless(cv error("pfDump3: cannot open AL_core/cim_chip_core layout"))
    b = cv~>bBox
    x1 = caadr(b)  y1 = cadadr(b)
    x0r = x1 - 10.0
    y0t = y1 - 10.0
    fprintf(port "CORE bBox %s\n" pf3S(b))
    printf("[pfDump3  10%s] core open\n" "%")
    pf3Band(port cv "bottom" list(list(0 0) list(x1 10.0)))
    printf("[pfDump3  25%s] bottom band\n" "%")
    pf3Band(port cv "top" list(list(0 y0t) list(x1 y1)))
    printf("[pfDump3  40%s] top band\n" "%")
    pf3Band(port cv "left" list(list(0 0) list(10.0 y1)))
    printf("[pfDump3  55%s] left band\n" "%")
    pf3Band(port cv "right" list(list(x0r 0) list(x1 y1)))
    printf("[pfDump3  70%s] right band\n" "%")
    dbClose(cv)
    k = 0
    foreach(lc pf3Pads
      errset(pf3Cell(port car(lc) cadr(lc)) t)
      k = k + 1)
    printf("[pfDump3  95%s] %d cells\n" "%" k)
    fprintf(port "# end\n")
    close(port)
    printf("[pfDump3 100%s] done -> %s\n" "%" path)
    t))

printf("pf_dump3.il loaded. Run: pfDump3()\n")
