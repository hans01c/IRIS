# reports/

[← IRIS overview](../README.md)

Results and write-ups, one folder per block: selected numbers, figures and short summaries, not raw
tool output. Start with [full_chip/](full_chip/), which has the final results of the whole chip.

## Final chip

| Folder | Contents |
|---|---|
| [full_chip/](full_chip/) | The final IRIS chip (flow and results: Ana Liu): layout, area, timing in three corners, DRC/LVS, power and energy, clock-gating estimate, MNIST on the chip, tamper test |
| [final_report/](final_report/) | The final report: LaTeX source, figures and the HTML version; the PDF is in [docs/presentation/](../docs/presentation/) |

## Digital blocks (RTL, synthesized with standard cells)

| Folder | Block | Owner | Contents |
|---|---|---|---|
| [digital_ctrl/](digital_ctrl/) | 01–06, 13, 14 | Jiawei Yang | How each block works, verification, how to run it; [full_chip_sim.md](digital_ctrl/full_chip_sim.md): whole-chip AMS simulation steps |
| [cim_if/](cim_if/) | 07 CIM interface | Ana Liu | Function, ports, verification, how to run; [study](cim_if/ccu_ci_merge.md): 07 alone versus merged with the CCU for place and route |
| [ccu/](ccu/) | 11 CCU | Ana Liu | Ports, verification, how to run; 16T full-adder study (transistor level, layout) |
| [puf_ascon_top/](puf_ascon_top/) | PUF + Ascon | Ana Liu (RTL), Shenghao Jin | Key reconstruction, Ascon decryption, enrollment mode, verification |

## Custom circuits (transistor level)

| Folder | Block | Owner | Contents |
|---|---|---|---|
| [periph_ctrl/](periph_ctrl/) | 08 Memory periphery | Kuan-Yu Chang, Irene Li | Phase control (`periph_ctrl.v`), the 7 custom periphery cells with schematics, simulations and layouts, synthesis |
| [weight_sram/](weight_sram/) | 09 Weight SRAM | Shenghao Jin | Cell choice, read / write / PUF operation, array and macro simulation, timing for block 08, layouts, PEX at 6 corners and in Monte Carlo, sense-amp readout, hand-off for place and route |
| [puf/](puf/) | PUF cell | Shenghao Jin | Single-cell Monte Carlo: uniformity, noise, voltage and temperature, enrollment, PEX |
| [group_mux/](group_mux/) | Group MUX | Irene Li, Ana Liu | Circuit choice (6T versus 8T), verification, layout and PEX at 5 corners |
| [domem/](domem/) | 12 DOMEM | Kuan-Yu Chang | Cell choice and margins; cell, row and array layouts |

## Checks across blocks

| Folder | Contents |
|---|---|
| [lint/](lint/) | Verilator lint of both synthesized tops with reviewed waivers; clocks and resets (CDC view) |

## Integration and chip-level tests

| Folder | Owner | Contents |
|---|---|---|
| [digital_top/](digital_top/) | Jiawei Yang | `digital_top` through the course flow: synthesis, place and route, DRC/LVS |
| [tb_mem_ams/](tb_mem_ams/) | Kuan-Yu Chang | Block 08 with every memory at transistor level in one Virtuoso AMS run |
| [mem_array/](mem_array/) | Kuan-Yu Chang | Layout plans of the memory macros and an early DOMEM macro (the chip uses the macros built by Ana Liu) |
| [dm_macro/](dm_macro/) | Kuan-Yu Chang | Experiment log after the final presentation: extraction of the DOMEM macro `dm_macro`, its testbench, schematic versus extracted view at TT; open steps listed |

The block write-ups were kept as working documents while the chip was built, so some of them carry
dated status lines and open items. Where they differ from [full_chip/](full_chip/), the full-chip
results are the final state.
