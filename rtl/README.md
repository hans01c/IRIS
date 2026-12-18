# rtl/

[← IRIS overview](../README.md)

Synthesizable Verilog of every digital block. The memories (Weight SRAM, DAMEM + Group MUX,
DOMEM) are custom circuits; in synthesis and place and route they are black-box macros.

The final chip core `cim_chip_core` is in
[scripts/full_chip_flow/4_synthesis/rtl/](../scripts/full_chip_flow/4_synthesis/rtl/). It instantiates
the blocks below plus the three macros; its file list is `rtl.f` in the same folder.

| File | Block | Owner |
|---|---|---|
| [serial_if.v](serial_if.v), [serial_route.v](serial_route.v) | 01 Serial host interface and request routing | Jiawei Yang |
| [csr.v](csr.v) | 02 Configuration, status and counters | Jiawei Yang |
| [controller.v](controller.v) | 03 Accelerator controller | Jiawei Yang |
| [agu.v](agu.v) | 04 Address generator | Jiawei Yang |
| [input_buffer.v](input_buffer.v) | 05 Input ping-pong buffer | Jiawei Yang |
| [formatter.v](formatter.v) | 06 Formatter (8-bit row packer) | Jiawei Yang |
| [postproc.v](postproc.v) | 13 Post-processing: bias, ReLU, shift, clip | Jiawei Yang |
| [output_buffer.v](output_buffer.v) | 14 Output ping-pong buffer | Jiawei Yang |
| [digital_ctrl.v](digital_ctrl.v) | Blocks 01–06, 13, 14 wired together (`u_dc` in the chip) | Jiawei Yang |
| [digital_ctrl_plain.v](digital_ctrl_plain.v) | `digital_ctrl` without security (plaintext bring-up, tests only) | Jiawei Yang |
| [cim_if.v](cim_if.v) | 07 CIM interface | Ana Liu |
| [periph_ctrl.v](periph_ctrl.v) | 08 Memory phase control (digital part of the periphery) | Kuan-Yu Chang, Irene Li |
| [ccu.v](ccu.v) | 11 Central compute unit: adder tree and accumulator | Ana Liu |
| [puf_ctrl.v](puf_ctrl.v) | PUF key reconstruction: majority vote, dark-bit mask, 3× repetition code | Ana Liu (RTL), Shenghao Jin |
| [ascon_round.v](ascon_round.v), [ascon_dec.v](ascon_dec.v) | Ascon permutation round; Ascon-AEAD128 decryption and tag check | Ana Liu (RTL), Shenghao Jin |
| [puf_ascon.v](puf_ascon.v), [puf_ascon_top.v](puf_ascon_top.v) | PUF control + Ascon as one block (`u_sec` in the chip) | Ana Liu (RTL), Shenghao Jin |
| [digital_top.v](digital_top.v) | All digital blocks in one module, for the block-level course flow and the AMS testbenches | Jiawei Yang |

The owners follow the block pages in `docs/cim-chip-guide/blocks/`. Shenghao Jin owns the PUF and
Ascon blocks; Ana Liu wrote their RTL.

The register and command numbers that the host uses are in [sw/cim_regs.vh](../sw/cim_regs.vh).
