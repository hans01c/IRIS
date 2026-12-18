# digital_top: synthesis and place-and-route results

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Jiawei Yang. Runs on UG, 2026-11-24 to 2026-11-25, course flow `ece1388_digital_flow_tsmcN65` (Design Compiler N-2017.09, Innovus 18.10).

`digital_top` is the one synthesized block of the chip (`rtl/digital_top.v`): blocks 01–06, 13 and 14 (`digital_ctrl`), PUF + ASCON (`puf_ascon_top`), 07 (`cim_if`), 11 (`ccu`), 08's digital part (`periph_ctrl`), two 2-FF synchronizers (RST_N, TEST_SCAN) and one scan flop. How to run the flow: [reports/digital_ctrl/full_chip_sim.md](../../reports/digital_ctrl/full_chip_sim.md), section 2.

## Result (run 6, 2026-11-25 03:31): timing closed, Calibre DRC and LVS clean

Run 6 is run 5 plus the routing-layer limit (`vars(max_route_layer) 8`, see the DRC section below).

| Run 6 check | Result |
|---|---|
| `setMaxRouteLayer` (`init.log`) | 8 |
| M9 wire length (`route.log`, every routing stage) | 0 µm |
| Signoff setup | +0.011 ns, 0 violating paths (flop to flop +0.141 ns) |
| Signoff hold | +0.025 ns, 0 violating paths |
| max_cap, max_tran, max_fanout, max_length, SI glitches | 0 |
| `verify_drc` / `verifyConnectivity` | no violations / no problems |
| `verifyGeometry` (old command, being replaced by `verify_drc`, per `IMPVFG-257`) | 1 "short" between a via of net `U_DC/n137` and the M1 blockage of `U_DC/U21`, which drives that same net. Not seen by `verify_drc` or Calibre |
| Std-cell density | 72.81 % |
| **Calibre DRC** (imported layout, run from the Virtuoso layout window) | **clean** |
| **Calibre LVS** (against the schematic imported from `digital_top_apr_for_virtuoso.v`) | **correct** |
| Post-APR simulation | PASS |

Calibre must run on the layout imported into Virtuoso (XStream In with `apr/map_files/virtuoso_import.liblist`, "Export from layout viewer" in Calibre). On `apr/outputs/digital_top.gds` alone it stops with "Cell … is referenced but not defined": that file holds only the routing and refers to the TSMC standard cells by name.

The imported layout has the pins as text labels (854: the 324 signal and supply ports, plus a DVDD/DVSS label on every stripe end). Calibre uses those labels. It has no OA terminals; those are only needed if the core is assembled in Layout XL (see "Interface for integration").

### Run 5 (2026-11-25 00:42), for reference: timing closed; Calibre DRC failed on M9

| Check | Result |
|---|---|
| RTL simulation (`tb_chip_top`) | PASS: `148850 AMS PASS: whole chip, PUF key, ASCON weights, one job, 287 frames` |
| Post-synthesis simulation | PASS (same line) |
| Post-APR simulation | PASS (same line) |
| Signoff setup | worst **+0.005 ns**, 0 violating paths. Flop to flop: +0.150 ns |
| Signoff hold | worst **+0.029 ns**, 0 violating paths |
| max_cap, max_tran, max_fanout, max_length | 0 |
| SI glitches | 0 |
| Connectivity (`verifyConnectivity`) | no problems |
| Geometry (`verify_drc`, `verifyGeometry`) | no violations |
| Antenna | no violations |
| Metal density | 748 windows, all on M7–M10, which the block doesn't use. Ignored, as Tutorial 4 §6.9 says |
| Std-cell density | 72.96 % |

