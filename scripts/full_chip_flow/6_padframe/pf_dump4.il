;; pf_dump4.il -- read-only: what the chip schematic and LVS need (stage B).
;; Every view is opened read-only and closed again; nothing is edited or saved.
;; CIW:   load("~/CRN65GP/pf_dump4.il")
;;        pfDump4()
;; Output: ~/CRN65GP/pf_dump4.txt
;;   1. technology: all layer names and via definitions
;;   2. symbol / schematic of DCAP64 and the pad cells: terminals, nets, global nets, net expressions
;;   3. AL_core/cim_chip_core schematic: cellview properties, and the properties of a few
;;      standard-cell instances (how VDD / VSS are tied there)

procedure( pf4S(x) sprintf(nil "%L" x))

procedure( pf4View(port lib cell view)
  let( (cv)
    cv = dbOpenCellViewByType(lib cell view nil "r")
    if( !cv
      then fprintf(port "VIEW %s %s %s OPEN_FAIL\n" lib cell view)
      else
        fprintf(port "VIEW %s %s %s\n" lib cell view)
        foreach(p cv~>prop fprintf(port " CVPROP %s %s %s\n" pf4S(p~>name) pf4S(p~>valueType) pf4S(p~>value)))
        foreach(tm cv~>terminals
          fprintf(port " TERM %s %s net %s\n" pf4S(tm~>name) pf4S(tm~>direction) pf4S(tm~>net~>name)))
        foreach(n cv~>nets
          fprintf(port " NET %s global %s sig %s expr %s\n" pf4S(n~>name) pf4S(n~>isGlobal) pf4S(n~>sigType)
                  pf4S(car(errset(dbGetNetExpr(n))))))
        dbClose(cv))
    t))

procedure( pf4Core(port)
  let( (cv k)
    cv = dbOpenCellViewByType("AL_core" "cim_chip_core" "schematic" nil "r")
    if( !cv
      then fprintf(port "CORESCH OPEN_FAIL\n")
      else
        fprintf(port "CORESCH ninst %d nnet %d\n" length(cv~>instances) length(cv~>nets))
        foreach(p cv~>prop fprintf(port " CVPROP %s %s %s\n" pf4S(p~>name) pf4S(p~>valueType) pf4S(p~>value)))
        foreach(n cv~>nets
          when(n~>isGlobal || member(n~>name list("VDD_DIG" "VDD_CIM" "VSS" "VDD"))
            fprintf(port " NET %s global %s\n" pf4S(n~>name) pf4S(n~>isGlobal))))
        k = 0
        foreach(i cv~>instances
          when(k < 6 && i~>libName == "tcbn65gplus"
            k = k + 1
            fprintf(port " INST %s %s/%s\n" i~>name i~>libName i~>cellName)
            foreach(p i~>prop fprintf(port "  PROP %s %s %s\n" pf4S(p~>name) pf4S(p~>valueType) pf4S(p~>value)))
            foreach(it i~>instTerms fprintf(port "  IT %s %s\n" pf4S(it~>name) pf4S(it~>net~>name)))))
        k = 0
        foreach(i cv~>instances
          when(k < 4 && i~>libName != "tcbn65gplus" && i~>libName != "basic"
            k = k + 1
            fprintf(port " MINST %s %s/%s\n" i~>name i~>libName i~>cellName)
            foreach(p i~>prop fprintf(port "  PROP %s %s %s\n" pf4S(p~>name) pf4S(p~>valueType) pf4S(p~>value)))))
        dbClose(cv))
    t))

procedure( pfDump4()
  let( (path port tf)
    path = simplifyFilename("~/CRN65GP/pf_dump4.txt")
    port = outfile(path)
    unless(port error("pfDump4: cannot write %s" path))
    fprintf(port "# pf_dump4 v1 %s\n" getCurrentTime())
    tf = techGetTechFile(ddGetObj("AL_core"))
    fprintf(port "TECH %s\n" pf4S(tf && tf~>libName))
    when(tf
      foreach(l tf~>layers
        fprintf(port " LAYER %s %s\n" pf4S(l~>name) pf4S(l~>number)))
      foreach(v tf~>viaDefs
        fprintf(port " VIADEF %s %s %s %s\n" pf4S(v~>name) pf4S(v~>objType)
                pf4S(v~>layer1~>name) pf4S(v~>layer2~>name))))
    printf("[pfDump4  20%s] technology\n" "%")
    foreach(v list("symbol" "schematic") pf4View(port "tcbn65gplus" "DCAP64" v))
    foreach(c list("PVDD1DGZ" "PVSS1DGZ" "PVDD1ANA" "PVSS1ANA" "PDIDGZ" "PDDDGZ" "PDO02CDG"
                   "PVDD2POC" "PVDD2DGZ" "PVSS2DGZ" "PCLAMP1ANA" "PCORNER" "PFILLER20")
      foreach(v list("symbol" "schematic") errset(pf4View(port "tpfn65gpgv2od3" c v) t)))
    printf("[pfDump4  60%s] cell symbols and schematics\n" "%")
    errset(pf4Core(port) t)
    printf("[pfDump4  95%s] core schematic\n" "%")
    fprintf(port "# end\n")
    close(port)
    printf("[pfDump4 100%s] done -> %s\n" "%" path)
    t))

printf("pf_dump4.il loaded. Run: pfDump4()\n")
