;; dm_hier_libs.il - list every library / cell under AL_periph/dm_macro (layout and schematic), read only.
;; Use: CIW  load("~/CRN65GP/dm_macro/dm_hier_libs.il")
;;      dmHierLibs("AL_periph" "dm_macro")   Ana's original
;;      dmHierLibs("dm_pex" "dm_macro")      your hierarchical copy: only dm_pex and the PDK, same cells
;; Ana's original: AL_periph, AL_1388_final_project (array), IL_1388_final_project (Irene's row and
;; bit-cell layout, cell schematic), basic pins and the PDK; no cell of Hans's earlier final_project_lib.
;; The copy: only dm_pex, basic and the PDK, same counts (layout 11, schematic 12 on 2026-12-18).

dmHierSkip = list("tsmcN65" "analogLib" "basic" "sheets" "US_8ths")

procedure(dmHierWalk(lib cell view seen)
  let((cv key next)
    cv = dbOpenCellViewByType(lib cell view nil "r")
    when(cv
      foreach(h cv~>instHeaders
        next = if(view == "schematic" "schematic" h~>viewName)
        key = sprintf(nil "%s %s %s" h~>libName h~>cellName next)
        unless(seen[key]
          seen[key] = t
          unless(member(h~>libName dmHierSkip)
            dmHierWalk(h~>libName h~>cellName next seen))))
      dbClose(cv))))

procedure(dmHierLibs(lib cell)
  let((seen keys)
    foreach(view list("layout" "schematic")
      seen = makeTable("seen" nil)
      dmHierWalk(lib cell view seen)
      keys = sort(seen~>? 'alphalessp)
      printf("\n%s/%s %s: %d cells below it\n" lib cell view length(keys))
      foreach(k keys printf("  %s\n" k)))
    t))
