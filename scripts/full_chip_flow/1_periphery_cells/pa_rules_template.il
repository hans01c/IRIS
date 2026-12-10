;; pa_rules_template.il: copy to pa_rules_local.il (same folder as pa_cells.il) and fill in every
;; value (um) from the 65 nm rule deck. pa_cells.il loads it. These numbers are not in the repo.

paNy0     = nil    ; bottom of the tallest NMOS diffusion
paOdSp    = nil    ; diffusion to diffusion at a break
paEdge    = nil    ; diffusion to the transistor area edge
paPadOD   = nil    ; diffusion edge to the nearest channel track
paLv      = nil    ; channel track pitch
paChanMin = nil    ; smallest channel (NMOS top to PMOS bottom)
paPadW    = nil    ; M1 patch of a gate contact (width, height)
paPadH    = nil
paLandW   = nil    ; M1 patch at a source / drain landing
paLandH   = nil
paM1Sp    = nil    ; M1 gap kept between a landing patch and the channel pads
paEncX    = nil    ; narrow via enclosure: across a line ...
paEncY    = nil    ; ... and along it
paTapHP   = nil    ; tap diffusion heights (N-well tap, substrate tap) and smallest area
paTapHN   = nil
paTapOdA  = nil
paM2W     = nil
paM3W     = nil
paM2In    = nil    ; M2 pad at a landing: toward the channel ...
paM2Out   = nil    ; ... and away from it
paExt     = nil    ; metal past the last via centre
paMinL    = nil    ; shortest M2 / M3 line (area)
paRailW   = nil
paRailUp  = nil    ; top of the tallest PMOS diffusion to the VDD rail centre
paRailDn  = nil    ; bottom of the tallest NMOS diffusion to the VSS rail centre
paPinS    = nil
paVirtH   = nil    ; diffusion height assumed for an empty row