| Size and power | |
|---|---|
| Synthesized area | 44,290.8 µm² (combinational 24,730.2, sequential 19,560.6), 13,266 cells, 2,632 flip-flops |
| Core area after APR | 63,331.6 µm², aspect ratio 2 (about 178 × 356 µm), plus a 6 µm margin on each side for the power ring |
| Pins | memory side (~315) on the LEFT edge, the 7 chip pins on the RIGHT edge (`scripts/digital_top/pin_placement.tcl`) |
| Power (Innovus estimate, func_ff view, default switching activity) | 10.98 mW: internal 6.97, switching 3.01, leakage 0.99 |

The worst setup path is `CS_N` (pad) → serial decision at edge 49 → LOAD_W address 0 restarts ASCON → ASCON state register `S_reg[292]`. It starts half a clock late by protocol: the host changes `CS_N` on the falling edge.

## What changed from the first run to the final run

The RTL and the timing constraints are the same in every APR run. Only the Innovus settings changed: three plug-ins in `scripts/digital_top/plug/`, switched on by `scripts/digital_top/install.sh` together with `fix_hold_allow_tns_degradation FALSE` in `apr/innovus_config.tcl`. Each plug-in file also explains its reason.

| Run | Innovus settings | Signoff setup | Signoff hold | Density | Hold cells added after routing |
|---|---|---|---|---|---|
| 1 (baseline, 11-24 22:08) | course defaults | −0.055 ns, 5 paths | −0.011 ns, 80 paths | 81.7 % | 2,854 |
| 2 (11-24 23:05) | + `pre_postcts_hold.tcl`, `pre_postroute.tcl` (hold fixing may not degrade setup; targets +50 ps setup, +30 ps hold) | −0.045 ns, 2 paths | −0.036 ns, 46 paths | 86.2 % | 3,086 |
| 3 (11-24 23:27) | + `pre_cts.tcl` (CTS leaves the clock source latency alone) | −0.028 ns, 1 path | +0.029 ns, 0 | 72.8 % | 33 |
| 4 (11-24 23:40) | + post-route extraction with coupling, like signoff | −0.028 ns, 1 path | +0.029 ns, 0 | 72.8 % | 33 |
| 5 (11-25 00:42) | + post-route setup target +150 ps | +0.005 ns, 0 | +0.029 ns, 0 | 73.0 % | 33 |
| **6 (final, 11-25 03:31)** | + routing limited to M8 (`max_route_layer 8`) | **+0.011 ns, 0** | **+0.025 ns, 0** | 72.8 % | — |

### Run 1: the baseline

