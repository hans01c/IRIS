# sw/

[← IRIS overview](../README.md)

Host-side definitions.

| File | Contents |
|---|---|
| [cim_regs.vh](cim_regs.vh) | Serial command codes (WR_CSR, RD_CSR, LOAD_W, LOAD_X, READ_OUT, LOAD_H, RD_PUF) and register addresses. It matches `rtl/csr.v` and `rtl/serial_route.v`; testbenches `include` it. The header also explains the enrollment procedure (TEST_SCAN strap during reset). |

The host programs that ran MNIST and the tamper test on the chip are Python scripts in
[scripts/full_chip_flow/8_mnist_tamper/](../scripts/full_chip_flow/8_mnist_tamper/).
