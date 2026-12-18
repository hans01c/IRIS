# reports/

Results and write-ups: selected numbers, figures and short summaries, not raw tool output.
Start with `full_chip/`, which has the final results of the whole chip.

## Final chip

| Folder | Contents |
|---|---|
| [full_chip/](full_chip/) | The final IRIS chip: layout, area, timing in three corners, DRC/LVS, power and energy, clock-gating estimate, MNIST on the chip, tamper test |

## Blocks

| Folder | Block | Contents |
|---|---|---|
| [digital_ctrl/](digital_ctrl/) | 01–06, 13, 14 | How each block works, verification, how to run it; `full_chip_sim.md`: whole-chip AMS simulation steps |
| [cim_if/](cim_if/) | 07 CIM interface | Function, ports, verification, how to run |
| [periph_ctrl/](periph_ctrl/) | 08 Memory periphery | Phase control (`periph_ctrl.v`), the custom periphery circuits and their layouts, synthesis |
| [weight_sram/](weight_sram/) | 09 Weight SRAM | Function, cell choice, operation (read, write, PUF), array and macro simulation, timing for block 08, layouts, PEX, sense-amp readout, handoff for APR |
| [puf/](puf/) | PUF cell | Single-cell Monte Carlo: uniformity, noise, voltage and temperature corners, enrollment, PEX |
| [group_mux/](group_mux/) | Group MUX | Circuit choice (6T vs 8T), verification, layout and PEX |
| [ccu/](ccu/) | 11 CCU | Ports, verification, how to run, 16T full-adder study |
| [domem/](domem/) | 12 DOMEM | Function, cell choice and margins, cell, row and array layouts |
| [puf_ascon_top/](puf_ascon_top/) | PUF + Ascon | Key reconstruction, Ascon decryption, enrollment mode, verification |

## Integration

| Folder | Contents |
|---|---|
| [digital_top/](digital_top/) | `digital_top` through the course flow: synthesis, place and route, DRC/LVS |
| [dm_macro/](dm_macro/) | In progress: `dm_macro` (DOMEM) after layout extraction: testbench at corners, its `.lib` and the chip timing with it |
| [mem_array/](mem_array/) | Layout plans of the memory macros and the DOMEM macro |
| [tb_mem_ams/](tb_mem_ams/) | Block 08 with all memories at transistor level in one Virtuoso AMS run |
