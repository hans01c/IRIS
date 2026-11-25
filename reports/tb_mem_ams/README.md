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
| Transistor level (11/17): `I_ARR` = schematic, 32 rows of `fbc8t`, no PUF pull-downs, 11362 transistors, `wfbc` = 400n, `wpg` = 120n | **Run finished.** The `AMS` log lines were not recorded |
| Transistor level (11/19–11/22): Alex's `weight_sram_array` (fixed widths, one CUTB per row), 16 `puf_pulldown`, 11398 transistors | **`AMS PASS` at 13.77 µs** (11/22, `tran 14u`): PUF, Weight SRAM, all 8 dot products and DOMEM correct |

On 11/19 Alex's library became `SJ_1388_final_project` (it was `SJ_1388`); `cds.lib` must DEFINE it
under that name.

| File | What it is |
|---|---|
| `fig/mem_system.png` | What is connected to what: stimulus, periph_ctrl, buffers, arrays |
| `fig/mem_phases.png` | What each command does, clock by clock |
| `fig/mem_cells.png` | Every cell type at transistor level, with sizes |
| `waveform_digital.png`, `waveform_transistor.png` | Screenshots of the digital run and the 11/19 transistor-level run |
| `mem_ams.log` | `AMS` lines of the 11/22 transistor-level run (0–14 µs) |
| `mem_dump.txt` | Text dump of the whole testbench: pins, connections, transistor sizes (TSMC standard-cell insides removed) |
| `fig/render.cjs` | Draws the three figures from `mem_dump.txt` (`node render.cjs`, needs `sharp`) |

The figures are design drafts, not verified circuits.

---

## Still open

1. **Check the pull-downs in the waveform**: zoom into one PF_EVAL and confirm that `WS_BL` and
   `WS_BLB` both reach 0.
2. **Verify the new `write_driver`** (stacks swapped on 11/24: the enable transistors now sit next to
   BL / BLB, the data transistors next to VDD / VSS; same 12 transistors and sizes;
   [schematic](../periph_ctrl/write_driver/write_driver.png)). With WE = 0, BL and BLB now see the
   same load whatever `DIN` is, which the PUF needs. `tb_write_driver` passes again (11/24), and the
   `DIN` coupling into a high-Z bitline fell from about 97 / 77 mV to about 3 / 6 mV peak to peak
   (`reports/periph_ctrl/README.md` section 9.2). Still to do:
   - this testbench at transistor level: `tran 3u` first (the PUF ends at 2.27 µs; do the PUF rows
     change?), then `tran 14u` (`AMS PASS`), then `memDump()` for a new `mem_dump.txt`.
3. **Layout**, including `puf_pulldown` (the two transistors mirror-symmetric).
4. **Alex's timing table after PEX** (BL, WL and CUTB wire capacitance).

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

In that run the PUF bits of the ideal model were random numbers. Since 11/22 `mem_arrays.v` gives
the nominal transistor-level pattern instead (rows 0–6, 8, 10–12 `ffff`, the others `0000`), so
the digital run now prints the same PUF rows and the same Y values as the transistor run below.
The whole-chip test (`tb/full_chip/ams/`) enrolls the PUF in the same run, so it works with
either model.

![Digital run, first 260 ns](waveform_digital.png)

What the first 260 ns show, which are the first PUF_EVAL commands:

- `CLK`: 5 ns period (200 MHz).
- `m_req_valid`: a one-clock request every 70 ns.
- `m_rsp_valid`: the response, about 57 ns after each request.
- `m_rdata<0>`: 0, 1, 1, which is bit 0 of PUF rows 0, 1, 2 (`3524`, `5e81`, `d609`).

### Transistor-level run

`I_ARR` uses the `mem_arrays` schematic, which contains every array and periphery cell at transistor
level. The 11/22 run (same netlist as the 0–6 µs run of 11/19) used:

- Alex's `weight_sram_array` (fixed widths, so no ADE design variables) and 16 `puf_pulldown`;
  11398 transistors.
- Accuracy liberal, saving only selected nets, `tran 14u`.

`mem_ams.log` (times in ps):

