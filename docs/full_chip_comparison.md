# Two full-chip versions: side by side (2026-12-14)

The repo now holds two independent full-chip implementations of the same design:

- **Hans's `cim_core` flow**: macros and `cim_core` in `final_project_lib` on UG. Scripts in
  `scripts/mem_arrays/` and `scripts/full_chip/`, plan in `reports/full_chip/README.md`, all on branch
  `hans` (most of it not committed yet).
- **Ana's IRIS flow**: `AL_periph` / `AL_core` on UG. Scripts in `scripts/full_chip_flow/`, results in
  `reports/full_chip/`, on branch `ana` (pushed 12/09, **not merged into `main`**).

Every number below is copied from that side's own reports (`reports/mem_array/`, `reports/digital_top/`,
`reports/full_chip/` on `hans`; `reports/full_chip/`, `scripts/full_chip_flow/WORKFLOW.md` on `ana`;
`reports/weight_sram/results_ws_macro_pex.md` on `main`). None of it was re-run for this page.

**Decision needed:** which one is the chip of the final report (full-chip DRC + LVS, due about 12/22).

## 1. Status at a glance

| Step | Hans | Ana |
|---|---|---|
| 7 periphery cells | done | done |
| 3 memory macros, DRC / LVS | done | done |
| Macro timing (`.lib`) | — | done (Spectre, 3 corners) |
| Core place and route | done (signals only) | done (full APR with timing) |
| Core Calibre DRC / LVS | **not run** | DRC 0, LVS CORRECT |
| Pad frame | generator written, pad cells not probed, not built | built |
| Full-chip DRC / LVS | **not started** | LVS CORRECT, DRC 72 (two known kinds, see 2) |
| System test on the chip | — | 100 MNIST images, tamper test |
| Power / PPA | — | done |

## 2. Side by side

| | Hans: `cim_core` flow | Ana: IRIS flow |
|---|---|---|
| How the core is built | `digital_top` placed and routed alone (course flow, run 6). Then `cim_core` = `digital_top` + the 3 macros as hard blocks; Innovus only routes the wires between them, without timing | One Innovus run: all standard cells placed flat around the 3 hard macros (`cim_chip_core`), timed with the macros' `.lib` |
| Top-level RTL | `rtl/digital_top.v` from `main`, unchanged | `cim_chip_core.v` in her flow: the blocks of `rtl/`, macros as black boxes, its own 2-FF synchronizers |
| Periphery cells (B08) | `final_project_lib`, each DRC / LVS clean | `AL_periph`, drawn by SKILL from the B08 README circuits and sizes, DRC / LVS clean |
| Weight SRAM macro | `weight_sram_macro` 110.1 × 159.5 µm: Alex's array (12/08) + periphery. DRC 0, LVS CORRECT | `ws_macro` 87.8 × 123.0 µm, DRC / LVS clean. Alex used this builder for his macro PEX and PUF Monte Carlo (12/10: PASS, uniformity 48.9 %) |
| DAMEM + Group MUX macro | `damem_macro` 121.9 × 311.8 µm: Ana's `dagm_macro` unchanged + periphery. DRC 0, LVS CORRECT | `da_macro` 119.8 × 291.65 µm, DRC / LVS clean |
| DOMEM macro | `domem_macro` 127.0 × 111.4 µm. DRC 0, LVS CORRECT | `dm_macro` 117.4 × 91.4 µm, DRC / LVS clean |
| Macro area, total | 69.7k µm² | 56.5k µm² |
| Core | 499.6 × 366.6 µm = 0.183 mm²; the 4 blocks fill 76 % of it | 476 × 316.6 µm = 0.151 mm²; standard-cell density 62.6 % |
| Core checks | Innovus connectivity and `verify_drc` clean; imported into Virtuoso (layout, schematic, symbol). Calibre not run | Calibre DRC 0, LVS CORRECT (43,417 nets) |
| Timing | `digital_top` alone closed at 5 ns (run 6: setup +0.011 ns, hold +0.025 ns). Paths between `digital_top` and the macros are not timed | SS / TT / FF with OCV and CPPR, macro pins included: worst setup +0.024 ns (SS), worst hold +0.002 ns. Pad delays not included |
| Pad frame | proposal: 17 pads + 2 PRCUTA cuts (section 3); generator `chip_gen.py` tested on made-up data only | 19 pads, 986 × 777 µm ring, PCLAMP on VDD_CIM, two decap banks (about 30 pF per supply) |
| Die | about 1050 × 832 µm = 0.87 mm² (draft, ASSUMED pad size) | 1327.8 × 1118.8 µm = 1.49 mm² |
| Full-chip DRC / LVS | not started | LVS CORRECT (44,755 nets). DRC 72: 8 metal density gradient (empty die next to the core; dummy fill), 64 one ESD check inside a TSMC I/O sub-cell. Her README says the course example pad frame shows the same two kinds |
| Simulation | `digital_top` RTL and post-APR PASS (Jiawei); memory AMS testbench at transistor level PASS (11/22); chip testbench by Jiawei (`docs/jiawei/full_chip_sim.md`) | core RTL and gate-level PASS; 100 MNIST images on the post-APR core through the pad models, 0 errors; tamper test PASS |
| Power / PPA | none | 4.69 mW at peak compute (TT, 200 MHz); energy per block and per phase; clock-gating estimate; MNIST energy per image |
| PEX of the full macros | not run | not run in her flow (her "next step"); Alex ran it on his `ws_macro` |

