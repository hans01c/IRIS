;; pf_dump2.il -- read-only: the two PadFrame example layouts again (pf_dump.il stopped at an
;; array instance there). Every value is printed with %L, so nil or a list cannot stop it.
;; CIW:   load("~/CRN65GP/pf_dump2.il")
;;        pfDump2()
;; Output: ~/CRN65GP/pf_dump2.txt

procedure( pf2S(x) sprintf(nil "%L" x))

procedure( pf2Inst(port i)
  let( (m)
    fprintf(port " OBJ %s name %s master %s %s %s xy %s orient %s box %s\n"
            pf2S(i~>objType) pf2S(i~>name) pf2S(i~>libName) pf2S(i~>cellName)
            pf2S(i~>viewName) pf2S(i~>xy) pf2S(i~>orient) pf2S(i~>bBox))
    when(i~>objType == "mosaic"
      m = i~>master
      unless(m m = car(i~>instanceList)~>master)
      fprintf(port "  MOSAIC master %s %s rows %s cols %s uX %s uY %s\n"
              pf2S(m && m~>libName) pf2S(m && m~>cellName)
              pf2S(i~>rows) pf2S(i~>columns) pf2S(i~>uX) pf2S(i~>uY)))))

procedure( pf2Layout(port lib cell)
  let( (cv k)
    cv = dbOpenCellViewByType(lib cell "layout" nil "r")
    if( !cv
      then fprintf(port "EXL %s %s OPEN_FAIL\n" lib cell)
      else
        fprintf(port "EXL %s %s LBOX %s\n" lib cell pf2S(cv~>bBox))
        foreach(i cv~>instances errset(pf2Inst(port i) t))
        foreach(i cv~>mosaics   errset(pf2Inst(port i) t))
        k = 0
        foreach(s cv~>shapes
          when(k < 4000
            errset(
              fprintf(port " SHAPE %s %s %s w %s box %s text %s\n"
                      pf2S(s~>objType) pf2S(s~>layerName) pf2S(s~>purpose)
                      pf2S(s~>width) pf2S(s~>bBox) pf2S(s~>theLabel)) t))
          k = k + 1)
        fprintf(port " NSHAPE %d\n" k)
        foreach(tm cv~>terminals
          fprintf(port " TERM %s\n" pf2S(tm~>name))
          foreach(p tm~>pins
            foreach(f p~>figs
              fprintf(port "  PIN %s %s %s\n" pf2S(f~>layerName) pf2S(f~>purpose) pf2S(f~>bBox)))))
        dbClose(cv))
    t))

procedure( pfDump2()
  let( (path port)
    path = simplifyFilename("~/CRN65GP/pf_dump2.txt")
    port = outfile(path)
    unless(port error("pfDump2: cannot write %s" path))
    fprintf(port "# pf_dump2 v1 %s\n" getCurrentTime())
    foreach(c list("2x2" "DigAna")
      unless(errset(pf2Layout(port "PadFrame" c) t) fprintf(port "ERR exl %s\n" c))
      printf("[pfDump2] PadFrame %s layout done\n" c))
    fprintf(port "# end\n")
    close(port)
    printf("[pfDump2] done -> %s\n" path)
    t))

printf("pf_dump2.il loaded. Run: pfDump2()\n")
