# rtl/

Synthesizable Verilog of every digital block. The memories (Weight SRAM, DAMEM + Group MUX,
DOMEM) are custom circuits; in synthesis and place and route they are black-box macros.

The final chip core `cim_chip_core` is in `scripts/full_chip_flow/4_synthesis/rtl/`. It instantiates
the blocks below plus the three macros; its file list is `rtl.f` in the same folder.

| File | Block | Owner |
|---|---|---|
| `serial_if.v`, `serial_route.v` | 01 Serial host interface and request routing | Jiawei |
| `csr.v` | 02 Configuration, status and counters | Jiawei |
| `controller.v` | 03 Accelerator controller | Jiawei |
| `agu.v` | 04 Address generator | Jiawei |
| `input_buffer.v` | 05 Input ping-pong buffer | Jiawei |
| `formatter.v` | 06 Formatter (8-bit row packer) | Jiawei |
| `postproc.v` | 13 Post-processing: bias, ReLU, shift, clip | Jiawei |
| `output_buffer.v` | 14 Output ping-pong buffer | Jiawei |
| `digital_ctrl.v` | Blocks 01–06, 13, 14 wired together (`u_dc` in the chip) | Jiawei |
| `digital_ctrl_plain.v` | `digital_ctrl` without security (plaintext bring-up, tests only) | Jiawei |
| `cim_if.v` | 07 CIM interface | Ana |
| `periph_ctrl.v` | 08 Memory phase control (digital part of the periphery) | Hans, Irene |
| `ccu.v` | 11 Central compute unit: adder tree and accumulator | Ana |
| `puf_ctrl.v` | PUF key reconstruction: majority vote, dark-bit mask, 3× repetition code | Alex |
| `ascon_round.v`, `ascon_dec.v` | Ascon permutation round; Ascon-AEAD128 decryption and tag check | Alex |
| `puf_ascon.v`, `puf_ascon_top.v` | PUF control + Ascon as one block (`u_sec` in the chip) | Alex |
| `digital_top.v` | All digital blocks in one module, for the block-level course flow and the AMS testbenches | Jiawei |

The register and command numbers that the host uses are in `sw/cim_regs.vh`.