```
2270000 AMS PUF row 0: ffff
  ... rows 0-6, 8, 10-12: ffff; rows 7, 9, 13-31: 0000 ...
2270000 AMS PUF summary: 2 distinct row values of 32, 176 of 512 bits are 1
5290000 AMS Weight SRAM: 32 rows written and read back
6730000 AMS slot 0: Y = -29489 (matches direct sum)
  ... slots 1-6 ...
12890000 AMS slot 7: Y = 8210 (matches direct sum)
13770000 AMS DOMEM: 16 rows written and read back
13770000 AMS PASS: periph_ctrl with Weight SRAM, DAMEM, Group MUX, DOMEM
```

There is no `AMS ERROR` line, so every check passed:

- PUF on all 32 rows, with no X bits;
- reading row 7 after the PUF returns its PUF value;
- the two error paths (PF_LOCK, COMPUTE before a weight read) and their resets;
- 32 weight writes and 32 read-backs;
- 8 dot products: all 64 sets of 16 NAND bytes and all 8 results Y match the direct sum;
- 16 DOMEM writes and read-backs.

The Y values differ from the 15:18 digital log above (slot 0: −29489 here, −6109 there) because
the test data differed, not because of an error: until 11/22 the ideal `mem_arrays.v` drew 32
`$random` values for its PUF model, which shifted the driver's `$random` sequence. Since 11/22 both
versions give the same values.

![Transistor-level run (11/22), 0-14 µs](waveform_transistor.png)

The commands start at the same times as in the digital run, because periph_ctrl counts clocks. Read the
time axis with this sequence:

| Time (µs) | Commands |
|---|---|
| 0.04–2.27 | PUF_EVAL on rows 0–31 |
| 2.42–3.70 | 32 weight writes |
| 3.70–5.29 | 32 read-backs |
| 5.30–5.94 | 16 DAMEM writes (Weight SRAM idle) |
| 5.94–12.97 | 8 dot products: per bit plane, WS READ then DA COMPUTE; then 2 DOMEM writes each |
| 12.98–13.77 | 16 DOMEM read-backs, then `AMS PASS` |

| Signal | What the plot shows |
|---|---|
| `WS_WLB<31:0>` (WL), `WS_CUTB<31:0>` | One row at a time. Each CUTB goes low for 15 ns in its own PUF_EVAL and never after 2.27 µs: the per-row CUTB works |
| `WS_PREB`, `WS_SAE` | Precharge: a 5 ns low pulse in the PREP of every PUF_EVAL and read. SAE: a 10 ns pulse. Neither appears during writes |
| `WS_BL`, `WS_BLB<15:0>` | **Writes**: full swing, complementary. **Reads**: precharged to 1 V, then the cell discharges one side. **5.30–5.94 µs**: idle, drifting to about 0.4–0.6 V. **5.94 µs**: one PREP restores them. **5.94–12.89 µs**: the 64 reads of the dot products, drifting again during each slot's DOMEM writes. **After 12.89 µs**: idle and floating |
| `ws_sensed<15:0>` | Pulses while SAE is on; 0 otherwise (the sense amp resets). During the PUF it pulses only for the rows that read 1 (up to about 0.95 µs), matching the log |
| `DA_W<15:0>` (weight lines) | 0 while `W_VALID` = 0, then follows each read-back. Holds row 31 through the DAMEM writes |
| `DM_BLR`, `DM_BLBR<15:0>` | Float until 12.98 µs (`DM_BLR` near 0.8 V, `DM_BLBR` near 0.4 V). **12.98–13.77 µs**: the 16 port-B reads, precharged and then discharged on one side, full swing. Float again afterwards |

#### What the transistor run shows

1. **The control sequence reaches the transistors as designed.**
   - One WL and at most one CUTB at a time.
   - Precharge only in PREP; SAE only in SENSE and CAPTURE.
   - Write data on the bitlines only during writes.
