# Cadence library AL_1388_final_project (07, CCU, Group MUX, PUF + ASCON)

Path: `/nfs/ug/homes-5/l/liukuany/CRN65GP/AL_1388_final_project`

To open it, add this line to your `~/CRN65GP/cds.lib`:

```
DEFINE AL_1388_final_project /nfs/ug/homes-5/l/liukuany/CRN65GP/AL_1388_final_project
```

The library is read-only for the course group (tsmc65nm) and closed to everyone else, because of the NDA. To change something, make a copy in your own library.

## Blocks for the chip

| Cell | What it is | Ports | Status |
|---|---|---|---|
| `puf_ascon_top` | PUF + ASCON. It makes the 128-bit key from the weight SRAM at power-up (helper data from the host) and decrypts the weights with Ascon-AEAD128 (NIST SP 800-232), with a tag check. In enrollment mode (TEST_SCAN held high during reset) it makes no key and serves raw PUF reads instead (one RD_PUF = one evaluation of one row). Synthesized netlist. | 20 in, 16 out, no power pins. Ports are the same as `puf_ascon_top.v`. Port names for the v4 controller: `asc_start` = `asc_restart`, `asc_ct_valid` = `ct_step`, `asc_ct_ready` = `asc_in_ready`, `helper_*` = `host_h_*`; `enroll_mode` and `puf_raw_*` have the same names. | Chip test with the v4 controller passes (RTL, slow 08 phases, post-synthesis), including enrollment: 32 rows read twice, no key, normal boot after it. The core matches all 1,089 official test vectors. |
| `ccu` | Block 11 CCU: adds the 16 products (adder tree) and does the shift-accumulate, one 32-bit result. Synthesized netlist. | In: `CLK RST_N TEST_SCAN ci_prod_data<127:0> ci_prod_valid mac_en acc_clear ccu_first ccu_sub`. Out: `ccu_acc<31:0> ccu_prod_ready mac_fire`. No power pins. | 10,025 dot products bit-exact (RTL and post-synthesis). 3,122.64 µm². |
| `cim_if` | Block 07 CIM interface, version 2. It is the only path to the memories (weight SRAM, DAMEM, DOMEM, and the PUF reads at power-up). Synthesized netlist. | 27 in, 18 out, no power pins. Ports are the same as `rtl/cim_if.v` (v2). | All interface tests pass, including one with the real 08 control. 2,292.48 µm². |
| `group_mux` | Group MUX, 128 × 2:1, inverting: `ccu_in[8k+p] = NOT dout[16k + 8·grp_sel + p]`. Transistor level. | In: `dout<0:255> grp_sel`. Out: `ccu_in<0:127>`. Power: `VDD VSS`. | 5 corners, 4,736 checks, 0 errors; worst delay 82 ps. |
| `grp_mux_bit` | One Group MUX bit: 8T tristate inverting mux. Has a layout and an extracted (calibre) view. | In: `D0 D1 S SB`. Out: `Y`. Power: `VDD VSS`. | Layout 2.540 × 2.620 µm, DRC 0, LVS CORRECT. |
| `grp_sel_drv` | Driver for the select lines S and SB that go to all 128 bits. | In: `grp_sel`. Out: `S SB`. Power: `VDD VSS`. | Used inside `group_mux`. |
| `gm_tap` | Layout only: the well and substrate tap for the Group MUX row, same height as `grp_mux_bit`. | — | DRC clean. |

## Tests and checks (you can run them too)

| Cell | What it is |
|---|---|
| `tb_grp_mux_bit` | Testbench for one bit. Its config view switches to the extracted view for post-layout runs. |
| `tb_group_mux` | Testbench for the whole Group MUX, 5 corners. The stimulus and the checker are in `grp_mux_tbgen` (Verilog-A). |
| `tb_gm_byte_damem` | The DAMEM row `damem_row16` (`IL_1388_final_project`) driving one Group MUX byte, 5 corners. The stimulus and the checker are in `gm_byte_tbgen` (Verilog-A). |
| `grp_mux_bit_chk` | Layout check cell (`gm_tap` + `grp_mux_bit`), used for DRC and LVS. |

Not in this library: the studies that did not go into the chip (6T Group MUX option, size sweeps, the 07 + CCU merge trial). They are in my private library `AL_archive`. The study results are in `reports/` on the `ana` branch.

## Updated

2026-11-18: `puf_ascon_top` re-imported with the enrollment ports (20 in, 16 out).
