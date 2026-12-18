# tb/

Testbenches, test data and reference models, one folder per block. The testbenches are
self-checking. They compare against Python golden models or against `mac()` in
`docs/cim-chip-guide/site/model.js`.

Run every digital testbench and the system tests from the repo root:

```sh
sh scripts/digital_ctrl/sim_all.sh                 # ModelSim
SIM=iverilog sh scripts/digital_ctrl/sim_all.sh    # Icarus Verilog 11+
```

The testbench of the final chip core (`cim_chip_core`, gate level with SDF) is in
`scripts/full_chip_flow/4_synthesis/sim/`; its results are in `reports/full_chip/`.

## Block testbenches

| Folder | Block | Contents |
|---|---|---|
| `serial_if/`, `serial_route/` | 01 Serial host interface | `tb_serial_if.v`, `tb_serial_route.v` |
| `csr/` | 02 Configuration and status | `tb_csr.v` |
| `controller/` | 03 Controller | `tb_controller.v` |
| `agu/` | 04 AGU | `tb_agu.v` |
| `input_buffer/` | 05 Input buffer | `tb_input_buffer.v` |
| `formatter/` | 06 Formatter | `tb_formatter.v` |
| `cim_if/` | 07 CIM interface | `tb_cim_if.v`; block 08 as a stub (`periph_stub.v`) or as built with array models (`periph_real.v`); file lists for RTL, real-periphery and post-synthesis runs |
| `periph_ctrl/` | 08 Periphery control | `tb_periph_ctrl.v`; `ams/` is the memory AMS testbench (see below) |
| `group_mux/` | Group MUX | Behavioural model `group_mux.v`; Verilog-A stimulus and checkers for the transistor-level tests (`grp_mux_tbgen.va`, `gm_byte_tbgen.va`) |
| `ccu/` | 11 CCU | `testbench.v`, golden model `ccu_golden.py`, file lists for RTL and post-synthesis runs |
| `postproc/` | 13 Post-processing | `tb_postproc.v` |
| `output_buffer/` | 14 Output buffer | `tb_output_buffer.v` |
| `puf_ascon/` | PUF + Ascon | `tb_puf_ascon.v`, `tb_ascon_dec.v`, PUF array model `puf_array_model.v`, golden models `puf_golden.py`, `ascon_golden.py` |

## System and chip-level testbenches

| Folder | Contents |
|---|---|
| `common/` | `host_bfm.vh`: the testbench host that drives the serial interface; shared by the system and chip tests |
| `system/` | `tb_system.v`: blocks 01–06, 13, 14 with the CIM interface, CCU and block 08; `sec_stub.v` stands in for PUF + Ascon |
| `full_chip/` | `tb_chip_real.v`: the whole digital chip with the real PUF + Ascon; `gen_chip_real.py` writes its test data into `data/` (PUF rows, helper data, encrypted weights) |
| `full_chip/ams/` | Whole-chip AMS testbench (`tb_chip_ams`): digital top in Verilog, memories at transistor level, host on the 7 signal pins; `tb_chip_top.v` is the all-digital version. Steps in its README |
| `periph_ctrl/ams/` | Memory AMS testbench (`tb_mem_ams`): block 08 with the transistor-level Weight SRAM, DAMEM, Group MUX and DOMEM; `tb_mem_ams_digital.v` runs without Virtuoso. Steps in its README; results in `reports/tb_mem_ams/` |