2. **PUF: each row settles to a clean value, but the 16 bits of a row are always equal.**
   - The 16 cells of a row are identical and see the same WL, CUTB and pull-downs, and a nominal
     transient has no mismatch, so nothing can separate them. Real PUF bits need Monte Carlo, as in
     Alex's stage G.
   - Rows do differ: rows 0–6, 8 and 10–12 read `ffff`, rows 7, 9 and 13–31 read `0000`. With no
     randomness in the run, something systematic decides each row. Possible causes (guesses, not
     checked): what the bitlines held before each PF_EVAL, or the uneven load the write driver puts on
     BL and BLB (data transistor at the output until the 11/24 swap; the rerun will tell). Alex's cell alone gives `Qpuf` = 1 at every corner, so
     the periphery seems to be able to tip a cell.
   - In the 11/17 run, without the pull-downs, every row copied the previous read.

   So this testbench checks the PUF *sequence*, not its randomness.
3. **Bitlines float between commands**, because precharge is on only in a read's PREP clock. After 0.64 µs
   idle they were at about 0.4–0.6 V, and one 5 ns PREP still restored them. **Decided 11/24: keep
   it this way** (Weight SRAM and DOMEM; DAMEM's `da_pre` is Irene's). See the work log.
4. **The compute path and the DOMEM work at transistor level**: Weight SRAM read → `weight_lines` →
   DAMEM NAND → Group MUX → `ccu_in` gives the right bytes for all 8 bit planes of all 8 slots, and
   the DOMEM stores and returns all 16 rows.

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
   - 32 × 16 `fbc8t`: Alex's `weight_sram_array` when its pins match (from 11/19), otherwise 32 rows of
     `fbc8t` placed by `memBuild()`.
   - Each column has a precharge, a write driver, a sense amp and (from 11/19) a `puf_pulldown`.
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
| 09 Weight SRAM | 512 `fbc8t` × 8 = 4096 | 850 (814 + 16 `puf_pulldown` × 2 + 1 `wl_buffer` for `PEVAL`) | 4946 |
| 10 DAMEM | 256 `damem9t_cell` × 9 = 2304 | 324 | 2628 |
| Group MUX | 128 × 8 + 130 = 1154 | – | 1154 |
| 12 DOMEM | 256 `domem8t_cell` × 8 = 2048 | 622 | 2670 |
| **Total** | | | **11398** (11362 before the pull-downs) |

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
   DEFINE SJ_1388_final_project <Alex's path>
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
   | Variables (transistor level) | none since 11/19 (`fbc8t` has fixed widths); before that `wfbc` = 400n, `wpg` = 120n |
   | Outputs | digital: `CLK`, `m_req_valid`, `m_rsp_valid`, `m_rdata<0>`; inside `I_ARR`: Descend Read, then select the labelled nets |

3. Simulation → Netlist and Run. Save the setup with Session → Save State.

**Without the wrapper**, create the netlist, then run it by hand:
```tcsh
cd ~/simulation/tb_mem_ams/ams/config/netlist
sed -i "s|^.*/final_project_lib/|$HOME/CRN65GP/final_project_lib/|" textInputs
xrun -f irunArgs
```

### Check the result

Since 11/19 the driver writes every `AMS` line to **`mem_ams.log`** as well as to the simulator log.
The last line must be `AMS PASS`.

- **Where**: the folder xrun runs in, usually `~/simulation/tb_mem_ams/ams/config/netlist/`. Find it
  with `find ~/simulation/tb_mem_ams -name mem_ams.log`.
- **Another place**: add `+MEMLOG=<path>` to the xrun command line, for example
  `xrun -f irunArgs +MEMLOG=$HOME/CRN65GP/mem_ams.log`.
- **Early stops**: the file is flushed every 1 µs, so a run stopped early (`tran 6u`) still keeps its
  lines.
- **Contents**: every `AMS` line, all 32 PUF rows, and `AMS PUF summary: N distinct row values of 32,
  M of 512 bits are 1`.

The same lines are still in the simulator log:
`grep -n "AMS" ~/simulation/tb_mem_ams/ams/config/psf/irun.log`.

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
| `CUBSPA ... dynamicparam real wfbc = "** unset **"` | an older `fbc8t` that still uses design variables | set `wfbc` = 400n, `wpg` = 120n in ADE (not needed since 11/19) |
| `DB-270337 ... IL_1388_final_project` | library DEFINEd under another name | DEFINE it under the owner's name |
| `OSSHNL-366 ... bound to an invalid placed master 'SJ_1388_final_project/weight_sram_row16/symbol'` | Alex's array refers to his library as `SJ_1388_final_project`, but `cds.lib` DEFINEs `SJ_1388` | rename the DEFINE to `SJ_1388_final_project` (same path); current SKILL uses that name |
| `OSSHNL-360`, `VLOGNET-186` warnings | bus direction mix (`<0:127>` vs `<127:0>`), split buses | harmless; if ports fail, `hnlVerilogTermSyncUp = 'mergeAll` |

