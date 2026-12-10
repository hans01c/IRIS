# Full-chip workflow: how the IRIS chip is put together

Technical handover document. It explains how the chip is built from the memory cells up to the
pad frame, which decisions were made at each level, how each level was checked, and what is still
open. How to run each script is in `README.md`.

---

## 1. The chip in one page

| Item | Value |
|---|---|
| Process | TSMC 65 nm (tcbn65gplus standard cells, tpfn65gpgv2od3 I/O) |
| Die with bond pads | 1327.8 x 1118.8 um (1.49 mm2) |
| Pad ring | 986 x 777 um, inner opening 606 x 397 um |
| Core (`cim_chip_core`) | 476 x 316.6 um |
| Clock | 200 MHz target (5 ns); signoff fmax 328 MHz at TT, 203 MHz at SS |
| Supplies | VDD_DIG 1.0 V (logic), VDD_CIM 1.0 V (memory macros), VDDIO (I/O); one VSS on chip |
| Signal pins | CLK, RST_N, TEST_SCAN, CS_N, MOSI, MISO, DONE_IRQ |
| Power at 200 MHz | about 4.7 mW (TT, peak compute) |

Hierarchy:

```
chip_top                        pad ring, bond pads, PCLAMP, two decap banks, wiring
└── cim_chip_core               digital core: one APR run
    ├── standard-cell logic     control (01-06, 13, 14), CIM interface (07), periphery control (08),
    │                           CCU (11), PUF + Ascon, RST_N / TEST_SCAN synchronizers
    ├── ws_macro                Weight SRAM 32 x 16 + PUF pull-downs + periphery
    ├── da_macro                DAMEM 16 x 16 + Group MUX + periphery
    └── dm_macro                DOMEM (output memory) 16 x 16 + periphery
```

The chip is built bottom-up in eight steps. Each step has its own folder in this directory.

| Step | Builds | From | Checked by |
|---|---|---|---|
| 1 | 7 periphery cells | circuit plans (B08 periphery README) | DRC, LVS |
| 2 | 3 memory macros + LEF | memory arrays + step 1 cells | built-in geometry checks, DRC, LVS |
| 3 | macro timing (.lib) | macro schematics + Spectre | functional checks in each Spectre run |
| 4 | core netlist | RTL + macro black boxes | RTL sim, gate sim, netlist check |
| 5 | core layout | step 4 netlist + steps 2, 3 | signoff timing, geometry, connectivity; DRC, LVS in Virtuoso |
| 6 | full chip | step 5 core + I/O library | full-chip DRC, LVS |
| 7 | PPA numbers | step 5 netlist, SDF, SPEF + Spectre | |
| 8 | system test | step 7 timing + 7 pad models | 100 MNIST images, tamper test |

---

## 2. Memory periphery cells (step 1)

Seven cells sit around the memory arrays: `wl_buffer`, `weight_line_buffer`, `cutb_driver`,
`write_driver`, `bl_precharge`, `puf_pulldown`, `sense_amp`. All are made by one SKILL file
(`pa_cells.il`), which draws the schematic, symbol and layout of each cell.

Layout style (same for all seven):

- PMOS row on top, NMOS row below. P and N gates in the same columns, devices in a group share diffusion.
- Wide devices are split into parallel fingers drawn as separate devices; LVS adds them up.
- Gate contacts sit in the channel, one M2 track per net. Source / drain columns go up with via1 + via2
  and run on M3 to their track.
- One N-well tap and one substrate tap at the left end of every cell. VDD / VSS rails on M1.
- Row cells (`wl_buffer`, `cutb_driver`, ...) must not be taller than the array row they drive;
  column cells must fit the array column pitch.

The device plan of each cell is a small table (`plan.py`). `plan.py` checks that the plan gives the same
transistors (type, terminals, total width) as the reference circuits before anything is drawn.

Check: one cell `periph_chk` holds all seven side by side, so one DRC run and one LVS run cover all.

---

## 3. Memory macros (step 2)

Each macro is the memory array plus its periphery cells, wired into one hard block:

