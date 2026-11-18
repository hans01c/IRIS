# CCU (block 11)

The CCU turns the 16 NAND bytes of each weight plane into one signed dot product. It is plain RTL and is synthesized with the other digital blocks (digital top).

![CCU block diagram](../../docs/architecture/11-ccu/11-ccu.png)

How it works:

- Each accepted plane brings 16 bytes from the Group MUX through 07: byte k = NOT(activation_k AND weight_k[q]).
- Adder tree: S = sum of the 16 bytes (0 to 4080, 12 bit).
- MSB first over the planes q7 to q0: q7 gives A <= S, and q6 to q0 give A <= 2A − S.
- Output: `ccu_acc` = A − 4080 = sum of activation_k × weight_k (U8 × S8, 16 terms).

Reference: Y. Ju, Y. Wei, J. Gu, JSSC 2025 (general-purpose CIM processor), Sec. III-B and Fig. 8. Our CCU is the DNN-mode part with 16 inputs instead of 32, one CCU instead of four, and standard cells instead of the paper's custom 16T full adder.

## Ports

| Port | Dir | Width | Meaning |
|---|---|---|---|
| `CLK`, `RST_N`, `TEST_SCAN` | in | 1 | Clock, synchronous active-low reset, test mode (no update) |
| `ci_prod_data` | in | 128 | 16 NAND bytes, byte k = `ci_prod_data[8k+7:8k]` |
| `ci_prod_valid` | in | 1 | Data valid, held by 07 until accepted |
| `mac_en` | in | 1 | Controller allows an update |
| `acc_clear` | in | 1 | Clear A |
| `ccu_first` | in | 1 | Plane q7 |
| `ccu_sub` | in | 1 | Planes q6 to q0 |
| `ccu_acc` | out | 32 | Result A − 4080 (signed) |
| `ccu_prod_ready` | out | 1 | CCU can accept this cycle |
| `mac_fire` | out | 1 | Accepted: A updates on this clock edge |

## Verification

`tb/ccu/testbench.v` reads vectors from `tb/ccu/ccu_golden.py` and checks every dot product, including the extremes (−522,240 and 518,160).

| Run | Result |
|---|---|
| RTL | PASS: 10025 dot products, 80231 accepted planes |
| Post-synthesis netlist | PASS: 10025 dot products |
| Whole digital chip with this netlist | PASS: 755 frames, 853 checks |

Synthesis (11/13, Design Compiler, WC library, 5 ns): 3,122.64 µm², setup slack 0.00 ns (met), hold +0.01 ns. The netlist is flattened like the other digital blocks, and the same netlist is in Virtuoso (Verilog-In) for the top schematic: cell `AL_1388_final_project/ccu`, no power pins. How to read it: `reports/cadence_libs/README.md`.

## How to run (course flow)

```
source setup.csh; cd sim; python3 ccu_golden.py
make compile_rtl; make sim_rtl
cd ../synth; make synth
cd ../sim; make compile_post_synth; make sim_post_synth
```

## Files

| File | What |
|---|---|
| `rtl/ccu.v` | RTL |
| `tb/ccu/testbench.v`, `tb/ccu/ccu_golden.py` | Testbench and golden vectors |
| `tb/ccu/sim_rtl.f`, `tb/ccu/sim_post_synth.f` | File lists for the course flow |
| `constraints/ccu.sdc` | Timing constraints |
| `scripts/ccu/rtl.f`, `scripts/ccu/synth.tcl` | Synthesis |
