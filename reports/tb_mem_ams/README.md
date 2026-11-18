# B08 memory testbench in Virtuoso AMS (`tb_mem_ams`)

中文版：[README.zh.md](README.zh.md)

This testbench simulates B08 together with every memory it drives:

- **Digital side**: the B08 controller `periph_ctrl` (Verilog RTL) and a stimulus that plays block 07.
- **Analog side** (transistor level): the 09 Weight SRAM, the 10 DAMEM with the Group MUX, the 12 DOMEM,
  and all the B08 custom periphery around them.

Owner: Hans. Built and run on UG, 2026-11-17.

On 2026-11-18 the Cadence cells and the SKILL tools were renamed; `periph_ctrl` keeps its name:

| Old name | New name |
|---|---|
| `tb_b08_ams` | `tb_mem_ams` |
| `b08_arrays` | `mem_arrays` |
| `b08_ams_stim` | `mem_ams_driver` |
| `b08_ams_build.il`, `b08_dump.il` | `mem_ams_build.il`, `mem_dump.il` |
| `b08Check()`, `b08Build()`, `b08Dump()`, `b08Spec()` | `memCheck()`, `memBuild()`, `memDump()`, `memSpec()` |
| `b08_ams.tar.gz` | `mem_ams.tar.gz` |

`mem_dump.txt` (formerly `b08_dump.txt`) uses the new names. The screenshots are from before the rename
and still show the old names.

- Scripts and step-by-step setup: `tb/periph_ctrl/ams/` (README in Chinese).
- RTL: `rtl/periph_ctrl.v`.

| Run | Result |
|---|---|
| Digital: `I_ARR` = ideal Verilog arrays | **`AMS PASS` at 13.77 µs**, same values as Questa (4.4 s) |
| Transistor level: `I_ARR` = schematic, 11362 transistors, `wfbc` = 400n, `wpg` = 120n | **Run finished.** The `AMS` log lines are not recorded here yet |

| File | What it is |
|---|---|
| `fig/mem_system.png` | What is connected to what: stimulus, periph_ctrl, buffers, arrays |
| `fig/mem_phases.png` | What each command does, clock by clock |
| `fig/mem_cells.png` | Every cell type at transistor level, with sizes |
| `waveform_digital.png`, `waveform_transistor.png` | Screenshots of the two runs |
| `mem_dump.txt` | Text dump of the whole testbench: pins, connections, transistor sizes (TSMC standard-cell insides removed) |
| `fig/render.cjs` | Draws the three figures from `mem_dump.txt` (`node render.cjs`, needs `sharp`) |

The figures are design drafts, not verified circuits.

---

## Still open