---

## Work log

### 2026-11-18 and 11-19

| Date | Step | Problem | Fix |
|---|---|---|---|
| 11/18 | Renamed the Cadence cells and the SKILL tools to `mem_*` | old names in the verilog views and config | `memBuild()` again, then saved the three verilog views (`netlist.oa` newer than `verilog.v`) |
| 11/18 | Alex's answers | — | `wfbc` / `wpg` final, per-row CUTB agreed, `puf_pulldown` spec (two identical `nch_mac` 480n / 60n) |
| 11/19 | Alex's Weight SRAM timing table (schematic level) | — | every Weight SRAM phase fits in 1 clock; `T_*` unchanged |
| 11/19 | Simulation log | `AMS` lines only in `irun.log` | `mem_ams_driver` also writes `mem_ams.log`, with all 32 PUF rows and a PUF summary |
| 11/19 | `puf_pulldown` | not drawn | new SKILL `memPufPulldown()` draws it (two identical `nch_mac` 480n / 60n, gate `PEVAL`); `memBuild()` adds 16. `puf_eval` is 1 only in PF_EVAL, so they are off in PF_HOLD. Weight SRAM only: the DOMEM has no PUF, and pull-downs there would only add load and leakage |
| 11/19 | New `mem_dump.txt` | — | Alex's array and `puf_pulldown` wired as intended; `fbc8t` now has fixed widths; 11398 transistors |
| 11/24 | Precharge while idle (Weight SRAM, DOMEM) | bitlines float between commands, drifting to about 0.4–0.6 V | **Keep floating**, no RTL change. With the WLs off a floating bitline cannot change a cell, and every read starts with PREP: one clock (5 ns) against 133 ps needed (Alex, worst corner). Keeping precharge on while idle would need it switched off before every write and PUF_EVAL (it would fight the write driver and `puf_pulldown`). Revisit only if PEX or the sense amp margin shows too much coupling before PREP; then first try a longer PREP (`T_WS_RD` / `T_DM_RD`) |
| 11/24 | Schematic changes before layout (from Alex's second timing table) | — | `write_driver`: enable transistors moved to the output (gates swapped, sizes unchanged); `cutb_driver`: size kept for the strongest drive (it also drives `PRE_B`); `write_driver` NMOS kept at 1u + 1u (≥ 300n is enough, revisit after PEX). `tb_write_driver` passes; `DIN` coupling into a high-Z bitline about 97 / 77 mV → 3 / 6 mV |
| 11/22 | Ideal `mem_arrays.v` | random PUF values; digital Y values differed from the transistor run | PUF = the nominal transistor pattern; digital run (Questa) now identical to the transistor log |
| 11/22 | Transistor-level run to 14 µs (`tran 14u`) | — | **`AMS PASS` at 13.77 µs**; PUF identical to the 0–6 µs run; all 8 dot products and DOMEM correct |
| 11/19 | Transistor-level rerun, 0–6 µs (`tran 6u`), Alex's array and 16 `puf_pulldown` | — | no errors; PUF rows `ffff` or `0000` (2 distinct values, 176 of 512 bits are 1); 32 writes and read-backs correct; `AMS PASS` needs `tran 14u` |
| 11/19 | `memPufPulldown()` | one-off generator could overwrite the finished cell | removed from `mem_ams_build.il`; `memBuild()` / `memCheck()` still use `puf_pulldown` |
| 11/19 | `memBuild()` picked Alex's `weight_sram_array` (pins matched) | netlist: `OSSHNL-366`, `SJ_1388_final_project/weight_sram_row16` not found | Alex's library is now `SJ_1388_final_project`: DEFINE renamed in `cds.lib`, SKILL setting `memAlex` changed; `memCheck()` now also walks the array's hierarchy |

### 2026-11-17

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
