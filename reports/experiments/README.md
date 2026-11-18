# Studies and experiments (07, CCU, Group MUX)

These are the studies behind the design choices, and work that is not in the final chip. The current design and its results are in `reports/ccu/`, `reports/cim_if/` and `reports/group_mux/`.

| Study | Question | Result | Page |
|---|---|---|---|
| 07 alone vs 07 + CCU merged (11/08–11/09) | Is one block better than two? | Merged: −29% die area, −56% pins, worst setup +6 → +134 ps, no timing exception; all three blocks DRC 0 and LVS CORRECT. This supports the digital top. | [ccu_ci_merge](ccu_ci_merge/README.md) |
| CCU as its own APR block (10/30–11/08) | Can the CCU close at 5 ns on its own? | Setup +0.007 ns, hold +0.018 ns; three corners after an ECO for max_transition (2 CKBD1 added); Calibre DRC 0, LVS CORRECT (3,214 nets, 3,951 instances, 172 ports). Replaced by the digital top. | history on the CCU page of the site |
| 16T full adder (paper Fig. 9) vs the FA1D0 standard cell (11/15–11/16) | Does the 16T save power in our CCU? | 38–60% less energy, but 28–51% slower worst case at TT (74% at SS); min size is best. The CCU keeps standard cells. | [ccu_fa16](ccu_fa16/README.md) |
| Group MUX sizing sweep (11/07) | Which transistor width? | Delay ≈ 18 ps + 6886 ps·nm ÷ wn; 200/400 nm chosen | [group_mux, Circuit](../group_mux/README.md) |
| Group MUX 6T vs 8T with the real DAMEM row (11/15) | Is the smaller 6T mux good enough? | 6T pulls DOUT by 34–40% of VDD (limit 10%), 8T under 1% → keep 8T | [group_mux, Why 8T](../group_mux/README.md) |
| Group MUX bit cell N-well edge (11/10) | Why is the rise 25% slower after PEX? | Well proximity effect on the PMOS; moving the N-well edge (no area cost) cuts the rise loss from 17.0% to 13.3% in array conditions | [group_mux_wpe](group_mux_wpe/README.md) |
