# dm_tb, schematic vs calibre view (PEX R + C + CC), TT 27 C, vdd 1.0 V (2026-12-18)

ADE Explorer, `dm_pex/dm_tb/config` (sch) and `config_pex` (pex), APS conservative, tran 185 ns, default sequence of `gen_dm_tb.py` (init: all 16 rows written with 0xAAAA at once; then W0:5555, R0, R1, W0:AAAA, R0; 5 ns clock, control edges 0.5 ns after the clock, 5 fF on each `dm_sensed`). Made with `dm_tb_report.py` from the ADE exports.

**R3 fails on pex** (row 1 reads 0x0006, 8 wrong bits). Row 1 holds only the init write, which turns on all 16 word lines at once, an operation the chip never does; the single-row writes (W1, W4) and the reads of row 0 pass. Under investigation, see the log in README.md.

dm_macro tb: tclk 5 ns, 43 checks x 2 columns, 5 fail

| Output | Unit | Pass if | sch Nominal | pex Nominal |
|---|---|---|---|---|
| `W1_t_wl` | ps | < 5000.0 ps | 26.9 | 46.0 |
| `W1_t_bl_c0` | ps | < 10000.0 ps | 69.6 | 154.2 |
| `W1_Vbl_c0` | mV | < 100.0 mV | 5.1 | 7.2 |
| `W1_t_bl_c15` | ps | < 10000.0 ps | 69.8 | 172.9 |
| `W1_Vbl_c15` | mV | < 100.0 mV | 5.1 | 5.9 |
| `W1_E` | fJ |  | 474.0 | 781.0 |
| `R2_t_rwl` | ps | < 5000.0 ps | 26.6 | 45.0 |
| `R2_Vpre_c0` | mV | < 10.0 mV | 0.0 | 0.1 |
| `R2_dV_c0` | mV | > 50.0 mV | 997.2 | 986.9 |
| `R2_t50mV_c0` | ps | < 5000.0 ps | 5.6 | 24.8 |
| `R2_t100mV_c0` | ps |  | 8.5 | 39.4 |
| `R2_Vpre_c15` | mV | < 10.0 mV | 0.0 | 0.1 |
| `R2_dV_c15` | mV | > 50.0 mV | 996.6 | 1011.0 |
| `R2_t50mV_c15` | ps | < 5000.0 ps | 5.7 | 18.8 |
| `R2_t100mV_c15` | ps |  | 8.6 | 33.5 |
| `R2_word` |  | = 0x5555 | 0x5555 (4 digits) | 0x5555 (4 digits) |
| `R2_nerr` |  | < 0.50  | 0.00 | 0.00 |
| `R2_t_sense_c0` | ps |  | 87.2 | 144.9 |
| `R2_setup_c0` | ps | > 0.0 ps | 9388.0 | 9330.0 |
| `R2_hold_c0` | ps | > 0.0 ps | 605.8 | 658.1 |
| `R2_E` | fJ |  | 579.5 | 924.1 |
| `R3_t_rwl` | ps | < 5000.0 ps | 26.6 | 46.5 |
| `R3_Vpre_c0` | mV | < 10.0 mV | 0.0 | 0.1 |
| `R3_dV_c0` | mV | > 50.0 mV | 1011.0 | 1002.0 |
| `R3_t50mV_c0` | ps | < 5000.0 ps | 3.6 | 18.9 |
| `R3_t100mV_c0` | ps |  | 6.8 | 34.0 |
| `R3_Vpre_c15` | mV | < 10.0 mV | 0.0 | 0.1 |
| `R3_dV_c15` | mV | > 50.0 mV | 1012.0 | **-1012.0 FAIL** |
| `R3_t50mV_c15` | ps | < 5000.0 ps | 3.5 | 19.5 |
| `R3_t100mV_c15` | ps |  | 6.8 | 34.4 |
| `R3_word` |  | = 0xAAAA | 0xAAAA (4 digits) | **0x0006 (?6.35) FAIL** |
| `R3_nerr` |  | < 0.50  | 0.00 | **8.00 FAIL** |
| `R3_t_sense_c15` | ps |  | 86.8 | err |
| `R3_setup_c15` | ps | > 0.0 ps | 9388.0 | **err FAIL** |
| `R3_hold_c15` | ps | > 0.0 ps | 605.9 | **err FAIL** |
| `R3_E` | fJ |  | 594.2 | 974.8 |
| `W4_t_wl` | ps | < 5000.0 ps | 26.9 | 46.2 |
| `W4_t_bl_c0` | ps | < 10000.0 ps | 65.8 | 149.5 |
| `W4_Vbl_c0` | mV | < 100.0 mV | 5.1 | 7.9 |
| `W4_t_bl_c15` | ps | < 10000.0 ps | 65.4 | 159.1 |
| `W4_Vbl_c15` | mV | < 100.0 mV | 5.1 | 6.9 |
| `W4_E` | fJ |  | 454.7 | 823.1 |
| `R5_t_rwl` | ps | < 5000.0 ps | 26.6 | 45.0 |
| `R5_Vpre_c0` | mV | < 10.0 mV | 0.0 | 0.1 |
| `R5_dV_c0` | mV | > 50.0 mV | 1012.0 | 1002.0 |
| `R5_t50mV_c0` | ps | < 5000.0 ps | 3.4 | 18.4 |
| `R5_t100mV_c0` | ps |  | 6.7 | 33.3 |
| `R5_Vpre_c15` | mV | < 10.0 mV | 0.0 | 0.2 |
| `R5_dV_c15` | mV | > 50.0 mV | 1013.0 | 990.6 |
| `R5_t50mV_c15` | ps | < 5000.0 ps | 3.3 | 25.8 |
| `R5_t100mV_c15` | ps |  | 6.6 | 40.4 |
| `R5_word` |  | = 0xAAAA | 0xAAAA (4 digits) | 0xAAAA (4 digits) |
| `R5_nerr` |  | < 0.50  | 0.00 | 0.00 |
| `R5_t_sense_c15` | ps |  | 86.8 | 155.5 |
| `R5_setup_c15` | ps | > 0.0 ps | 9388.0 | 9320.0 |
| `R5_hold_c15` | ps | > 0.0 ps | 605.9 | 670.4 |
| `R5_E` | fJ |  | 583.6 | 986.9 |
| `P_leak` | uW |  | 5.65 | 5.11 |
| `W1_Edyn` | fJ |  | 332.7 | 653.2 |
| `R2_Edyn` | fJ |  | 381.7 | 745.1 |
| `R3_Edyn` | fJ |  | 396.3 | 795.8 |
| `W4_Edyn` | fJ |  | 313.4 | 695.3 |
| `R5_Edyn` | fJ |  | 385.8 | 807.9 |

Failing:
- `R3_dV_c15` at pex Nominal: -1012.0 FAIL (bitline difference at SAE, right sign (assumed sense-amp need))
- `R3_word` at pex Nominal: 0x0006 (?6.35) FAIL (read word at the capture edge)
- `R3_nerr` at pex Nominal: 8.00 FAIL (sum of bit errors at the capture edge)
- `R3_setup_c15` at pex Nominal: err FAIL (dm_sensed valid before the capture edge)
- `R3_hold_c15` at pex Nominal: err FAIL (dm_sensed still valid after the capture edge)
