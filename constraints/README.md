# constraints/

[← IRIS overview](../README.md)

Timing constraints (SDC) for the block-level synthesis runs. All use a 5 ns clock (200 MHz).

| File | Used by |
|---|---|
| [ccu.sdc](ccu.sdc) | CCU synthesis ([scripts/ccu/](../scripts/ccu/)) |
| [cim_if.sdc](cim_if.sdc) | CIM interface synthesis ([scripts/cim_if/](../scripts/cim_if/)) |
| [digital_ctrl.sdc](digital_ctrl.sdc) | Blocks 01–06, 13, 14 (`digital_ctrl`; [scripts/digital_ctrl/install.sh](../scripts/digital_ctrl/install.sh) copies it in) |
| [periph_ctrl.sdc](periph_ctrl.sdc) | Block 08 synthesis ([scripts/periph_ctrl/](../scripts/periph_ctrl/)) |
| [digital_top.sdc](digital_top.sdc) | `digital_top` course flow ([scripts/digital_top/](../scripts/digital_top/); its `install.sh` copies it in) |

The constraints of the final chip core are in the full-chip flow: synthesis in
[scripts/full_chip_flow/4_synthesis/synth/sdc/constraints.sdc](../scripts/full_chip_flow/4_synthesis/synth/sdc/constraints.sdc),
place and route in [scripts/full_chip_flow/5_apr/](../scripts/full_chip_flow/5_apr/).