1. **Record the transistor-level result.** Paste the output of
   `grep -n "AMS" ~/simulation/tb_mem_ams/ams/config/psf/irun.log` into [Results](#transistor-level-run).
   It shows pass or fail, and the PUF row values.
2. **Follow up on Alex's answers (11/18)**:
   - `wfbc` = 400n and `wpg` = 120n are final. Alex writes them into `fbc8t`; after that the ADE variables
     are no longer needed.
   - CUTB is per row (`ws_fbcut[31:0]`). Alex will change his array to `CUTB<31:0>`, routed parallel to the
     WL. When it is ready, get its cell name and pins and make `memBuild` use it instead of placing
     `fbc8t` rows itself.
   - Alex is preparing the read/write timing table with bitline load (0.85 V and 1.0 V, TT / SS,
     27 / 85 °C). Convert it to `T_WS_RD` / `T_WS_WR`.
3. **`puf_pulldown` for the Weight SRAM only** (BL = BLB = 0 during PF_EVAL; agreed with Alex 11/18):
   - Draw `final_project_lib/puf_pulldown` with pins `PEVAL` (in), `BL`, `BLB`, `VSS`.
   - Use two NMOS, BL → VSS and BLB → VSS, both gated by `PEVAL`: `nch_mac`, W = 480n (4 × the access
     transistor), L = 60n. The two must be identical and mirror-symmetric in layout.
   - `memBuild` adds one per Weight SRAM column automatically, driven from `puf_eval` through a `wl_buffer`.
     `puf_eval` is 1 only in PF_EVAL, so the pull-downs are already off in PF_HOLD, as Alex asked.
   - Why: without it, PF_EVAL writes the previous read into the next row (see
     [what the run shows](#what-the-transistor-run-shows)). After adding it, check that the PUF rows differ.
   - The DOMEM does **not** need it: it has no PUF, so its bitlines never need to be 0 together, and extra
     pull-downs would only add load and leakage.
4. **Precharge while idle**: decide whether precharge should stay on between commands. Now the bitlines
   float.

---

## Results

### Digital run (ideal arrays)

`I_ARR` uses `mem_arrays.v`, so only the 1 V source is analog. The run checks the stimulus, the RTL and
the AMS setup in seconds. Log of the 15:18 run (times in ps):

```
2270000 AMS PUF rows 0-3: 3524 5e81 d609 5663
5290000 AMS Weight SRAM: 32 rows written and read back
6730000 AMS slot 0: Y = -6109 (matches direct sum)
  ... slots 1-6 ...
12890000 AMS slot 7: Y = 29166 (matches direct sum)
13770000 AMS DOMEM: 16 rows written and read back
13770000 AMS PASS: periph_ctrl with Weight SRAM, DAMEM, Group MUX, DOMEM
```

The PUF bits of the ideal model are fixed random numbers, not a real PUF.

![Digital run, first 260 ns](waveform_digital.png)

What the first 260 ns show, which are the first PUF_EVAL commands:

- `CLK`: 5 ns period (200 MHz).
- `m_req_valid`: a one-clock request every 70 ns.
- `m_rsp_valid`: the response, about 57 ns after each request.
- `m_rdata<0>`: 0, 1, 1, which is bit 0 of PUF rows 0, 1, 2 (`3524`, `5e81`, `d609`).

### Transistor-level run

`I_ARR` uses the `mem_arrays` schematic, which contains every array and periphery cell at transistor
level. The run used:

- ADE design variables `wfbc` = 400n and `wpg` = 120n, the widths of Alex's feedback-cut and access
  transistors.
- Accuracy liberal, saving only selected nets.

**Log lines: not recorded yet** (Still open 1).

![Transistor-level run, 0-6 µs](waveform_transistor.png)

The commands start at the same times as in the digital run, because periph_ctrl counts clocks. Read the
time axis with this sequence:

| Time (µs) | Commands |
|---|---|
| 0.04–2.27 | PUF_EVAL on rows 0–31 |
| 2.42–3.70 | 32 weight writes |
| 3.70–5.29 | 32 read-backs |
| 5.30–5.94 | 16 DAMEM writes (Weight SRAM idle) |
| from 5.94 | first dot product |

| Signal | What the plot shows |
|---|---|
| `WS_WLB<31:0>` (WL), `WS_CUTB<31:0>` | One row at a time. Each CUTB goes low for 15 ns in its own PUF_EVAL and never after 2.27 µs: the per-row CUTB works |
| `WS_PREB`, `WS_SAE` | Precharge: a 5 ns low pulse in the PREP of every PUF_EVAL and read. SAE: a 10 ns pulse. Neither appears during writes |
| `WS_BL`, `WS_BLB<15:0>` | **Writes**: full swing, complementary. **Reads**: precharged to 1 V, then the cell discharges one side. **5.30–5.94 µs**: idle, drifting to about 0.4–0.6 V. **5.94 µs**: one PREP restores them |
| `ws_sensed<15:0>` | Pulses while SAE is on; 0 otherwise (the sense amp resets) |
| `DA_W<15:0>` (weight lines) | 0 while `W_VALID` = 0, then follows each read-back. Holds row 31 through the DAMEM writes |
| `DM_BLR`, `DM_BLBR<15:0>` | Settle from 0.8 V to 0.45–0.6 V and float. The DOMEM is not read before 12.98 µs |

#### What the transistor run shows

1. **The control sequence reaches the transistors as designed.**
   - One WL and at most one CUTB at a time.
   - Precharge only in PREP; SAE only in SENSE and CAPTURE.
   - Write data on the bitlines only during writes.
2. **Every PUF bit comes out the same**, because the 16 `WS_BL` traces overlap during the PUF. There are
   two reasons:
   - `puf_pulldown` is not drawn yet. During PF_EVAL the bitlines still hold the previous read (BL ≈ 1 V,
     BLB ≈ 0 V), so turning on the next row's WL writes that value into it. This is the probable cause,
     read from the waveform.
   - A nominal transient has no mismatch. Real PUF bits need Monte Carlo, as in Alex's stage G.

   So this testbench checks the PUF *sequence*, not its randomness.
3. **Bitlines float between commands**, because precharge is on only in a read's PREP clock. After 0.64 µs
   idle they were at about 0.4–0.6 V, and one 5 ns PREP still restored them.

---

## How it works

### The testbench

![B08 memory part: stimulus, periph_ctrl, buffers, arrays](fig/mem_system.png)

1. **Stimulus (07)**:
   - Sends one command at a time to periph_ctrl and checks every response.
   - Sends the write data `m_wdata` straight to all 48 write drivers; it does not pass through
     periph_ctrl.
2. **periph_ctrl**:
   - Turns the command into phases, one clock each for now.
   - Registers one bit per kind of control (`CTRL_Q`) and ANDs it with the target and the decode of the
     held address.
   - Keeps what comes back in two registers: `W_HOLD` (a WS READ, used as the weight vector) and
     `RET_HOLD` (PUF bits, NAND bytes or DOMEM data).
3. **Every control crosses into the analog side** through a connect module and then a B08 buffer:
   - Wordlines go through `wl_buffer` (2 inverters).
   - CUTB and PRE_B go through the inverting `cutb_driver` (3 inverters).
   - WE and SAE go through one `wl_buffer` each.
4. **09 Weight SRAM**:
   - 32 × 16 `fbc8t`.
   - Each column has a precharge, a write driver and a sense amp.
   - `ws_sensed` goes back to `W_HOLD`.
5. **10 DAMEM + Group MUX**:
   - `W_HOLD` drives one weight line per DAMEM row, and each cell gives Q AND weight.
   - The Group MUX picks 8 of 16 columns and inverts them, giving 128 NAND bits (`ccu_in`) that go to
     `RET_HOLD`.
   - There is no clock in this path.
6. **12 DOMEM**: port A writes, port B reads (precharge + sense amps), and `dm_sensed` goes to
   `RET_HOLD`.
7. **Not used inside the schematic**: `CLK`, `da_pre`, `da_eval`, `puf_eval`.

| Part | Cells | B08 periphery | Total |
|---|---|---|---|
| 09 Weight SRAM | 512 `fbc8t` × 8 = 4096 | 814 | 4910 |
| 10 DAMEM | 256 `damem9t_cell` × 9 = 2304 | 324 | 2628 |
| Group MUX | 128 × 8 + 130 = 1154 | – | 1154 |
| 12 DOMEM | 256 `domem8t_cell` × 8 = 2048 | 622 | 2670 |
| **Total** | | | **11362** |

**Digital and analog in one run.** AMS runs Xcelium (Verilog) and Spectre (transistors) together. The
config view picks, per instance, a `verilog` view (digital) or a `schematic` view (analog). Where a net
joins the two, AMS inserts a *connect module* that converts between logic and voltage:

- **Logic → voltage**: every periph_ctrl output, and `m_wdata`.
- **Voltage → logic**: `ws_sensed`, `ccu_in`, `dm_sensed`. These become 0, 1, or X between the
  thresholds.

The Connect Rules supply must be **1 V**. With the 1.8 V default, every logic 1 would be 1.8 V.

### periph_ctrl

| Command | target, op | addr | What happens | `m_rdata` |
|---|---|---|---|---|
| WS READ | 00, 00 | row 0–31 | read 16 bits; they also become the weight lines | `W_HOLD` |
| WS WRITE | 00, 01 | row 0–31 | write `m_wdata` | 0 |
| WS PUF_EVAL | 00, 11 | row 0–31 | cut the row's feedback, wipe, rejoin, read. Only before any other command (`PF_LOCK`) | PUF bits |
| DA WRITE | 01, 01 | row 0–15 | write `{A1[k], A0[k]}` | 0 |
| DA COMPUTE | 01, 10 | group 0/1 | 16 NAND bytes; error if no WS READ since the last weight write | `ccu_in` |
| DM WRITE | 10, 01 | row 0–15 | write through port A | 0 |
| DM READ | 10, 00 | row 0–15 | read through port B | DOMEM bits |

Any other command returns an error response, and periph_ctrl then stays in HALT until reset.

![periph_ctrl phases](fig/mem_phases.png)

- **READ** takes 40 ns:
  - precharge in PREP;
  - GAP keeps precharge and WL apart;
  - WL on for 3 clocks, SAE for 2;
  - the result is sampled at the end of CAPTURE, while SAE is still on.
- **WRITE** takes 30 ns. Data is on the bitlines one clock before and one clock after the WL pulse.
- **PUF_EVAL** takes 60 ns. CUTB is low for 3 clocks around a 1-clock WL, then a normal read follows.
- **COMPUTE** takes 40 ns. It only waits and samples `ccu_in`, because the DAMEM and the Group MUX are
  static logic.

All phase lengths are parameters (`T_*`). They stay at 1 clock until the custom circuits are
characterized. `T_WS_PF` must not change after PUF enrollment.

### The stimulus

| Time (µs, ideal run) | Step |
|---|---|
| 0.04–2.27 | PUF_EVAL on all 32 rows (first, because of `PF_LOCK`) |
| 2.28–2.42 | read row 7 (must equal its PUF bits), two error commands, each followed by a reset |
| 2.42–3.70 | 32 weight rows written as bit planes |
| 3.70–5.29 | 32 rows read back and compared |
| 5.30–5.94 | 16 DAMEM rows written |
| 5.94–12.97 | 8 dot products: per bit plane, WS READ then DA COMPUTE; then 2 DOMEM writes each |
| 12.98–13.77 | 16 DOMEM rows read back |

For each dot product the stimulus acts as the CCU. It sums the NAND bytes,
S_q = 4080 − Σ A_k·w_k,q, and runs ACC = S_7, then ACC = 2·ACC − S_q, which gives Y = ACC − 4080. Y must
equal the direct sum, which is the same arithmetic as `mac()` in `docs/cim-chip-guide/site/model.js`.

Every expected value comes from what the stimulus wrote, so the same checks work for ideal and
transistor arrays. PUF bits cannot be predicted, so for those it only checks that they are not X and
that they read back the same later.

### The cells

![Cells with transistor sizes](fig/mem_cells.png)

Checked by reading `mem_dump.txt`:

- **Polarity is consistent.**
  - The write driver gives BL = DIN.
  - Every cell connects BL to its Q side.
  - The sense amp gives DOUT = 1 when BL > BLB.

  So a read returns what was written.
- **Bit order matches the stimulus.** DAMEM row k drives `dout<16k+15:16k>`, and
  `ccu_in<8k+p>` = NOT `dout<16k + 8·grp_sel + p>`.
- **DOMEM instance names are not in row order** (for example, `I11` is row 9), but every row and column
  is connected correctly.
- **The sense amp never pulls a bitline.** Its BL/BLB inputs only drive gates.
- **Both ADE variables set the `fbc8t` read speed.** The read current flows through two NMOS in series,
  access (`wpg`) and feedback cut (`wfbc`), then the 300n pull-down.
- **Reversed bus names connect correctly.** `<0:127>` and `<127:0>` join by bit name; this is the
  harmless `OSSHNL-360` warning.

---

## How to run

### One-time setup on UG

1. **Startup alias** in `~/.cshrc` (one line; the file must end with a newline). Open a new terminal and
   type `ams1388`; the `LD_PRELOAD ... ignored` lines are expected.
   ```
   alias ams1388 'source /CMC/tools/CSHRCs/Cadence.IC617; source /CMC/tools/CSHRCs/Cadence.XCELIUM; setenv LD_PRELOAD /usr/lib/x86_64-linux-gnu/libstdc++.so.6; setenv PATH ${HOME}/bin:${PATH}; cd ~/CRN65GP; startCds -t ic6-crn65gp'
   ```
2. **Make ADE's `irun` run Xcelium's `xrun`.** On UG, `irun` is Incisive 15.20, which fails with a GCC
   mismatch. Create `~/bin/irun` with gedit and run `chmod +x ~/bin/irun`. `which irun` must then show
   `~/bin/irun`.
   ```sh
   #!/bin/sh
   exec /CMC/tools/cadence/XCELIUMMAIN20.03.008_lnx86/tools/bin/xrun "$@"
   ```
3. **`~/CRN65GP/cds.lib`**: add the lines below. Use the owners' own library names, because their
   schematics refer to sub-cells by those names.
   ```
   SOFTINCLUDE $AMSHOME/tools/affirma_ams/etc/connect_lib/cds.lib
   DEFINE SJ_1388 <Alex's path>
   DEFINE IL_1388_final_project <Irene's path>
   DEFINE AL_1388_final_project <Ana's path>
   ```

### Build the testbench (again after any RTL or stimulus change)

1. **Pack and copy.** On Windows, run `sh scripts/periph_ctrl/pack_ams.sh`; it writes `mem_ams.tar.gz` in
   the folder that contains the repo. Copy it with
   `scp mem_ams.tar.gz <utorid>@ug250.eecg.utoronto.ca:~/CRN65GP/`, then on UG run
   `cd ~/CRN65GP && tar xzf mem_ams.tar.gz`.
2. **Build.** In CIW, run these; both must end with `0 error(s)`:
   ```
   load("~/CRN65GP/mem_ams/mem_ams_build.il")
   memCheck()
   memBuild("~/CRN65GP/mem_ams")
   ```
3. **Verilog views** (`periph_ctrl`, `mem_ams_driver`, `mem_arrays`):
   - The first time, create each with File → New → Cell View (view `verilog`, type **Verilog**), paste
     the matching `.v`, and save.
   - After every later `memBuild()`, open each one and save it once.

### Run

1. Open `final_project_lib/tb_mem_ams/config`. In the Hierarchy Editor, set `I_ARR` to the view you want
   (Set Instance View), then save:
   - **`verilog`** for the digital run;
   - **`schematic`** for the transistor-level run.
2. ADE L settings:

   | Setting | Value |
   |---|---|
   | Simulator / design view | `ams` / `config` |
   | Netlister and Run Options | OSS-based netlister with irun (runs `xrun` through `~/bin/irun`) |
   | Connect Rules | supply **1** |
   | tran | **14u** (transistor level: 6u first, Accuracy liberal) |
   | Variables (transistor level) | `wfbc` = **400n**, `wpg` = **120n** (Variables → Copy From Cellview) |
   | Outputs | digital: `CLK`, `m_req_valid`, `m_rsp_valid`, `m_rdata<0>`; inside `I_ARR`: Descend Read, then select the labelled nets |

3. Simulation → Netlist and Run. Save the setup with Session → Save State.

**Without the wrapper**, create the netlist, then run it by hand:
```tcsh
cd ~/simulation/tb_mem_ams/ams/config/netlist
sed -i "s|^.*/final_project_lib/|$HOME/CRN65GP/final_project_lib/|" textInputs
xrun -f irunArgs
```

### Check the result

`grep -n "AMS" ~/simulation/tb_mem_ams/ams/config/psf/irun.log`. The last line must be `AMS PASS`.

**Without Virtuoso**, the same testbench runs as plain Verilog. Expect `AMS PASS` at 13770000.
```
vlog rtl/periph_ctrl.v tb/periph_ctrl/ams/mem_ams_driver.v tb/periph_ctrl/ams/mem_arrays.v tb/periph_ctrl/ams/tb_mem_ams_digital.v
vsim -c tb_mem_ams_digital -do "run -all; quit"
```

### Keep a text record

There are two ways to keep a record of what was simulated:

- **`memDump()`** (`tb/periph_ctrl/ams/mem_dump.il`, step 7 of its README) writes `mem_dump.txt`, a
  readable list of every pin, connection and transistor size. It skips the insides of TSMC standard
  cells, which are TSMC IP.
- **The AMS netlist** records the exact view of every instance and the ADE variables (`cds_globals.vams`).
  Keep it outside the repo, because it contains PDK paths:
  ```tcsh
  cd ~/simulation/tb_mem_ams/ams/config
  tar czf ~/CRN65GP/tb_mem_ams_netlist.tar.gz --exclude=xcelium.d --exclude=INCA_libs netlist psf/irun.log
  ```

---

## Troubleshooting

| Message | Cause | Fix |
|---|---|---|
| `schPinListToSymbol is not available` | schematic-editor SKILL not loaded | current `mem_ams_build.il` loads it itself |
| `Net "WS_BL<15:0>" shorted to net "WS_BLB<15:0>"` | wire stubs drawn the wrong way (old SKILL) | current SKILL |
| `Connect rules are not found in your AMS installation` | `connect_lib` missing from `cds.lib` | add the `SOFTINCLUDE` line, File → Refresh |
| `OSSHNL-381: Missing or corrupt .oa file ... verilog` | verilog view made by copying files | recreate with File → New → Cell View (type Verilog) |
| `VACOMP-2353: GCC version mismatch` | `irun` is Incisive 15.20 on UG | `~/bin/irun` wrapper |
| `FILEMIS: Cannot find /final_project_lib/...` | manual `xrun` without ADE's variables | fix `textInputs` (sed above) |
| `CUBSPA ... dynamicparam real wfbc = "** unset **"` | `fbc8t` design variables not set | set `wfbc` = 400n, `wpg` = 120n in ADE |
| `DB-270337 ... IL_1388_final_project` | library DEFINEd under another name | DEFINE it under the owner's name |
| `OSSHNL-360`, `VLOGNET-186` warnings | bus direction mix (`<0:127>` vs `<127:0>`), split buses | harmless; if ports fail, `hnlVerilogTermSyncUp = 'mergeAll` |

---

## Work log (2026-11-17)

| Time | Step | Problem | Fix |
|---|---|---|---|
| ~13:50 | Read Alex's Weight SRAM / PUF update | — | `T_WS_PF = 16'h1111` stays and is fixed after enrollment; reply drafted |
| ~14:00 | `memCheck()` | `schPinListToSymbol is not available` | SKILL opens a schematic first; falls back to a plain symbol |
| ~14:10 | `memBuild()` | shorts `WS_BL`↔`WS_BLB`, `DM_BLR`↔`DM_BLBR`; `freed object` | pin side judged from the symbol's `instance` box; straight wires; stale cellviews purged |
| ~14:20 | `memBuild()` | — | `build done, 0 error(s)` |
| ~14:25 | ADE setup | Connect Rules supply 1.8 V | set to 1 V |
| ~14:35 | Netlist | connect rules not found | `SOFTINCLUDE connect_lib/cds.lib` in `cds.lib` |
| ~14:40 | Startup alias | `.cshrc` without final newline gave `endifalias` | split with `sed`; `ams1388` works |
| ~14:50 | Netlist | `OSSHNL-381` on verilog views | recreated the three views with File → New → Cell View |
| ~15:00 | Run | `VACOMP-2353` GCC mismatch | `irun` is Incisive 15.20; run with `xrun` |
| ~15:15 | Manual `xrun -f irunArgs` | `FILEMIS` | full paths in `textInputs` |
| 15:18 | **Digital run** | — | **`AMS PASS` at 13.77 µs** |
| ~15:30 | Repo | — | merged `origin/main` into `hans` (`f709b46`) |
| 17:29 | Transistor level | `CUBSPA`: `wfbc`, `wpg` unset | set in ADE: 400n, 120n |
| 19:09 | **Transistor level, 0–6 µs** | — | runs; PUF bits all equal; bitlines float while idle |
| evening | **Transistor level, full run** | — | finished (log lines to record) |
| evening | Documentation | — | `memDump()` text dump; three figures drawn from it; this report |
