# models/

Empty. The behavioural models of the memories are next to the testbenches that use them:

| Model | File |
|---|---|
| The three memory macros, for RTL and post-synthesis simulation of the chip core (`tb_chip_core`) | `scripts/full_chip_flow/4_synthesis/sim/macro_models.v` |
| All memories with the periphery (`mem_arrays`), ideal version for AMS | `tb/periph_ctrl/ams/mem_arrays.v` |
| Block 08 with array models | `tb/cim_if/periph_real.v` |
| Weight SRAM in PUF mode | `tb/puf_ascon/puf_array_model.v` |
| Group MUX | `tb/group_mux/group_mux.v` |
