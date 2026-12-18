# CIM interface (block 07)

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Ana Liu.

07 holds one memory transaction at a time between the controller (03) and the memory periphery (08). Every memory access goes through 07, and only 07 sends commands to 08. It is plain RTL and is synthesized with the other digital blocks (digital top).

What it does:

- Takes a command from the controller, or from the PUF at power-up, holds it on `m_*` for the whole transaction, and waits for 08.
- COMPUTE: passes the 16 NAND bytes from 08 (`m_rdata`) to the CCU (`ci_prod_data`).
- DOMEM READ: reads the low half, then the high half, and gives `raw_data` (32 bit) to post-processing.
- Illegal commands are refused inside 07 and never reach 08.

## Version 2 (11/13)

Changes for the 11/11 architecture rules:

| # | Change | Detail |
|---|---|---|
| 1 | Weight input | `host_w_data` → `asc_w_data[15:0]` (the ASCON plaintext word) |
| 2 | Zeroize | WS WRITE data = `zeroize ? 0 : asc_w_data` |
| 3 | PUF commands | `puf_req_*`, `puf_rsp_*` and `key_valid`: at power-up 07 serves the PUF |
| 4 | PUF_EVAL | A PUF request becomes {WS, op 11, row}; the 16 bits read back go to the PUF |
| 5 | op 11 from 03 | Not a legal controller command: refused inside 07 |

Decisions that the site does not cover yet:

1. `ci_idle` also needs `key_valid`: at power-up 07 belongs to the PUF, so the controller sees it busy.
2. After `key_valid = 1`, PUF requests are never accepted (`puf_req_ready = 0`), with no error.
3. New output `puf_rsp_error`: if 08 answers a PUF_EVAL with an error (for example PF_LOCK), the PUF gets it and 07 goes to HALT. Without it the PUF would wait forever.

A 1-bit SRC_REG remembers who owns the transaction, so 07 has 160 flops (159 in version 1).

## v4 controller enrollment (11/18): no change

The v4 controller enters enrollment when TEST_SCAN is held high during reset. 07 needs no change:

- While `key_valid` = 0, the PUF port takes any number of PUF_EVAL requests, for any row, in any order.
- In enrollment `key_valid` stays 0, so every RD_PUF is served. `puf_ascon_top` sends the raw reads through this port (`reports/puf_ascon_top/README.md`).
- `ci_idle` = `idle_free & key_valid` stays 0, so the controller never uses the CI port in enrollment.
- Only PUF_EVAL reaches 08, so 08's PF_LOCK is never set.
- Reset wins over TEST_SCAN (`if (!RST_N) ... else if (!TEST_SCAN)`).

## Ports

| Group | Ports |
|---|---|
| Global | `CLK`, `RST_N` (synchronous, active low), `TEST_SCAN` |
| Controller | `ci_req_valid`, `ci_target[1:0]`, `ci_op[1:0]`, `ci_req_ready`, `ci_idle`, `ci_rsp_valid`, `ci_rsp_error`, `ci_rsp_ready`, `job_init`, `invalidate_job` |
| Addresses and data in | `ws_addr[4:0]`, `da_row[3:0]`, `dm_addr[3:0]` ({slot, half}), `g`, `asc_w_data[15:0]`, `zeroize`, `fmt_row_data[15:0]`, `ccu_acc[31:0]` |
| PUF | `key_valid`, `puf_req_valid`, `puf_req_row[4:0]`, `puf_req_ready`, `puf_rsp_valid`, `puf_rsp_error`, `puf_rsp_data[15:0]`, `puf_rsp_ready` |
| To CCU and post-processing | `ci_prod_data[127:0]`, `ci_prod_valid`, `raw_data[31:0]`, `raw_valid` |
| To 08 | `m_req_valid`, `m_req_ready`, `m_idle`, `m_target[1:0]`, `m_op[1:0]`, `m_addr[4:0]` (`grp_sel = m_addr[0]`), `m_wdata[15:0]`, `m_rsp_valid`, `m_rsp_error`, `m_quiescent`, `m_rdata[127:0]`, `m_rsp_ready` |

## Verification

`tb/cim_if/tb_cim_if.v` plays the controller and the PUF and has a reference model. `periph_stub.v` is a model of 08 and the three memories with random delays. `periph_real.v` wraps the real 08 control RTL (`periph_ctrl.v`, 11/17 version, commit 4013ac4, with the per-row feedback cut `ws_fbcut[31:0]`) with array models. When `puf_eval` = 1, it checks that `ws_fbcut` equals `ws_wl` (the cut row is the evaluated row).

Tests: T1 reset; T2 the six legal commands; T3 3000 random transactions with random stalls (including ZEROIZE writes); T4 illegal commands; T5 periphery errors; T6 `invalidate_job` and `job_init`; T7 `TEST_SCAN`; T8 power-up PUF; T9 PUF error (PF_LOCK); T10 ZEROIZE.

| Run | Result |
|---|---|
| RTL with the stub | PASS: 4111 transactions, 514492 checks, 0 errors |
| RTL with the real 08 control (`+define+REAL_PERIPH`, `periph_ctrl.v` 4013ac4) | PASS: 4110 transactions, 581476 checks, 0 errors |
| Same, non-unit phase lengths (`+define+SLOW`) | PASS: 790110 checks, 0 errors |
| Post-synthesis netlist | PASS: 4111 transactions, 514492 checks (same as RTL) |
| Bug injection | 7 of 7 planted bugs caught |

Synthesis (11/13, Design Compiler, WC library, 5 ns): 160 flops, 2,292.48 µm², setup +0.43 ns, hold +0.01 ns, no violations.

## How to run (ModelSim)

```
vlib work_rtl
vlog -sv -work work_rtl cim_if.v periph_stub.v tb_cim_if.v
vsim -c work_rtl.tb_cim_if -do "run -all; quit -f"
```

With the real 08 control (`periph_ctrl.v` is the block 08 RTL and is not in this branch; use commit 4013ac4 or later, because older versions have the single `puf_fbcut`):

```
vlog -sv -work work_int +define+REAL_PERIPH cim_if.v periph_ctrl.v periph_real.v tb_cim_if.v
vsim -c work_int.tb_cim_if -do "run -all; quit -f"
```

The last line should be `PASS: ... 0 errors`.

## Files

| File | What |
|---|---|
| `rtl/cim_if.v` | RTL (version 2) |
| `tb/cim_if/tb_cim_if.v` | Self-checking testbench |
| `tb/cim_if/periph_stub.v` | Model of 08 and the three memories |
| `tb/cim_if/periph_real.v` | Real 08 control + array models |
| `tb/cim_if/sim_rtl.f`, `sim_real.f`, `sim_post_synth.f` | File lists for the course flow |
| `constraints/cim_if.sdc` | Timing constraints |
| `scripts/cim_if/rtl.f`, `synth.tcl` | Synthesis |