| Macro | Size (um) | Contents | Ports |
|---|---|---|---|
| `ws_macro` | 87.8 x 123.0 | Weight SRAM 32 x 16, 32 WL buffers, 32 CUTB drivers, 16 precharge, 16 PUF pull-down, 16 write drivers, 16 sense amps, PRE / PEVAL / WE / SAE drivers | 102 |
| `da_macro` | 119.8 x 291.65 | DAMEM 16 x 16 + Group MUX, 16 weight-line buffers, 16 WL buffers, 16 write drivers, WE driver | 180 |
| `dm_macro` | 117.4 x 91.4 | DOMEM 16 x 16, 32 WL buffers (write / read pairs), 16 precharge, 16 sense amps, 16 write drivers, PRE / SAE / WE drivers | 69 |

How a macro is made:

1. `mac_dump.il` reads, from Virtuoso, the array outlines, pins and edge shapes and the periphery cell
   pins and shapes. For the DAMEM + Group MUX array the word / weight lines are inside the array, so a
   second dump (`macDumpWin`) reads three windows of it in full.
2. A Python builder (`mb/`) places the cells and routes: M1 rails, M2 spines, M4 jogs, M5 bit lines and
   data, M6 control lines. It keeps every shape in a model and checks the model before writing anything:
   shorts, spacing, wide-metal spacing, minimum area, via spacing, small jogs, and open nets.
3. Only a clean model is written as `mac_build.il`. In Virtuoso, `macBuildAll()` draws the layout with
   fixed coordinates and makes the schematic and symbol from the same instance list, so layout and
   schematic cannot disagree.
4. `gen_lef.py` writes the LEF from the same model: pins (extended to the macro edge so the router can
   reach them) and blockages on M1-M6.