- **Setup.** 5 paths failed, all from the `CS_N` pin. On the two worst, Innovus had put a 0.29 ns hold-fix delay cell (`DEL01`) on the setup-critical part of the path. The course `innovus_config.tcl` allows this (`fix_hold_allow_tns_degradation TRUE`; the tool's default is FALSE).
- **Hold.** Post-route optimization aims for exactly 0 ps, and signoff timing came out a little worse.

**Change for run 2:** `fix_hold_allow_tns_degradation FALSE`, and `setOptMode -fixHoldAllowSetupTnsDegrade false -setupTargetSlack 0.05 -holdTargetSlack 0.03` before post-CTS hold fixing and before post-route optimization.

### Run 2: the real cause

After CTS, hold passed (+30 ps). The post-route step then started from **2,023 hold violations at −50 ps**, added 3,086 delay cells, raised density from 72 % to 86 %, and still left 274 nets it could not fix because of routing congestion.

- **The cause.** The course CTS script runs `set_ccopt_mode -ccopt_modify_clock_latency true`. After CTS, Innovus puts a negative source latency on CLK, −0.075 ns for hold and −0.149 ns for setup, so that the I/O timing stays as it was with an ideal clock (`cts.log`: `Executing: set_clock_latency -source ...`). After routing, the reports applied it to the launching flop but not to the capturing flop, even when both sit on the same two clock buffers.
- **Effect on hold:** flop-to-flop hold looked 75 ps worse than it is.
- **Effect on setup:** flop-to-flop setup looked about 149 ps better than it is (+0.009 ns after CTS, +0.138 ns after routing, with nothing else changed). The flop-to-flop setup numbers of runs 1 and 2 were not real.
- The remaining `CS_N` setup failures again ended in hold delay cells added for those false hold violations.

**Change for run 3:** `pre_cts.tcl` runs `set_ccopt_mode -ccopt_modify_clock_latency false`. Launch and capture are then timed the same way, and the I/O constraints see the real clock-tree delay. The output paths have more than 1 ns of margin, so they absorb it.

### Run 3: one path left

Hold was clean, density was back to 72.8 %, and only 33 hold cells were needed. One setup path remained: `CS_N` → ASCON restart → `S_reg[292]`, at −28 ps. Post-route had left it at +57 ps, because its extraction ran without coupling capacitance while signoff's runs `-coupled true`.

**Change for run 4:** `pre_postroute.tcl` also runs `setExtractRCMode -engine postRoute -effortLevel low -coupled true`.

### Run 4: the same numbers

The extraction change was applied (`postroute.log`), but signoff was unchanged. The path is identical gate by gate in both reports except one cell: `XNR3D0`, driven by an `XOR3D0`, both the weakest cell sizes. Its delay was 0.348 ns after post-route and 0.433 ns at signoff. Signoff's crosstalk analysis (Tempus, "Signoff AAE-SI") is more exact than the optimizer's, and it adds 85 ps on that one wire. Post-route saw the path at +65 ps, above its +50 ps target, so it never upsized those two cells.

**Change for run 5:** post-route setup target +150 ps (`-setupTargetSlack 0.15`). The optimizer then also works on paths with up to 150 ps of margin and strengthens weak cells like these.

### Run 5: timing closed (then Calibre found the M9 problem; run 6 below)

- Signoff setup +0.005 ns, hold +0.029 ns, 0 violations; every physical check is clean (table above).
- Post-route ended at +0.102 ns setup, so the signoff margin of the `CS_N` → ASCON path is small but positive.
- If the RTL of that path changes, check it first. The design-level fix would be to register the ASCON restart (one clock later), which takes `CS_N` out of the path.

## Calibre DRC after the import (11-25) and the routing-layer limit

The imported layout of run 5 gave **947 Calibre DRC results, all in six M9 / VIA8 rules**:

| Rule | Results | Calibre requirement |
|---|---|---|
| VIA8.EN.5 | 532 | M8 enclosure of VIA8 ≥ 0.08 µm |
| M9.EN.1 | 210 | M9 enclosure of VIA8 ≥ 0.3 µm |
| M9.W.1 | 103 | M9 width ≥ 2.0 µm |
| M9.S.1 | 85 | M9 spacing ≥ 2.0 µm |
| M9.A.1 | 16 | M9 area ≥ 9 µm² |
| VIA8.R.8 | 1 | at least two VIA8 cuts where required |

Nothing on M1–M8, VIA1–VIA7 or the base layers failed.

**Cause.** The two tools assume different metal stacks for M9:
- **The Calibre deck** is set for the **1P9M 6X1Z1U** stack. M9 there is an ultra-thick metal: width and spacing ≥ 2.0 µm, VIA8 enclosure ≥ 0.3 µm.
- **The Innovus LEF** (`tcbn65gplus_9lmT2.lef`) describes M9 as a 0.4 µm thick metal. So Innovus draws M9 wires and VIA8s that are legal for its LEF but far below the deck's limits.
- **M1–M8 are the same in both stacks**, which is why nothing below M9 failed.
- The flow allowed routing up to layer 10 (`vars(max_route_layer) 10` in `apr/setup.tcl`, `setMaxRouteLayer 10` in `init.log`). This large block used M9; smaller blocks of the team may never have reached it.

**Fix (run 6).**
- `scripts/digital_top/install.sh` sets `vars(max_route_layer) 8` in `apr/setup.tcl`. The flow applies it once at init (`setMaxRouteLayer 8`), and it holds for placement, CTS, routing and every optimization.
- The power plan already stays on M4–M7 (ring M6/M7, stripes M4/M5, stacked vias up to M7).
- The deck is not changed.
- Routing on 8 layers instead of 9 may cost a little timing. The setup margin was +5 ps, so check signoff again.

**Checks for run 6:**
- `LOG/init.log` shows `setMaxRouteLayer 8`.
- `RPT/digital_top_layer.htm` (or the layer section of `digital_top.main.htm.ascii`) shows no wire on M9 or M10.
- Signoff setup and hold have 0 violating paths.
- Calibre DRC is clean on `apr/outputs/digital_top.gds` **and** on the Virtuoso re-export. If the first is clean and the second is not, look at the stream-in layer map, not at APR.
- Calibre LVS is correct against the imported schematic (`digital_top_apr_for_virtuoso.v`).

## Interface for integration

This is what the teammates need in order to place and connect the block:

| Item | Value |
|---|---|
| Metal used inside the block | M1–M8 only (after run 6). **M9 and AP are free above the block** for chip-level routing, such as power straps |
| Power | ring DVDD / DVSS on M6 (left/right) and M7 (top/bottom), 1 µm wide, 2 µm from the core. Stripes on M4 / M5. Chip-level VDD_DIG / VSS_DIG connect to the ring |
| Memory-side pins (~315) | LEFT edge, M3, grouped top to bottom: Weight SRAM, DAMEM + Group MUX, DOMEM, `m_wdata` (`scripts/digital_top/pin_placement.tcl`). The order and spacing are provisional until they match the `mem_arrays` layout |
| Chip pins (7) | RIGHT edge, M3, 5 µm apart, centred: CLK, RST_N, TEST_SCAN, CS_N, MOSI, MISO, DONE_IRQ |
| Size | about 191 × 367 µm (run 5). Run 6 may differ slightly; use the new GDS |
| Pins in Virtuoso | text labels only, no OA terminals. That's enough for Calibre DRC/LVS and for wiring in Layout L. If the core is assembled in Layout XL, terminals are needed: try XStream In with text-to-pin options into a copy library first, then an OA export from Innovus (`oaOut`); rerun DRC/LVS on the copy |

## Other notes

- **Synthesis hold:** 146 violations of 10–30 ps, at `RET_HOLD`, `W_HOLD` and the synchronizer flops. This is expected with an ideal clock and is fixed by Innovus after CTS (Hans saw the same in the `periph_ctrl` block run). Setup at synthesis: 0.00 ns, met.
- **Constraints** (`constraints/digital_top.sdc`):
  - one clock at 5 ns, uncertainty 0.10 ns for setup and 0.05 ns for hold;
  - `RST_N` and `TEST_SCAN` are false paths (synchronized inside);
  - `CS_N` / `MOSI` input delay 2.5 ns max and min (the host changes them on the falling edge);
  - `MISO` / `DONE_IRQ` output delay 2.5 ns (the host samples on the falling edge);
  - memory-macro pins: 30 % of the period on each side, minimum input delay 0.
- **Raw reports** (`.rpt`, `.tarpt`, logs) stay on UG. They contain tool paths and TSMC library details. This page keeps the numbers.

## Next

1. Hand the imported block (schematic, symbol, layout; DRC and LVS clean) to the integration, together with the table above.
2. Ask the integrators whether they assemble the core in Layout XL; if so, add OA terminals on a copy (see the table).
3. Agree the LEFT-edge pin order and spacing with the memory-macro owners, so the ~315 connections to `mem_arrays` are straight wires. Then rerun APR with the final `pin_placement.tcl`, and check this page's numbers again.
4. Whole-chip AMS simulation: [reports/digital_ctrl/full_chip_sim.md](../../reports/digital_ctrl/full_chip_sim.md), section 3.
