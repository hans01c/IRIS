;; dm_localize.il - make a copied hierarchy self-contained: every instance in library DST that points to a
;; cell of another library is pointed to the cell of the same name and view in DST.
;; For dm_pex after a Library Manager copy that kept the references to AL_* / IL_* (2026-12-18).
;; Use (CIW, close every window of DST first):
;;   load("~/CRN65GP/dm_macro/dm_localize.il")
;;   dmLocalize("dm_pex" nil)    ; dry run: lists the cells of dm_pex, what would change, what is missing
;;   dmLocalize("dm_pex" t)      ; does it, saves the changed views (schematics are checked first)
;; A "missing" line means that cell / view is not in DST yet: copy it there with Library Manager
;; (that one cell, all views, not hierarchical), then run again. Only DST is written.
;; Check after: dmHierLibs("dm_pex" "dm_macro") lists only dm_pex, basic and tsmcN65.

dmLocalSkip = list("tsmcN65" "analogLib" "basic" "sheets" "US_8ths")

procedure(dmLocalize(dst apply)
  let((lib cells cv mod changed failed miss keys)
    lib = ddGetObj(dst)
    unless(lib error("dmLocalize: no library %s\n" dst))
    cells = sort(lib~>cells~>name 'alphalessp)
    printf("\n%s holds %d cells: %L\n" dst length(cells) cells)
    miss = makeTable("miss" nil)
    changed = 0
    failed = 0
    foreach(c cells
      foreach(v ddGetObj(dst c)~>views~>name
        cv = dbOpenCellViewByType(dst c v nil if(apply "a" "r"))
        when(cv
          mod = nil
          foreach(ih cv~>instHeaders
            when(ih~>libName != dst && !member(ih~>libName dmLocalSkip)
              if(ddGetObj(dst ih~>cellName ih~>viewName) then
                printf("  %s %s: %s %s %s -> %s\n" c v ih~>libName ih~>cellName ih~>viewName dst)
                when(apply
                  if(dbSetInstHeaderMasterName(ih dst ih~>cellName ih~>viewName) then
                    changed = changed + 1
                    mod = t
                  else
                    failed = failed + 1
                    printf("    FAILED\n")))
              else
                miss[sprintf(nil "%s %s %s" ih~>libName ih~>cellName ih~>viewName)] = t)))
          when(mod
            when(cv~>cellViewType == "schematic" schCheck(cv))
            dbSave(cv))
          dbClose(cv))))
    keys = sort(miss~>? 'alphalessp)
    printf("\n%s: %d instance masters changed, %d failed\n" if(apply "applied" "dry run") changed failed)
    printf("missing in %s (copy these cells there first): %d\n" dst length(keys))
    foreach(k keys printf("  %s\n" k))
    t))