Pin sides (in the macro's own orientation):

| Macro | Left | Top | Bottom | Right |
|---|---|---|---|---|
| `ws_macro` | word lines, feedback cut, PRE, PEVAL, write enable, SAE | | write data in, sensed data out, VDD / VSS straps | |
| `da_macro` | word lines, weight lines, write enable | write data in, VDD / VSS straps | | `ccu_in[127:0]`, `grp_sel` |
| `dm_macro` | write / read word lines, PRE, SAE, write enable | write data in, sensed data out, VDD / VSS straps | | |

Routing over `da_macro`: inside the DAMEM + Group MUX array, M7 is used only in one band per row
(the array outputs climb to M7 to reach the Group MUX). The LEF blocks only these 16 bands, so about
640 M7 tracks stay free across the macro. The core router uses them to connect the logic on the right
with the two macros on the left.

Problems met while building, and the rule that came out of each:

- A via pad close to, but not flush with, the end of a line makes a small jog. Pads are now either flush
  with the line end or clearly away from it, and every merged polygon is checked for small jogs.
- A single via onto a wide strap fails the multi-via rules. Straps are reached with a row of four vias
  on a narrow bar.
- Some array pins in the dump are a few nm off the real metal below them. Vias go inside the metal bar,
  not at the pin edge.
- The Weight SRAM array is a mosaic whose layout has only power pins. Line positions come from the
  bit-cell geometry and are checked against the bit-cell terminals at run time before the macro is built.
- Two abutted periphery cells put implant layers too close at the shared edge; the cell order was changed.

Check: DRC clean and LVS correct for each macro.

---

## 4. Macro timing files (step 3)

APR and STA need a `.lib` for each macro. The macros are characterized with Spectre:

- Corners as the standard-cell libraries: SS 0.9 V 125 C, TT 1.0 V 25 C, FF 1.1 V 0 C.
- Tables: 3 input transitions x 4 output loads; same transition thresholds and derate as the
  standard-cell libraries (read from their headers).
- Arcs: `ws_sae -> ws_sensed`, `weight_lines -> ccu_in`, `grp_sel -> ccu_in`, `dm_sae -> dm_sensed`;
  input pin capacitance; leakage. Each run also checks the function (a 1 reads high, a 0 stays low,
  the DAMEM / Group MUX result is right).
- Input pins with no arc (word lines, PRE, write enables, write data, PEVAL, feedback cut) are timed in APR
  with a max-delay budget instead (section 6).

For the final macros, `make_lib_v8.py` renames the DAMEM macro to `da_macro`, sets the areas to the
layout sizes and adds the input capacitance of `puf_eval`. The timing arcs come from the macro
schematics, not from extracted macro layouts (see section 11).

---

## 5. Digital core synthesis (step 4)

`cim_chip_core.v` connects the digital blocks and the three macros (black boxes from `macro_bb.v`),
and adds 2-flop synchronizers for RST_N and TEST_SCAN plus one tie cell.

Synthesis (Design Compiler, `synth.tcl`):

- 5 ns clock. I/O budget only on the 6 chip signal pins. RST_N and TEST_SCAN are false paths into
  their synchronizers.
- Five block instances keep their hierarchy (flat inside), so power and area can be reported per block.
- Compile with 0.40 ns extra setup uncertainty as a margin for APR; reports and the output SDC use the
  real 0.10 ns.
- The macros and the nets on their pins are `dont_touch`. After synthesis the three empty macro modules
  are removed from the netlist (APR takes the macros from their LEF) and `check_netlist.py` checks the result.

Check (`tb_chip_core.v`, vectors from `gen_chip_vec_v2.py`, macros as behavioural models):
RTL PASS 1500 frames / 1652 checks; gate-level PASS 1058 frames / 1196 checks; netlist check clean.
The test covers PUF enrollment and key generation, Ascon decryption of an official Ascon test vector,
weight loads with tag check, compute jobs, and error cases.

---

## 6. Core place and route (step 5)

APR uses the course Innovus foundation flow. Only the files in `5_apr` change it; each change is marked
`[dtop]` in the file.

**Floorplan.** Die 476 x 316.6 um, core 460 x 300.6 um (8 um on each side for the core ring).

| Macro | Orientation | Lower-left (um) | Where |
|---|---|---|---|
| `dm_macro` | R180 | (10.0, 215.0) | top left |
| `ws_macro` | R180 | (10.0, 11.6) | bottom left |
| `da_macro` | R0 | (143.6, 13.4) | middle, full height |

Logic is placed on the right. The two left macros are turned R180 so their control pins face the channel
between them and `da_macro`, where the periphery control logic sits. `da_macro` faces its `ccu_in` pins to
the logic on the right. Each macro has a 2 um halo; the channel between `dm_macro` and `da_macro` has a hard
placement blockage.

**Pins.** The 7 signal pins are on the top edge over the logic, on M4, 8 um apart:
RST_N 342.1, TEST_SCAN 350.1, CS_N 358.1, CLK 366.1, MOSI 374.1, MISO 382.1, DONE_IRQ 390.1 (x in um, y = 316.6).
This order matches the pad order on the top side of the pad ring, so the chip-level wires do not cross.

**Power plan.** Two supplies and one ground:

- Core ring in the 8 um margin: VDD_CIM (outermost), VDD_DIG, VSS.
- VDD_CIM and VSS on M7, right over each macro's M6 straps, with vias placed explicitly
  (the tool only places vias where layers cross, and these run in parallel).
- VDD_DIG and VSS on M6 columns over the standard-cell areas only, plus two M7 sets across the gap
  between `ws_macro` and `dm_macro`.
- Standard-cell rails are not extended past the row ends (an extended rail can climb over a macro and
  short its pin wires).
- The script checks that every strap has vias and that no power wire other than the stripes lies over a
  macro, and stops the run before placement if a check fails.
- Maximum routing layer is M7. M8 and M9 are left free for the chip-level supply straps.

**Timing setup.**

- Three corners: SS (wc + rc_worst), TT (tc + rc_typical), FF (bc + rc_best); setup and hold checked in all three.
- OCV derates (cells 0.95 / 1.05, nets 0.97 / 1.03) with CPPR on.
- Macro pins without a `.lib` arc get a 1.5 ns max-delay budget (30 % of the period) from the clock pin
  (`macro_paths.sdc`), the same rule used at every block boundary.
- Hold fixing uses only delay cells and small buffers, with a 10 ps target; a second hold pass runs after
  the real routing; a setup target slack covers the gap between post-route estimate and signoff extraction;
  any geometry problem left after routing is fixed with an ECO route.

**Outputs.** GDS, netlists (one for Virtuoso with power pins), DEF, SDF, and `apr_summary.txt`.

**Result (final run).** Signoff setup WNS +0.024 ns (SS, all paths; reg2reg +0.083 ns), hold +0.002 ns,
geometry 0, connectivity clean, placement density 62.6 %. Critical path at SS and TT: from the RST_N /
TEST_SCAN synchronizer to the CCU accumulator; at FF: inside the control block. Area: macros 56,469 um2
(41 % of the core), standard cells 47,834 um2.

**What changed between runs** (useful when the floorplan changes again):

1. Stopped before placement: no vias between the M7 stripes and the parallel M6 macro straps -> vias placed
   per strap.
2. 27 geometry violations from rails extended over `ws_macro`, and signoff setup -47 ps while the post-route
   estimate was +4 ps -> rails not extended, power-over-macro check, setup target slack, post-route geometry fix.
3. Clean.

**Core in Virtuoso.** The GDS is streamed in and the netlist is read in, as in the course manual, with the
three macros pointing at their real layouts. Calibre on the core: DRC clean, LVS correct
(43,417 nets, 76,694 instances, 10 ports).

---

## 7. Pad frame and full chip (step 6)

**Ring.** 986 x 777 um, 50 um pad pitch, I/O cells 30 x 190 um, 4 corners, fillers between pads
(each side filled exactly corner to corner). The core sits at (280, 230) inside the ring: gaps of 90 um
on the left (room for the PCLAMP and a decap bank), about 40 um on the other sides.

**Pads** (start position along the side, um):

| Side | Pads |
|---|---|
| Top | VDDIO_1 356, RST_N 406, TEST_SCAN 456, CS_N 506, CLK 556, MOSI 606, MISO 656, DONE_IRQ 706, VSSIO_1 756 |
| Bottom | VDD_DIG_1 546, VDD_DIG_2 596, VSS_DIG_1 646, VSS_DIG_2 696 |
| Left | VSS_CIM_1 330, VSS_CIM_2 380, VDD_CIM_1 430, VDD_CIM_2 480 |
| Right | VDDIO_2 380, VSSIO_2 430 |

| Function | Cell |
|---|---|
| Inputs RST_N, CS_N, CLK, MOSI | PDIDGZ |
| TEST_SCAN | PDDDGZ (pull-down, holds the pin low if it floats) |
| Outputs MISO, DONE_IRQ | PDO02CDG |
| VDD_DIG / VSS_DIG | PVDD1DGZ / PVSS1DGZ, two each |
| VDD_CIM / VSS_CIM | PVDD1ANA / PVSS1ANA, two each, plus PCLAMP1ANA |
| I/O supply | PVDD2POC + PVDD2DGZ, PVSS2DGZ x 2 |

Bond pads are staggered (short and long, alternating) at each I/O cell.

**Supply scheme.** VDD_CIM has its own pads so the macro supply can be measured on its own. It uses the
I/O library's scheme for a core-voltage macro supply inside the digital ring: PVDD1ANA / PVSS1ANA plus a
PCLAMP between the pad pair and the core (AVDD to VDDESD, AVSS to VSSESD), with no power-cut cell.
VSS_CIM and VSS_DIG are the same net on chip. The digital domain has two pads of each supply type, and
exactly one PVDD2POC.

**Decap.** The I/O app note asks for at least 20 pF between the core-side supply and ground of each pad
pair. The core has none of its own (APR used fill cells only), so two banks of DCAP64 cells sit in the gap:
260 cells on VDD_CIM / VSS (left, 30.5 pF) and 259 cells on VDD_DIG / VSS (below the core, 30.4 pF).
The capacitance per cell comes from a Spectre run (`pf_dcap.py`).

**Wiring.**

- Signals: M4 at the core pin width, from each pad's core-side pin to its core pin, one horizontal track
  per net in the 40 um top gap. Tracks are ordered so no two signal wires cross.
- Supplies: via stacks from the pads' M2 core-side pins up to M8 straps; M8-M7 vias land on the core's M7
  ring (VDD_DIG and VSS from the bottom pads) and on the VDD_CIM / VSS M7 stripes (from the left pads).
  Nothing else is drawn inside the core.
- PCLAMP: M3 straps from the VDD_CIM / VSS_CIM pads onto its VDDESD / VSSESD pins; to the core through M8.
- Decap banks are tapped only on the solid strips of their rails at the row boundaries.
- via1 to via6 are placed in groups of four.

`pf_gen.py` (placement) and `pf_wire_gen.py` (wiring) hold all positions as data, check them
(spacing between nets, nothing inside a pad cell except over its own pin, nothing inside the core except
the M8-M7 vias, no crossing signals, every coordinate on grid) and write SKILL files that draw the result.

**Chip schematic for LVS** (`pf_sch.il`): the core symbol, the 19 pads, the PCLAMP and the decap cells.
Ring nets are globals (VDD!, VSS!, VDDPST!, VSSPST!, POC!) as in the course PadFrame example;
VDD_CIM is its own net. Corners, fillers and bond pads have no schematic.

**Result.** Full-chip LVS correct: 44,755 nets, 79,368 instances, 13 ports. DRC shows only two kinds:
metal density gradient (dense core next to the empty gap; fixed by dummy fill at tape-out) and an ESD check
inside the TSMC I/O signal cells (vendor geometry). The course PadFrame example shows the same two kinds,
and both are waived for this course.

---

## 8. Power, performance and area (step 7)

Method (`ppa_v8.py`):

1. Innovus writes the TT SDF and SPEF from the signoff database.
2. The chip testbench runs on the post-APR netlist with the SDF; SAIF is saved at each phase
   (boot + key, weight load, compute).
3. PrimePower (TT 1.0 V 25 C) reads the SAIF and SPEF for the digital power.
4. Each macro runs in Spectre with its own pin activity from the gate-level sim, so it holds the real
   weights and activations; this gives the macro energy per bit-plane and its leakage.
5. One table: area, frequency, power, energy per plane, GOPS, TOPS/W, cost of security.

Main results (TT, 200 MHz, one bit-plane every 22 cycles):

- 516 pJ per bit-plane, 4.69 mW. Digital logic 508.7 pJ; the three macros together 7.5 pJ (1.4 %).
- The clock network is about 90 % of the digital power, so power is almost the same in every phase.
- Read delay (`memdelay.py`): sense enable to output about 102 ps worst for both the weight SRAM and the
  output memory.
- Clock gating (`cg_compare.py`, estimate): gating every block would cut energy per plane by about 80 %.

---

## 9. System test on the chip (step 8)

The test bench `tb_mnist.v` drives the chip through the 7 I/O pad models (TSMC Verilog models of the pad
cells used in the chip schematic) around the post-APR core netlist with the TT SDF.

- Network: MLP 784-32-10, 8-bit weights and activations. The chip computes 16-term dot products
  (one job = 2 images x 4 output channels); the host adds the 8-bit partial sums. Chip-path accuracy 97.13 %
  on the 10,000 test images (float model 97.23 %).
- Each weight load is one Ascon-AEAD128 batch with its own nonce and tag; one image takes 398 loads in
  total for both layers.
- 100 test images: 159,200 output bytes checked, 0 errors; 99 of 100 correct (the one miss is the
  model's miss too). Per image with weights shared over a large batch: 5.8 ms, 27.4 uJ at 200 MHz.
- Tamper test: one ciphertext bit flipped (load 396, bit 104). Without a check this drops accuracy to
  10.3 %. On the chip the tag check fails, AUTH_ERROR is set, the weight SRAM is cleared, START and
  READ_OUT are refused, and only RST_N leaves the FAULT state. PASS.

---

## 10. Conventions

- Coordinates in um. Core coordinates have (0, 0) at the core's lower-left; chip coordinates have (0, 0)
  at the pad ring's lower-left, so core (x, y) = chip (x - 280, y - 230).
- Nets: VDD_DIG (logic), VDD_CIM (macros), VSS (one ground). In the chip schematic VDD_DIG = VDD!,
  VSS = VSS!.
- Macro instance names in the core: `u_ws`, `u_dagm` (cell `da_macro`), `u_dm`.
- Design-rule numbers are not in the repo. The generators read them from local files
  (see the `*_template` files).
- Work runs go to `/tmp/$USER`, not the home folder.

---

## 11. Known limits and next steps

- Macro timing arcs come from the macro schematics. A PEX of each full macro (array + periphery) is the
  next step, then re-characterize and rerun STA.
- In the gate-level sims the macros are behavioural models; macro energy is from Spectre on the
  schematic netlist (no parasitics).
- Pad delays are not in STA, and I/O pad power (3.3 V) is not in the power numbers.
- No clock gating yet; it is the largest power saving available.
- The rows left of `da_macro` are only 7.7 % used; a narrower core would save area (with some timing cost).
- IR drop and EM were not analyzed.
- Tape-out needs dummy metal fill for the density checks.