## 3. Pads

| | Hans (proposal, `scripts/full_chip/pad_list.csv`) | Ana (built) |
|---|---|---|
| Count | 17 pads + 2 PRCUTA cut cells | 19 pads, no cut cells |
| Signal pads | right side, `DONE_IRQ` at the bottom right | top side, in the order of her core's top-edge pins |
| TEST_SCAN | pull-down pad "if the library has one" | PDDDGZ (pull-down) |
| VDD_CIM | 1 VDD_CIM + 1 VSS pad (top and bottom) in the analog library, between two PRCUTA cuts, plus VDD_ESD / VSS_ESD pads (TUT05 4.1, 4.3) | 2 PVDD1ANA + 2 PVSS1ANA and one PCLAMP1ANA, no cut cell |
| VDD_DIG / VSS | 1 + 1 | 2 + 2 |
| VDDIO / VSSIO | 1 pair | 2 + 2 (one of them PVDD2POC) |
| Grounds on chip | one `VSS` net | one `VSS` net |
| Decap | none | about 260 DCAP64 cells on each supply |

## 4. What each option still needs before the final report

**Hans's chip** (each step not tried yet on the real data):

1. Calibre DRC / LVS on `cim_core`.
2. Probe the course pad cells, fill `pad_cells.csv`, build `chip_padframe` and `chip_top` with `chip_gen.py`.
3. Full-chip DRC / LVS.
4. Optional: timing of the `digital_top` ↔ macro paths; PPA. Neither has a script yet.

**Ana's chip:**

1. Merge `ana` into `main` (one path clash, see 5).
2. Her own open items (WORKFLOW.md section 11): PEX of the full macros and new `.lib`, dummy fill
   for density, pad delays in STA, IR drop / EM not analyzed.

## 5. Questions for the team

1. Which chip goes into the final report?
2. Owners. The website (`docs/cim-chip-guide/blocks/*.js`) lists Hans as owner of the padframe (block 15)
   and the memory macros. If IRIS is the chip, update the owners and say who did what in the report's
   individual contributions.
3. Merging `ana`. Both sides use `reports/full_chip/README.md`. Hans's copy is not committed, so it moves
   to another folder before `ana` is merged.
4. Pad plan. Hans's proposal follows TUT05 (PRCUTA cuts and separate ESD pads for the CIM domain); IRIS
   uses a PCLAMP and no cuts. Whichever chip is chosen, check its pad scheme against TUT05 and the TA's
   example.
