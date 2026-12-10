# Chip PPA (1208_104751)

| Metric | This chip |
|---|---|
| Technology | TSMC 65 nm GP CMOS, 1P9M (simulation, not silicon) |
| Chip area | 1.486 mm2 with bond pads (1327.8 x 1118.8 um); pad ring 0.766 mm2; core 0.1507 mm2 |
| CIM macro size | 256 b (32 B), DAMEM 16 x 16 |
| CIM macro area | 0.0349 mm2 (DAMEM + Group MUX + periphery); all three macros 0.0565 mm2 |
| Total SRAM | 1024 b (128 B): Weight SRAM 512, DAMEM 256, DOMEM 256 |
| Bit precision | INT8 activation (unsigned) x INT8 weight (signed), INT32 accumulation |
| Max frequency | SS 203 / TT 328 / FF 471 MHz (APR v8 signoff STA, digital top) |
| Supply | 1.0 V core (VDD_DIG, VDD_CIM), 2.5 V I/O |
| Power at peak compute | 4.692 mW at 200 MHz TT |
| Peak throughput | 0.0364 GOPS (8b x 8b, 22 cycles per bit-plane) |
| SoC energy efficiency | 0.0078 TOPS/W (516.11 pJ per plane) |
| CIM datapath efficiency | 0.2503 TOPS/W |
| Area efficiency | 0.241 GOPS/mm2 (core), 0.744 GOPS/mm2 (CIM datapath) |
| Digital power in the test | 2.413 mW in the compute phase at 100 MHz (leakage 201.2 uW); vectorless at 200 MHz SS/TT/FF 4.16/5.01/7.54 mW |
| Boot + key (reset to key ready) | 233.56 nJ, 97.19 us at 100 MHz (digital) |
| Weight load (Ascon decrypt + tag) | 205.69 nJ digital, 85.75 us at 100 MHz |
| Security logic area | 20881 um2 = 43.7% of the standard-cell area |
| Security logic power share | 30.8% of the digital energy in compute |

| Energy per plane | pJ |
|---|---|
| Digital logic | 508.652 |
| Weight SRAM (ws_macro) | 5.256 |
| DAMEM + Group MUX (da_macro) | 1.276 |
| DOMEM (dm_macro) | 0.926 |
| Total | 516.110 |

| Block | Function | Area (um2) | Power in compute (uW) | Energy per plane (pJ) | Boot + key (nJ) | Weight load (nJ) | TT slack (ns) | TT fmax (MHz) |
|---|---|---|---|---|---|---|---|---|
| u_dc | digital control: SPI, CSR, input / output buffers, AGU, post-processing | 18631.4 | 1050.9 | 221.562 | 101.547 | 89.922 | 2.166 | 353 |
| u_sec | PUF + Ascon (key, weight decryption, tag) | 20881.4 | 742.7 | 156.576 | 72.673 | 64.221 | 2.382 | 382 |
| top | clock tree, reset / scan synchronizers | 258.8 | 324.2 | 68.349 | 31.527 | 27.811 | 4.757 | - |
| u_pctrl | 08 memory periphery control | 2573.3 | 130.5 | 27.520 | 12.742 | 10.739 | 3.335 | 601 |
| u_ci | 07 CIM interface | 2354.8 | 119.5 | 25.195 | 11.232 | 9.610 | 2.234 | 362 |
| u_ccu | 11 CCU (adder tree + accumulator) | 3134.5 | 44.8 | 9.450 | 3.838 | 3.389 | 2.200 | 357 |
| u_ws | Weight SRAM 32 x 16 + periphery | 10799.4 | - | 5.256 | - | - | - | - |
| u_dagm | DAMEM 16 x 16 + Group MUX + periphery | 34939.7 | - | 1.276 | - | - | - | - |
| u_dm | DOMEM 16 x 16 + periphery | 10730.4 | - | 0.926 | - | - | - | - |
