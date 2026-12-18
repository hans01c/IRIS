# tb_mem_ams: the whole memory in Virtuoso AMS

[← IRIS overview](../../README.md) · [All reports](../README.md)

Owner: Kuan-Yu Chang. Built and run on UG from 2026-11-17. Last updated: 2026-11-25.

中文版：[README.zh.md](README.zh.md) (it may lag behind this page).

`tb_mem_ams` simulates B08 together with every memory it drives, in one Virtuoso AMS run. The control
is the real `periph_ctrl` RTL. The memories and all the B08 custom periphery are at transistor level.
This page explains what the testbench contains, how it runs, how to run it yourself, and what the runs
have shown.

> **Status (11/25).**
>
> - **Transistor-level run (11/22): `AMS PASS` at 13.77 µs.** The PUF, the Weight SRAM, all 8 dot
>   products and the DOMEM are correct.
> - The digital run (ideal arrays) gives the same log in seconds.
> - **Still open:** rerun with the 11/24 `write_driver` (stacks swapped). After that: layout, PEX and
>   a post-layout run.
>
> This testbench checks the PUF *sequence*, not its randomness: a nominal transient has no mismatch
> (section 5.3). The figures in `fig/` are design drafts, not verified circuits.

**Contents**

1. [What this testbench does](#1-what-this-testbench-does)
2. [Structure](#2-structure): parts, digital and analog, the cells
3. [Operation](#3-operation): the test sequence, the commands, the checks
4. [How to run it](#4-how-to-run-it)
5. [Results](#5-results)
6. [Troubleshooting](#6-troubleshooting)
7. [Open items and work log](#7-open-items-and-work-log)
8. [Files](#8-files)

---

## 1. What this testbench does

![B08 memory part: stimulus, periph_ctrl, buffers, arrays](fig/mem_system.png)

| Side | What | Simulated by |
|---|---|---|
| **Digital** | `periph_ctrl` (B08 RTL, `rtl/periph_ctrl.v`) and `mem_ams_driver`, a stimulus that plays block 07 and the CCU | Xcelium (Verilog) |
| **Analog** | `mem_arrays`: the 09 Weight SRAM, the 10 DAMEM with the Group MUX, the 12 DOMEM, and all the B08 custom periphery around them | Spectre (transistors) |

Why one run with everything in it:

- It is the first place where the RTL phase sequence drives real transistors. It shows whether a
  wordline, a precharge or a sense pulse arrives where and when the RTL intends.
- The whole data path is exercised: Weight SRAM read → weight lines → DAMEM AND → Group MUX NAND →
  `ccu_in` → the CCU sum → DOMEM write and read.
- The checks come from what the stimulus wrote. So the same testbench works with ideal Verilog arrays
  (seconds) and with transistors (hours), and the two logs can be compared line by line.

---

## 2. Structure

### 2.1 Parts

1. **Stimulus (07 and CCU)**:
   - Sends one command at a time to `periph_ctrl` and checks every response.
   - Sends the write data `m_wdata` straight to all 48 write drivers; it does not pass through
     `periph_ctrl`.
2. **`periph_ctrl`**:
   - Turns each command into phases, one clock each for now.
   - Registers one bit per kind of control (`CTRL_Q`) and ANDs it with the target and the decode of
     the held address.
   - Keeps what comes back in two registers: `W_HOLD` (a WS READ, used as the weight vector) and
     `RET_HOLD` (PUF bits, NAND bytes or DOMEM data).
3. **Every control crosses into the analog side** through a connect module, then a B08 buffer:
   - Wordlines go through `wl_buffer` (2 inverters).
   - CUTB and `PRE_B` go through the inverting `cutb_driver` (3 inverters).
   - WE, SAE and PEVAL go through one `wl_buffer` each.
4. **09 Weight SRAM**:
   - 32 × 16 `fbc8t`: Alex's `weight_sram_array` when its pins match (from 11/19); otherwise 32 rows
     of `fbc8t` placed by `memBuild()`.
   - Each column has a precharge, a write driver, a sense amp and (from 11/19) a `puf_pulldown`.
   - `ws_sensed` goes back to `W_HOLD`.
5. **10 DAMEM + Group MUX**:
   - `W_HOLD` drives one weight line per DAMEM row, and each cell gives Q AND weight.
   - The Group MUX picks 8 of the 16 columns and inverts them, giving 128 NAND bits (`ccu_in`) that go
     to `RET_HOLD`.
   - There is no clock in this path.
6. **12 DOMEM**: port A writes; port B reads (precharge + sense amps); `dm_sensed` goes to `RET_HOLD`.
7. **Not used inside the schematic**: `CLK`, `da_pre`, `da_eval` (pins only).

| Part | Cells | B08 periphery | Total transistors |
|---|---|---|---|
| 09 Weight SRAM | 512 `fbc8t` × 8 = 4,096 | 850 (814 + 16 `puf_pulldown` × 2 + 1 `wl_buffer` for `PEVAL`) | 4,946 |
| 10 DAMEM | 256 `damem9t_cell` × 9 = 2,304 | 324 | 2,628 |
| Group MUX | 128 × 8 + 130 = 1,154 | – | 1,154 |
| 12 DOMEM | 256 `domem8t_cell` × 8 = 2,048 | 622 | 2,670 |
| **Total** | | | **11,398** (11,362 before the pull-downs) |

### 2.2 Digital and analog in one run

AMS runs Xcelium (Verilog) and Spectre (transistors) together. The config view picks, per instance,
a `verilog` view (digital) or a `schematic` view (analog). Where a net joins the two, AMS inserts a
*connect module* that converts between logic and voltage:

- **Logic → voltage**: every `periph_ctrl` output, and `m_wdata`.
- **Voltage → logic**: `ws_sensed`, `ccu_in`, `dm_sensed`. These become 0, 1, or X between the
  thresholds.

The Connect Rules supply must be **1 V**. With the 1.8 V default, every logic 1 would be 1.8 V.

The instance `I_ARR` is the switch between the two runs: its `verilog` view (`mem_arrays.v`, ideal
arrays) or its `schematic` view (transistors).

### 2.3 The cells

![Cells with transistor sizes](fig/mem_cells.png)

Checked by reading `mem_dump.txt`:

- **Polarity is consistent.** The write driver gives BL = DIN, every cell connects BL to its Q side,
  and the sense amp gives DOUT = 1 when BL > BLB. So a read returns what was written.
- **Bit order matches the stimulus.** DAMEM row k drives `dout<16k+15:16k>`, and
  `ccu_in<8k+p>` = NOT `dout<16k + 8·grp_sel + p>`.
- **DOMEM instance names are not in row order** (for example, `I11` is row 9), but every row and
  column is connected correctly.
- **The sense amp never pulls a bitline.** Its BL / BLB inputs only drive gates.
- **Both `fbc8t` widths set its read speed.** The read current flows through two NMOS in series,
  access (`wpg`) and feedback cut (`wfbc`), then the 300n pull-down.
- **Reversed bus names connect correctly.** `<0:127>` and `<127:0>` join by bit name; this is the
  harmless `OSSHNL-360` warning.

---

## 3. Operation

### 3.1 The test sequence

![tb_mem_ams test sequence](fig/mem_timeline.png)

| Time (µs) | Step |
|---|---|
| 0.04–2.27 | PUF_EVAL on all 32 rows (first, because of `PF_LOCK`) |
| 2.28–2.42 | Read row 7 (must equal its PUF bits); two error commands, each followed by a reset |
| 2.42–3.70 | 32 weight rows written as bit planes |
| 3.70–5.29 | 32 rows read back and compared |
| 5.30–5.94 | 16 DAMEM rows written |
| 5.94–12.97 | 8 dot products: per bit plane, WS READ then DA COMPUTE; then 2 DOMEM writes each |
| 12.98–13.77 | 16 DOMEM rows read back, then `AMS PASS` |

`periph_ctrl` counts clocks, so every command starts at the same time in the digital and the
transistor-level run.

### 3.2 The commands

| Command | target, op | addr | What happens | `m_rdata` |
|---|---|---|---|---|
| WS READ | 00, 00 | row 0–31 | Read 16 bits; they also become the weight lines | `W_HOLD` |
| WS WRITE | 00, 01 | row 0–31 | Write `m_wdata` | 0 |
| WS PUF_EVAL | 00, 11 | row 0–31 | Cut the row's feedback, wipe, rejoin, read. Only before any other command (`PF_LOCK`) | PUF bits |
| DA WRITE | 01, 01 | row 0–15 | Write `{A1[k], A0[k]}` | 0 |
| DA COMPUTE | 01, 10 | group 0 / 1 | 16 NAND bytes; error if there was no WS READ since the last weight write | `ccu_in` |
| DM WRITE | 10, 01 | row 0–15 | Write through port A | 0 |
| DM READ | 10, 00 | row 0–15 | Read through port B | DOMEM bits |

Any other command returns an error response, and `periph_ctrl` then stays in HALT until reset. The
full description of `periph_ctrl` is in `reports/periph_ctrl/README.md`.

![periph_ctrl phases](fig/mem_phases.png)

- **READ** takes 40 ns: precharge in PREP; GAP keeps precharge and WL apart; WL on for 3 clocks and
  SAE for 2; the result is sampled at the end of CAPTURE, while SAE is still on.
- **WRITE** takes 30 ns. The data is on the bitlines one clock before and one clock after the WL
  pulse.
- **PUF_EVAL** takes 60 ns. CUTB is low for 3 clocks around a 1-clock WL, then a normal read follows.
- **COMPUTE** takes 40 ns. It only waits and samples `ccu_in`, because the DAMEM and the Group MUX are
  static logic.

All phase lengths are parameters (`T_*`). They stay at 1 clock until the custom circuits are
characterized. `T_WS_PF` must not change after PUF enrollment.

### 3.3 The checks

For each dot product, the stimulus acts as the CCU. It sums the NAND bytes,
S_q = 4080 − Σ A_k·w_k,q, runs ACC = S_7, then ACC = 2·ACC − S_q, and gets Y = ACC − 4080. Y must
equal the direct sum, which is the same arithmetic as `mac()` in `docs/cim-chip-guide/site/model.js`.

Every expected value comes from what the stimulus wrote, so the same checks work for ideal and
transistor arrays. PUF bits cannot be predicted, so for those it only checks that they are not X and
that they read back the same later.

Every failed check prints an `AMS ERROR` line. The last line is `AMS PASS` or `AMS FAIL`.

---

## 4. How to run it

### 4.1 One-time setup on UG

1. **Startup alias** in `~/.cshrc` (one line; the file must end with a newline). Open a new terminal
   and type `ams1388`; the `LD_PRELOAD ... ignored` lines are expected.
   ```
   alias ams1388 'source /CMC/tools/CSHRCs/Cadence.IC617; source /CMC/tools/CSHRCs/Cadence.XCELIUM; setenv LD_PRELOAD /usr/lib/x86_64-linux-gnu/libstdc++.so.6; setenv PATH ${HOME}/bin:${PATH}; cd ~/CRN65GP; startCds -t ic6-crn65gp'
   ```
2. **Make ADE's `irun` run Xcelium's `xrun`.** On UG, `irun` is Incisive 15.20, which fails with a GCC
   mismatch. Create `~/bin/irun` with gedit and run `chmod +x ~/bin/irun`. `which irun` must then
   show `~/bin/irun`.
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

### 4.2 Build the testbench (again after any RTL or stimulus change)

1. **Pack and copy.** On Windows, run `sh scripts/periph_ctrl/pack_ams.sh`; it writes
   `mem_ams.tar.gz` in the folder that contains the repo. Copy it with
   `scp mem_ams.tar.gz <utorid>@ug250.eecg.utoronto.ca:~/CRN65GP/`, then on UG run
   `cd ~/CRN65GP && tar xzf mem_ams.tar.gz`.
2. **Build.** In CIW, run these; both must end with `0 error(s)`:
   ```
   load("~/CRN65GP/mem_ams/mem_ams_build.il")
   memCheck()
   memBuild("~/CRN65GP/mem_ams")
   ```
3. **Verilog views** (`periph_ctrl`, `mem_ams_driver`, `mem_arrays`):
   - The first time, create each with File → New → Cell View (view `verilog`, type **Verilog**),
     paste the matching `.v`, and save.
   - After every later `memBuild()`, open each one and save it once.

Scripts and a step-by-step setup (in Chinese) are in `tb/periph_ctrl/ams/`.

### 4.3 Run

1. Open `final_project_lib/tb_mem_ams/config`. In the Hierarchy Editor, set `I_ARR` to the view you
   want (Set Instance View), then save:
   - **`verilog`** for the digital run;
   - **`schematic`** for the transistor-level run.
2. ADE L settings:

   | Setting | Value |
   |---|---|
   | Simulator / design view | `ams` / `config` |
   | Netlister and Run Options | OSS-based netlister with irun (runs `xrun` through `~/bin/irun`) |
   | Connect Rules | supply **1** |
   | tran | **14u** (transistor level: 6u first, Accuracy liberal) |
   | Variables (transistor level) | None since 11/19 (`fbc8t` has fixed widths); before that `wfbc` = 400n, `wpg` = 120n |
   | Outputs | Digital: `CLK`, `m_req_valid`, `m_rsp_valid`, `m_rdata<0>`; inside `I_ARR`: Descend Read, then select the labelled nets |

3. Simulation → Netlist and Run. Save the setup with Session → Save State.

**Without the wrapper**, create the netlist, then run it by hand:

```tcsh
cd ~/simulation/tb_mem_ams/ams/config/netlist
sed -i "s|^.*/final_project_lib/|$HOME/CRN65GP/final_project_lib/|" textInputs
xrun -f irunArgs
```

**Without Virtuoso**, the same testbench runs as plain Verilog. Expect `AMS PASS` at 13770000.

```
vlog rtl/periph_ctrl.v tb/periph_ctrl/ams/mem_ams_driver.v tb/periph_ctrl/ams/mem_arrays.v tb/periph_ctrl/ams/tb_mem_ams_digital.v
vsim -c tb_mem_ams_digital -do "run -all; quit"
```

### 4.4 Check the result

Since 11/19, the driver writes every `AMS` line to **`mem_ams.log`** as well as to the simulator log.
The last line must be `AMS PASS`.

- **Where**: the folder xrun runs in, usually `~/simulation/tb_mem_ams/ams/config/netlist/`. Find it
  with `find ~/simulation/tb_mem_ams -name mem_ams.log`.
- **Another place**: add `+MEMLOG=<path>` to the xrun command line, for example
  `xrun -f irunArgs +MEMLOG=$HOME/CRN65GP/mem_ams.log`.
- **Early stops**: the file is flushed every 1 µs, so a run stopped early (`tran 6u`) still keeps
  its lines.
- **Contents**: every `AMS` line, all 32 PUF rows, and
  `AMS PUF summary: N distinct row values of 32, M of 512 bits are 1`.

The same lines are also in the simulator log:
`grep -n "AMS" ~/simulation/tb_mem_ams/ams/config/psf/irun.log`.

### 4.5 Keep a text record

- **`memDump()`** (`tb/periph_ctrl/ams/mem_dump.il`, step 7 of its README) writes `mem_dump.txt`, a
  readable list of every pin, connection and transistor size. It skips the insides of TSMC standard
  cells, which are TSMC IP.
- **The AMS netlist** records the exact view of every instance and the ADE variables
  (`cds_globals.vams`). Keep it outside the repo, because it contains PDK paths:
  ```tcsh
  cd ~/simulation/tb_mem_ams/ams/config
  tar czf ~/CRN65GP/tb_mem_ams_netlist.tar.gz --exclude=xcelium.d --exclude=INCA_libs netlist psf/irun.log
  ```

---

## 5. Results

| Run | `I_ARR` | Result |
|---|---|---|
| Digital (11/17) | Ideal Verilog arrays (`mem_arrays.v`) | **`AMS PASS` at 13.77 µs**, same values as Questa (4.4 s) |
| Transistor level (11/17) | Schematic: 32 rows of `fbc8t`, no PUF pull-downs, 11,362 transistors, `wfbc` = 400n, `wpg` = 120n | Run finished; the `AMS` log lines were not recorded |
| Transistor level (11/19, 0–6 µs) | Alex's `weight_sram_array` + 16 `puf_pulldown`, 11,398 transistors | No errors up to 6 µs |
| **Transistor level (11/22, 0–14 µs)** | Same as 11/19 | **`AMS PASS` at 13.77 µs**: PUF, Weight SRAM, all 8 dot products and DOMEM correct |

### 5.1 Digital run (ideal arrays)

Only the 1 V source is analog. The run checks the stimulus, the RTL and the AMS setup in seconds.
Log of the 11/17 15:18 run (times in ps):

```
2270000 AMS PUF rows 0-3: 3524 5e81 d609 5663
5290000 AMS Weight SRAM: 32 rows written and read back
6730000 AMS slot 0: Y = -6109 (matches direct sum)
  ... slots 1-6 ...
12890000 AMS slot 7: Y = 29166 (matches direct sum)
13770000 AMS DOMEM: 16 rows written and read back
13770000 AMS PASS: periph_ctrl with Weight SRAM, DAMEM, Group MUX, DOMEM
```

In that run, the PUF bits of the ideal model were random numbers. Since 11/22, `mem_arrays.v` gives
the nominal transistor-level pattern instead (rows 0–6, 8, 10–12 `ffff`, the others `0000`). So the
digital run now prints the same PUF rows and the same Y values as the transistor run below. The
whole-chip test (`tb/full_chip/ams/`) enrolls the PUF in the same run, so it works with either model.

![Digital run, first 260 ns](waveform_digital.png)

The first 260 ns are the first PUF_EVAL commands:

- `CLK`: 5 ns period (200 MHz).
- `m_req_valid`: a one-clock request every 70 ns.
- `m_rsp_valid`: the response, about 57 ns after each request.
- `m_rdata<0>`: 0, 1, 1, which is bit 0 of PUF rows 0, 1, 2 (`3524`, `5e81`, `d609`).

### 5.2 Transistor-level run (11/22)

`I_ARR` uses the `mem_arrays` schematic, with Alex's `weight_sram_array` (fixed widths, so no ADE
design variables) and 16 `puf_pulldown`: 11,398 transistors. Accuracy liberal, only selected nets
saved, `tran 14u`.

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

The Y values differ from the 11/17 digital log (slot 0: −29489 here, −6109 there) because the test
data differed, not because of an error. Until 11/22, the ideal `mem_arrays.v` drew 32 `$random`
values for its PUF model, which shifted the driver's `$random` sequence. Since 11/22, both versions
give the same values.

![Transistor-level run (11/22), 0-14 µs](waveform_transistor.png)

Read the time axis with the sequence in section 3.1.

| Signal | What the plot shows |
|---|---|
| `WS_WLB<31:0>` (WL), `WS_CUTB<31:0>` | One row at a time. Each CUTB goes low for 15 ns in its own PUF_EVAL, and never after 2.27 µs: the per-row CUTB works |
| `WS_PREB`, `WS_SAE` | Precharge: a 5 ns low pulse in the PREP of every PUF_EVAL and read. SAE: a 10 ns pulse. Neither appears during writes |
| `WS_BL`, `WS_BLB<15:0>` | **Writes**: full swing, complementary. **Reads**: precharged to 1 V, then the cell discharges one side. **5.30–5.94 µs**: idle, drifting to about 0.4–0.6 V. **5.94 µs**: one PREP restores them. **5.94–12.89 µs**: the 64 reads of the dot products, drifting again during each slot's DOMEM writes. **After 12.89 µs**: idle and floating |
| `ws_sensed<15:0>` | Pulses while SAE is on; 0 otherwise (the sense amp resets). During the PUF it pulses only for the rows that read 1 (up to about 0.95 µs), matching the log |
| `DA_W<15:0>` (weight lines) | 0 while `W_VALID` = 0, then follows each read-back. Holds row 31 through the DAMEM writes |
| `DM_BLR`, `DM_BLBR<15:0>` | Float until 12.98 µs (`DM_BLR` near 0.8 V, `DM_BLBR` near 0.4 V). **12.98–13.77 µs**: the 16 port-B reads, precharged and then discharged on one side, full swing. Float again afterwards |

### 5.3 What the transistor run shows

1. **The control sequence reaches the transistors as designed.** One WL and at most one CUTB at a
   time; precharge only in PREP; SAE only in SENSE and CAPTURE; write data on the bitlines only during
   writes.
2. **The compute path and the DOMEM work at transistor level.** Weight SRAM read → `weight_lines` →
   DAMEM AND → Group MUX → `ccu_in` gives the right bytes for all 8 bit planes of all 8 slots, and
   the DOMEM stores and returns all 16 rows.
3. **PUF: each row settles to a clean value, but the 16 bits of a row are always equal.**
   - The 16 cells of a row are identical and see the same WL, CUTB and pull-downs, and a nominal
     transient has no mismatch, so nothing can separate them. Real PUF bits need Monte Carlo, as in
     Alex's stage G.
   - Rows do differ: rows 0–6, 8 and 10–12 read `ffff`, and rows 7, 9 and 13–31 read `0000`. With no
     randomness in the run, something systematic decides each row. Possible causes (guesses, not
     checked): what the bitlines held before each PF_EVAL, or the uneven load the write driver put on
     BL and BLB before the 11/24 swap (the rerun will tell). Alex's cell alone gives `Qpuf` = 1 at
     every corner, so the periphery seems able to tip a cell.
   - In the 11/17 run, without the pull-downs, every row copied the previous read.
4. **Bitlines float between commands**, because the precharge is on only in a read's PREP clock.
   After 0.64 µs idle they were at about 0.4–0.6 V, and one 5 ns PREP still restored them. **Decided
   11/24: keep it this way** (Weight SRAM and DOMEM; DAMEM's `da_pre` is Irene's). The reasoning is
   in the work log.

---

## 6. Troubleshooting

| Message | Cause | Fix |
|---|---|---|
| `schPinListToSymbol is not available` | Schematic-editor SKILL not loaded | The current `mem_ams_build.il` loads it itself |
| `Net "WS_BL<15:0>" shorted to net "WS_BLB<15:0>"` | Wire stubs drawn the wrong way (old SKILL) | Current SKILL |
| `Connect rules are not found in your AMS installation` | `connect_lib` missing from `cds.lib` | Add the `SOFTINCLUDE` line, then File → Refresh |
| `OSSHNL-381: Missing or corrupt .oa file ... verilog` | Verilog view made by copying files | Recreate it with File → New → Cell View (type Verilog) |
| `VACOMP-2353: GCC version mismatch` | `irun` is Incisive 15.20 on UG | `~/bin/irun` wrapper |
| `FILEMIS: Cannot find /final_project_lib/...` | Manual `xrun` without ADE's variables | Fix `textInputs` (the `sed` in 4.3) |
| `CUBSPA ... dynamicparam real wfbc = "** unset **"` | An older `fbc8t` that still uses design variables | Set `wfbc` = 400n, `wpg` = 120n in ADE (not needed since 11/19) |
| `DB-270337 ... IL_1388_final_project` | Library DEFINEd under another name | DEFINE it under the owner's name |
| `OSSHNL-366 ... bound to an invalid placed master 'SJ_1388_final_project/weight_sram_row16/symbol'` | Alex's array refers to his library as `SJ_1388_final_project`, but `cds.lib` DEFINEs `SJ_1388` | Rename the DEFINE to `SJ_1388_final_project` (same path); the current SKILL uses that name |
| `OSSHNL-360`, `VLOGNET-186` warnings | Bus direction mix (`<0:127>` vs `<127:0>`), split buses | Harmless; if ports fail, set `hnlVerilogTermSyncUp = 'mergeAll` |

---

## 7. Open items and work log

### Open items

1. **Rerun with the new `write_driver`** (stacks swapped on 11/24: the enable transistors now sit
   next to BL / BLB; same 12 transistors and sizes;
   [schematic](../periph_ctrl/write_driver/write_driver.png)). With WE = 0, BL and BLB now see the
   same load whatever `DIN` is, which the PUF needs. `tb_write_driver` passes again. Order:
   `tran 3u` first (the PUF ends at 2.27 µs: do the PUF rows change?), then `tran 14u`
   (`AMS PASS`), then `memDump()` for a new `mem_dump.txt`.
2. **Check the pull-downs in the waveform**: zoom into one PF_EVAL and confirm that `WS_BL` and
   `WS_BLB` both reach 0.
3. **Layout**, including `puf_pulldown` (the two transistors mirror-symmetric), then a post-layout
   run with the extracted `mem_arrays`.
4. **Alex's timing table after PEX** (BL, WL and CUTB wire capacitance).

### Work log

| Date | Step | Problem | Fix or result |
|---|---|---|---|
| 11/24 | Precharge while idle (Weight SRAM, DOMEM) | Bitlines float between commands, drifting to about 0.4–0.6 V | **Keep floating**, no RTL change. With the WLs off, a floating bitline cannot change a cell, and every read starts with PREP: one clock (5 ns) against 133 ps needed (Alex, worst corner). Keeping precharge on while idle would need it switched off before every write and PUF_EVAL (it would fight the write driver and `puf_pulldown`). Revisit only if PEX or the sense amp margin shows too much coupling before PREP; then first try a longer PREP (`T_WS_RD` / `T_DM_RD`) |
| 11/24 | Schematic changes before layout (from Alex's second timing table) | — | `write_driver`: enable transistors moved to the output (gates swapped, sizes unchanged); `cutb_driver`: size kept for the strongest drive (it also drives `PRE_B`); `write_driver` NMOS kept at 1u + 1u (≥ 300n is enough, revisit after PEX). `tb_write_driver` passes; `DIN` coupling into a high-Z bitline about 97 / 77 mV → 3 / 6 mV |
| 11/22 | Ideal `mem_arrays.v` | Random PUF values; digital Y values differed from the transistor run | PUF = the nominal transistor pattern; the digital run (Questa) is now identical to the transistor log |
| 11/22 | Transistor-level run to 14 µs (`tran 14u`) | — | **`AMS PASS` at 13.77 µs**; PUF identical to the 0–6 µs run; all 8 dot products and DOMEM correct |
| 11/19 | Transistor-level rerun, 0–6 µs (`tran 6u`), Alex's array and 16 `puf_pulldown` | — | No errors; PUF rows `ffff` or `0000` (2 distinct values, 176 of 512 bits are 1); 32 writes and read-backs correct; `AMS PASS` needs `tran 14u` |
| 11/19 | `memBuild()` picked Alex's `weight_sram_array` (pins matched) | Netlist: `OSSHNL-366`, `SJ_1388_final_project/weight_sram_row16` not found | Alex's library is now `SJ_1388_final_project`: DEFINE renamed in `cds.lib`, SKILL setting `memAlex` changed; `memCheck()` now also walks the array's hierarchy |
| 11/19 | `puf_pulldown` | Not drawn | New SKILL `memPufPulldown()` drew it (two identical `nch_mac` 480n / 60n, gate `PEVAL`); `memBuild()` adds 16. `puf_eval` is 1 only in PF_EVAL, so they are off in PF_HOLD. Weight SRAM only |
| 11/19 | `memPufPulldown()` | A one-off generator could overwrite the finished cell | Removed from `mem_ams_build.il`; `memBuild()` / `memCheck()` still use `puf_pulldown` |
| 11/19 | Simulation log | `AMS` lines only in `irun.log` | `mem_ams_driver` also writes `mem_ams.log`, with all 32 PUF rows and a PUF summary |
| 11/19 | New `mem_dump.txt` | — | Alex's array and `puf_pulldown` wired as intended; `fbc8t` now has fixed widths; 11,398 transistors |
| 11/19 | Alex's Weight SRAM timing table (schematic level) | — | Every Weight SRAM phase fits in 1 clock; `T_*` unchanged |
| 11/18 | Alex's answers | — | `wfbc` / `wpg` final, per-row CUTB agreed, `puf_pulldown` spec (two identical `nch_mac` 480n / 60n) |
| 11/18 | Renamed the Cadence cells and the SKILL tools to `mem_*` (table in section 8) | Old names in the verilog views and the config | `memBuild()` again, then saved the three verilog views (`netlist.oa` newer than `verilog.v`) |
| 11/17 evening | Documentation | — | `memDump()` text dump; three figures drawn from it; this report |
| 11/17 evening | **Transistor level, full run** | — | Finished (log lines not recorded) |
| 11/17 19:09 | **Transistor level, 0–6 µs** | — | Runs; PUF bits all equal; bitlines float while idle |
| 11/17 17:29 | Transistor level | `CUBSPA`: `wfbc`, `wpg` unset | Set in ADE: 400n, 120n |
| 11/17 ~15:30 | Repo | — | Merged `origin/main` into `hans` (`f709b46`) |
| 11/17 15:18 | **Digital run** | — | **`AMS PASS` at 13.77 µs** |
| 11/17 ~15:15 | Manual `xrun -f irunArgs` | `FILEMIS` | Full paths in `textInputs` |
| 11/17 ~15:00 | Run | `VACOMP-2353` GCC mismatch | `irun` is Incisive 15.20; run with `xrun` |
| 11/17 ~14:50 | Netlist | `OSSHNL-381` on verilog views | Recreated the three views with File → New → Cell View |
| 11/17 ~14:40 | Startup alias | `.cshrc` without a final newline gave `endifalias` | Split with `sed`; `ams1388` works |
| 11/17 ~14:35 | Netlist | Connect rules not found | `SOFTINCLUDE connect_lib/cds.lib` in `cds.lib` |
| 11/17 ~14:25 | ADE setup | Connect Rules supply 1.8 V | Set to 1 V |
| 11/17 ~14:20 | `memBuild()` | — | `build done, 0 error(s)` |
| 11/17 ~14:10 | `memBuild()` | Shorts `WS_BL`↔`WS_BLB`, `DM_BLR`↔`DM_BLBR`; `freed object` | Pin side judged from the symbol's `instance` box; straight wires; stale cellviews purged |
| 11/17 ~14:00 | `memCheck()` | `schPinListToSymbol is not available` | SKILL opens a schematic first; falls back to a plain symbol |
| 11/17 ~13:50 | Read Alex's Weight SRAM / PUF update | — | `T_WS_PF = 16'h1111` stays and is fixed after enrollment; reply drafted |

---

## 8. Files

| File | What it is |
|---|---|
| `fig/mem_system.png` | What is connected to what: stimulus, `periph_ctrl`, buffers, arrays |
| `fig/mem_phases.png` | What each command does, clock by clock |
| `fig/mem_cells.png` | Every cell type at transistor level, with sizes |
| `fig/mem_timeline.png` | The test sequence, and one slot in detail |
| `fig/render.cjs` | Draws the figures (`node render.cjs`, needs `sharp`; `node render.cjs mem_timeline` draws one) |
| `waveform_digital.png`, `waveform_transistor.png` | Screenshots of the digital run and of the 11/22 transistor-level run |
| `mem_ams.log` | `AMS` lines of the 11/22 transistor-level run (0–14 µs) |
| `mem_dump.txt` | Text dump of the whole testbench: pins, connections, transistor sizes (TSMC standard-cell insides removed) |
| `tb/periph_ctrl/ams/` | Scripts, SKILL and Verilog of the testbench, with a step-by-step setup (in Chinese) |
| `rtl/periph_ctrl.v` | The B08 RTL under test |

**Names changed on 2026-11-18.** The Cadence cells and the SKILL tools were renamed; `periph_ctrl`
kept its name. `mem_dump.txt` uses the new names. Screenshots taken before 11/18 (such as
`waveform_digital.png`) still show the old names.

| Old name | New name |
|---|---|
| `tb_b08_ams` | `tb_mem_ams` |
| `b08_arrays` | `mem_arrays` |
| `b08_ams_stim` | `mem_ams_driver` |
| `b08_ams_build.il`, `b08_dump.il` | `mem_ams_build.il`, `mem_dump.il` |
| `b08Check()`, `b08Build()`, `b08Dump()`, `b08Spec()` | `memCheck()`, `memBuild()`, `memDump()`, `memSpec()` |
| `b08_ams.tar.gz` | `mem_ams.tar.gz` |

On 11/19, Alex's library became `SJ_1388_final_project` (it was `SJ_1388`); `cds.lib` must DEFINE it
under that name.
