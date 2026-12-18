# tb/full_chip/ams: whole-chip AMS testbench (tb_chip_ams)

The whole chip in one Virtuoso AMS run: the digital top in Verilog, the memories at transistor level, and a host that talks to the chip only through its 7 signal pins.

- Owner of the testbench and the digital top: Jiawei.
- Full steps: [reports/digital_ctrl/full_chip_sim.md](../../../reports/digital_ctrl/full_chip_sim.md). This page is the short version and lists the files.

Same layout as the memory testbench:

| | Memory only | Whole chip |
|---|---|---|
| Testbench files | `tb/periph_ctrl/ams/` | `tb/full_chip/ams/` (this folder) |
| Digital-only test of the same thing | `tb_mem_ams_digital.v` | `tb_chip_top.v` |
| Pure RTL tests (no AMS) | `tb/periph_ctrl/tb_periph_ctrl.v` | `tb/full_chip/tb_chip_real.v` (+ `gen_chip_real.py`, `data/`) |
| Package for UG | `scripts/periph_ctrl/pack_ams.sh` | `scripts/full_chip/pack_chip_ams.sh` |
| Results | `reports/tb_mem_ams/` | `reports/tb_chip_ams/` (once there are results) |

## What the run does

The host (`chip_host_driver.v`) runs these steps:

1. **Enrollment.** TEST_SCAN is held high through reset, then RD_PUF reads the 32 rows from the arrays in this run.
2. **Helper data.** The 64 helper words are computed from those rows and a fixed secret S.
3. **Boot.** The 64 LOAD_H words are sent, and the chip rebuilds its key from the PUF.
4. **Weights.** NONCE and TAG are written, then 32 ASCON-encrypted LOAD_W words are sent.
5. **Job.** One job runs, then the 8 output bytes are checked.

The last line of `chip_ams.log` is `AMS PASS` or `AMS FAIL`.

At 5 ns the whole run takes 148.85 µs. With `DO_ENROLL = 0` and the PUF rows copied into the driver, it takes 101.7 µs.

## Files

| File | What |
|---|---|
| `chip_host_driver.v` | The host. It is also the text of the `chip_host_driver` verilog view. Its test data block is written by `gen_chip_data.py`. |
| `digital_top_ams.v` | All digital RTL in one file, with sub-modules prefixed `dt_`, for the `digital_top` verilog view. It is generated: rerun `python3 scripts/digital_top/make_virtuoso_files.py` after any RTL change. |
| `tb_chip_top.v` | The same three parts, all digital (driver + `rtl/digital_top.v` + ideal `mem_arrays.v`). |
| `gen_chip_data.py` | Secret, encrypted weights, nonce, tag and job data for the driver. The key is KDF(S), so the data do not depend on the PUF bits. |

The arrays are Hans's cell `final_project_lib/mem_arrays`:
- `schematic` view: transistor level, built by `memBuild()` in `tb/periph_ctrl/ams`;
- `verilog` view: the ideal model `tb/periph_ctrl/ams/mem_arrays.v`.

## 1. Digital check first

From the repo root, with ModelSim or Questa, or `SIM=iverilog`:

```sh
sh scripts/digital_ctrl/sim_all.sh
```

The `chip_top` line must say `PASS: whole chip, PUF key, ASCON weights, one job` (287 frames). Checked in Questa FSE on 2026-11-24 after the files moved here.

## 2. Virtuoso AMS on UG

1. Pack the files and copy them to UG:
   ```sh
   sh scripts/full_chip/pack_chip_ams.sh
   scp ../chip_ams.tar.gz <utorid>@ug250.eecg.utoronto.ca:~/CRN65GP/
   ```
   On UG, unpack with `tar xzf`.
2. Build the cells by hand: `full_chip_sim.md` §3.3–3.6.
   - Make the two verilog views with File → New → Cell View, and paste in `digital_top_ams.v` and `chip_host_driver.v`.
   - Build `cim_core`, `tb_chip_ams` and the config.
   - If `mem_arrays.v` changed, paste it into the `mem_arrays` verilog view and save once.
3. Run the ideal arrays first: `I_ARR` = `verilog`, tran 150u. This takes minutes and must end with `AMS PASS`.
4. Then run the transistor level: `I_ARR` = `schematic`, Accuracy liberal, tran 150u.
   - Plan for an overnight run. The 14 µs `tb_mem_ams` run took 2–6 h.

## 3. Log and text dump

**`chip_ams.log`** is in the folder xrun runs in, usually `~/simulation/tb_chip_ams/ams/config/netlist/`. If it is not there, run `find ~/simulation/tb_chip_ams -name chip_ams.log`.

**`chip_dump.txt`** lists the whole `tb_chip_ams` as text. It is read-only, and you can make it any time after the cells exist:
- the config bindings;
- every net;
- the pins of `mem_arrays` inside and outside `cim_core`;
- every cell down to the transistor sizes. The insides of TSMC standard cells are left out, so it can go to the repo.

```
load("~/CRN65GP/chip_ams/mem_dump.il")
memDump("chip_dump.txt" "tb_chip_ams" "<library of tb_chip_ams>")
```

Copy both files to `reports/tb_chip_ams/`:

```powershell
scp <utorid>@ug250.eecg.utoronto.ca:~/simulation/tb_chip_ams/ams/config/netlist/chip_ams.log .
scp <utorid>@ug250.eecg.utoronto.ca:~/CRN65GP/chip_dump.txt .
```

`*.log` is in `.gitignore`, so add `chip_ams.log` with `git add -f`. Do not commit the full xrun log, `psf/` or `xcelium.d/`.
