# 07 study: 07 alone vs 07 + CCU merged (ccu_ci)

Dates: 11/08–11/09. Status: study only. The chip now uses one digital top, where 07, the CCU and the other digital blocks are synthesized and placed together. This study is the data behind that choice.

## Question

07 (the CIM interface) and the CCU sit next to each other and share 161 wires. Is it better to build them as one block? To answer with data, 07 was taken alone through synthesis, APR, three corners and ECO, and compared with the merged block `ccu_ci` under the same rules.

Same rules for every block:
- the same SDC rules (the CCU's signed-off 30% I/O budget);
- utilization 0.70 and aspect ratio 1.0;
- the same flow, the same ECO script and the same three-corner report script;
- corners SS 0.9 V 125 °C, TT 1.0 V 25 °C, FF 1.1 V 0 °C.

## Result

| | Separate (07 + CCU) | Merged `ccu_ci` | Change |
|---|---|---|---|
| Die area | 4,692 + 6,209 = 10,901 µm² | 7,726 µm² | −29.1% |
| Standard cells | 2,520 + 3,182 = 5,702 µm² | 4,479 µm² | −21.4% |
| Pins | 415 + 170 = 585 | 260 | −55.6% |
| Total wire | 22,206 + 14,716 = 36,922 µm (the 161 wires between the blocks not counted) | 25,597 µm | at least −31% |
| Worst setup (SS) | +0.006 ns | +0.134 ns | merged is better |
| Timing exceptions | 1 false path | 0 | |
| Cells added by ECO | 07 +142 µm² (+6.0%), CCU +3 µm² | +89 µm² (+2.0%) | 07 is half the size of the merged block but needed 1.6× the ECO cells |
| Power (vectorless, trend only), SS / TT / FF | 0.715 / 0.847 / 1.234 mW | 0.636 / 0.760 / 1.092 mW | about −11% |
| Calibre DRC / LVS | 07: 0 / CORRECT; CCU: 0 / CORRECT | 0 / CORRECT | all clean, all routed up to M7 |

When the blocks are merged, the 161 interface wires become internal wires. The artificial timing budget, the extra pins, the interface hold fixes, and the second block boundary and power ring all go away.

| 07 alone (69 × 68 µm, 415 pins) | Merged ccu_ci |
|---|---|
| ![07 alone](cim_if_layout.png) | ![ccu_ci](ccu_ci_layout.png) |

Final numbers of 07 alone:
- Size: die 69.0 × 68.0 µm, 415 pins, cells 2,520.0 µm², density 79.2%, wire 22,206 µm.
- Setup SS / TT / FF: +0.324 / +0.696 / +0.911 ns.
- Hold SS / TT / FF: +0.086 / +0.010 / +0.004 ns. DRV 0.
- Simulation PASS after RTL, synthesis, APR and ECO.
- Calibre DRC 0, LVS CORRECT.

## What we found on the way

| Step | What we saw | Cause | Fix | Result |
|---|---|---|---|---|
| Synthesis | setup −1.64 ns from `RST_N` (input) to `ci_prod_data` (output) | Once 07 is a separate block, the path is a feed-through that gets 0 time. RST_N arrives at 30% of the cycle, and ci_prod_data must leave 30% before the end. | A false path, justified by the handshake: when RST_N or TEST_SCAN changes, the CCU's own `ccu_prod_ready` blocks that cycle | setup +0.56 ns; inside the merged block this path is internal, so no exception is needed |
| APR | route stopped; only 139 of 415 pins placed | The pin spacing was rounded up to the routing grid, so the pins did not fit on one side. The other three sides were then never run, but the flow went on without an error. | Pin spacing as a whole number of tracks; all four sides in one step; the script stops itself if any pin is unplaced | 415 / 415 pins |
| APR | two output ports shorted | The placer deleted the buffer between `ci_req_ready` and `ci_idle` | `dontTouch` on that buffer | fixed |
| Corners | hold FF −0.002 ns on 21 paths | Input min-delay assumption on `m_rdata` | ECO | — |
| ECO, hold target 20 ps | hold clean, but cells +14% and SS setup went negative | Almost every interface bit has 0–20 ps hold, so a 20 ps margin adds delay cells on all of them | Target 5 ps, setup locked | — |
| ECO, last 1 ps of setup | stayed −0.001 ns with targets of 5 and 20 ps | The optimizer saw +52 ps on that path while signoff saw −1 ps, so it did nothing | Setup target 80 ps (above what the optimizer sees) | one buffer upsized (BUFFD2 → BUFFD4, +1.1 µm²): setup +0.095 ns |
| Calibre DRC | 15 errors on VIA8 / M9 (Innovus DRC was 0) | 07 alone had routed up to M9 | Top routing layer limited to M8, later M7 | DRC 0 |
| Calibre LVS | one net different | `RAW_VALID` (register) and `raw_valid` (output) differ only in case, and LVS ignores case by default. The merged block was fine, because flattening adds a prefix. | RTL rename to `RAW_VALID_REG` | LVS CORRECT with the same layout |

The LVS step ruled out three layout causes first, each with a small experiment: M8 shapes, the OAI31D0 cell type, and one cell pin.

## Lessons

1. Splitting a block creates timing-budget conflicts on feed-through paths. A timing exception needs a protocol reason.
2. Tools can fail silently (rounded pin spacing, a deleted buffer). Scripts should check their own results and stop.
3. The optimizer's timing and the signoff timing can differ by tens of ps. Measure the difference, then set the target.
4. More interface wires means more cost from interface assumptions (hold fixes, budgets).
5. A clean P&R check is not a clean signoff check. Calibre found M9 and case problems that Innovus did not.
