# reports/lint/

[← reports](../README.md)

RTL lint of the IRIS chip: what was checked, the result, and why each remaining warning is safe.
Script and waivers: [scripts/lint/](../../scripts/lint/). Checked 2026-12-19 on `weight_sram_puf`
(RTL identical to `main`), Verilator 5.020.

## What lint checks

Lint is a static check of the Verilog source, before synthesis and without a testbench. It looks
for code that is legal Verilog but can make the synthesized hardware differ from what the designer
meant or from what RTL simulation shows. Typical rules:

| Rule family | Example | Hardware consequence if missed |
|---|---|---|
| Latch inference | `always @*` with an `if` and no `else` | an unintended level-sensitive latch; hard to time |
| Width mismatch | 5-bit result into a 4-bit register | the top bit is silently cut (counter wraps early) |
| Multiple drivers | two `always` blocks write one signal | contention between two outputs |
| Blocking `=` in a clocked block | `q = d` in `always @(posedge CLK)` | RTL simulation can differ from the flops DC builds |
| Unused / undriven / open pins | an output nobody reads | often a mistyped port or a missing connection |

Simulation checks that the design does the right thing for the cases the testbench runs; lint
checks how the code is written, for every line, in seconds; STA checks that the synthesized gates
meet the clock.

## How to run

```sh
sh scripts/lint/run_lint.sh      # from the repository root; needs Verilator 5.x
```

It lints both synthesized tops with `-Wall` and the reviewed waivers in
[`waivers.vlt`](../../scripts/lint/waivers.vlt), prints one `PASS` / `FAIL` line per top, and
writes logs to `lint_out/` (ignored by git). Exit status 1 if any warning is not covered by a
waiver. Each waiver names one rule, one file and the warning text, so the same kind of warning in a
new place still fails.

| Top | Sources | Files | Notes |
|---|---|---|---|
| `cim_chip_core` | final chip, `scripts/full_chip_flow/4_synthesis/rtl/rtl.f` | 20 | `TIEL` comes from a port-only stub (`scripts/lint/stdcell_stubs.v`); the three macros are the black boxes in `macro_bb.v` |
| `digital_top` | earlier digital top, `scripts/digital_top/rtl_files.txt` | 19 | |

## Result

**Both tops: 0 warnings outside the waivers. No latch, no width truncation, no multiple driver,
no combinational loop.** Before waivers, `-Wall` gave 37 warnings on `cim_chip_core` (21 of them the
empty macro black boxes) and 13 on `digital_top`. They fall into 8 groups:

| # | File (owner) | Rule | What it is | Why it is safe |
|---|---|---|---|---|
| W1 | `puf_ctrl.v` (Ana) | WIDTHEXPAND | `cnt >= HALF`: 3-bit vote count vs. 32-bit localparam | zero-extension; no bit is lost |
| W2 | `puf_ctrl.v` | WIDTHEXPAND | `cnt + puf_rsp_data[j]`: 3-bit count plus one read bit | the count is at most $E = 7$, which fits in 3 bits |
| W3 | `puf_ctrl.v` | WIDTHEXPAND | `ev == E - 1`: 3-bit counter vs. integer | zero-extension |
| W4 | `ascon_dec.v` (Ana) | WIDTHEXPAND | `k == nb` / `k < nb` in the padding mask, integer `k` | zero-extension |
| W5 | `ascon_dec.v` | UNUSEDSIGNAL | `x2`, a named 64-bit slice of the state | readability alias next to `x0`–`x4`; DC removes it |
| W6 | `ccu.v` (Ana) | BLKSEQ | blocking `=` on `chk_plane` | an integer in a simulation-only checker between `synopsys translate_off/on`; never synthesized |
| W7 | `digital_ctrl.v`, `puf_ascon_top.v`, `cim_chip_core.v`, `digital_top.v` | PINCONNECTEMPTY, UNUSEDSIGNAL | outputs left open on purpose: `q`, `slot`, `puf_busy`, `scan_in`, `asc_ct_last`, `da_pre`, `da_eval`, `puf_kdf` | each is commented at its instance (no scan chain, status bits nobody reads, DAMEM pins the macro does not have) |
| W8 | `macro_bb.v` | UNUSEDSIGNAL, UNDRIVEN | the three hard macros as port-only modules | by design: synthesis needs only the ports; the macro is transistor-level and its timing comes from the macro `.lib` |

The script was checked against a deliberate error: a 4-bit to 2-bit assignment and an `if` without
`else` added to `puf_ctrl.v` were reported (WIDTHTRUNC, LATCH) and the run failed.

## Related: clocks and resets (what a CDC check would look at)

- **One clock.** Every flop is `posedge CLK`; there is no second clock domain, so there is no
  clock-domain crossing to verify.
- **Pad inputs.** `RST_N` and `TEST_SCAN` each go through a 2-flop synchronizer in the top. In
  `cim_chip_core` the reset synchronizer asserts asynchronously and releases synchronously; all blocks
  then reset synchronously from `rst_n_sync`, so CLK must run during reset. `CS_N` / `MOSI` have no
  synchronizer: the host drives them on the falling edge of the chip's own CLK, and the SDC times them
  that way. A host on a different clock would make this a real crossing.
- **Analog outputs.** `ws_sensed` / `dm_sensed` are sampled on a fixed phase of the same clock
  (block 08), so they are ordinary timed paths through the macro `.lib`, not a crossing. Timing
  budget of the weight SRAM boundary:
  [../weight_sram/results_macro_boundary_timing.md](../weight_sram/results_macro_boundary_timing.md).
