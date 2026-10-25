# Controller state table

Generated planning table; service errors in response states override success transitions.

|Code|State|Action|Success transition|
|---|---|---|---|
|0|IDLE|Qualify START or host load; LOAD_X completes in buffer|START→DA_REQ; accepted LOAD_W→HOST_W_WAIT|
|1|HOST_W_WAIT|Accept one weight-write response; success advances completed-load count|success→IDLE; error→FAULT|
|2|DA_REQ|format_en; DA write valid only with row data valid|request accepted→DA_WAIT|
|3|DA_WAIT|Wait for completed DAMEM row write; advance k only on success|last_row→DOT_INIT; else→DA_REQ|
|4|DOT_INIT|Clear accumulator; reset p/q for current result slot|→W_REQ|
|5|W_REQ|Weight SRAM read request|accepted→W_WAIT|
|6|W_WAIT|Accept completed weight read; keep selected weight plane held|success→P_REQ|
|7|P_REQ|DAMEM compute request for selected column / weight plane|accepted→MAC_WAIT|
|8|MAC_WAIT|Accept successful product response only when CCU ready; one mac_fire|p<7→P_REQ; p=7,q<7→W_REQ; p=q=7→LO_WREQ|
|9|LO_WREQ|Write accumulator low16; half_sel0|accepted→LO_WWAIT|
|10|LO_WWAIT|Wait for physically completed low-word write|success→HI_WREQ|
|11|HI_WREQ|Write held accumulator high16; half_sel1|accepted→HI_WWAIT|
|12|HI_WWAIT|Wait for high-word completion; success emits dot_commit|success→DOT_NEXT|
|13|DOT_NEXT|Advance result slot if more; never clear CCU before both writes|last_slot→POST_INIT; else→DOT_INIT|
|14|POST_INIT|Reset shared slot index to0 for final-result readout|→LO_RREQ|
|15|LO_RREQ|Read DOMEM low16; half_sel0|accepted→LO_RWAIT|
|16|LO_RWAIT|Capture successful low half inside existing CIM Interface|success→HI_RREQ|
|17|HI_RREQ|Read DOMEM high16; half_sel1|accepted→HI_RWAIT|
|18|HI_RWAIT|Capture high half / assemble signed32 inside CIM Interface|success→POST_REQ|
|19|POST_REQ|Present stable raw sum and channel metadata to postprocess|accepted→POST_WAIT|
|20|POST_WAIT|Accept completion only after processed byte is stored in output bank|success→POST_NEXT|
|21|POST_NEXT|Advance slot after its output byte is stored|last_slot→PUBLISH; else→LO_RREQ|
|22|PUBLISH|Publish complete8-byte output bank using valid/ready|accepted→FINISH|
|23|FINISH|One job_done and input_release pulse; final counted job cycle|→IDLE|
|24|FAULT|All new requests and MAC updates disabled; wait for reset|RST_N→IDLE; reload required|
