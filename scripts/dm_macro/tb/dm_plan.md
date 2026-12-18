# dm_macro testbench plan

Written by `gen_dm_tb.py`. Clock 5 ns (one phase per clock, as `T_DM_WR` / `T_DM_RD` = `24'h111111`), controls change 0.5 ns after each edge, edges 50 ps. **Transient stop time: 185 ns.**

Start state: all 16 rows written with 0xAAAA in cycles 0-3 (every word line on at once).

| Cycle | t (ns) | Phase | Operation | Controls high |
|---|---|---|---|---|
| 0 | 0 | INIT prep | write all rows 0xAAAA | dm_wdrv_en |
| 1 | 5 | INIT access |  | dm_wdrv_en, dm_wwl<15:0> |
| 2 | 10 | INIT release |  | dm_wdrv_en |
| 3 | 15 | INIT recover |  | - |
| 4 | 20 | PREP | W1: write row 0 = 0x5555 (was 0xAAAA) | dm_wdrv_en |
| 5 | 25 | GAP |  | dm_wdrv_en |
| 6 | 30 | ACCESS |  | dm_wdrv_en, dm_wwl<0> |
| 7 | 35 | RELEASE |  | dm_wdrv_en |
| 8 | 40 | RECOVER |  | - |
| 9 | 45 | PREP | R2: read row 0, expect 0x5555 | dm_pre |
| 10 | 50 | GAP |  | - |
| 11 | 55 | ACCESS |  | dm_rwl<0> |
| 12 | 60 | SENSE |  | dm_rwl<0>, dm_sae |
| 13 | 65 | CAPTURE |  | dm_rwl<0>, dm_sae (captured at the end) |
| 14 | 70 | RELEASE |  | - |
| 15 | 75 | RECOVER |  | - |
| 16 | 80 | PREP | R3: read row 1, expect 0xAAAA | dm_pre |
| 17 | 85 | GAP |  | - |
| 18 | 90 | ACCESS |  | dm_rwl<1> |
| 19 | 95 | SENSE |  | dm_rwl<1>, dm_sae |
| 20 | 100 | CAPTURE |  | dm_rwl<1>, dm_sae (captured at the end) |
| 21 | 105 | RELEASE |  | - |
| 22 | 110 | RECOVER |  | - |
| 23 | 115 | PREP | W4: write row 0 = 0xAAAA (was 0x5555) | dm_wdrv_en |
| 24 | 120 | GAP |  | dm_wdrv_en |
| 25 | 125 | ACCESS |  | dm_wdrv_en, dm_wwl<0> |
| 26 | 130 | RELEASE |  | dm_wdrv_en |
| 27 | 135 | RECOVER |  | - |
| 28 | 140 | PREP | R5: read row 0, expect 0xAAAA | dm_pre |
| 29 | 145 | GAP |  | - |
| 30 | 150 | ACCESS |  | dm_rwl<0> |
| 31 | 155 | SENSE |  | dm_rwl<0>, dm_sae |
| 32 | 160 | CAPTURE |  | dm_rwl<0>, dm_sae (captured at the end) |
| 33 | 165 | RELEASE |  | - |
| 34 | 170 | RECOVER |  | - |
| 35 | 175 | IDLE | leakage window | - |
| 36 | 180 | IDLE |  | - |

Polarity used: `m_wdata<c>` = 1 pulls BL_A-bar (`blba<c>`) low and stores Q = 1; a stored 1 keeps `blr<c>` high on a read and gives `dm_sensed<c>` = 1 (as `macro_models.v`). If the first read word comes out inverted, this assumption is wrong: check the write driver and sense amp polarity before anything else.

## Checks (`dm_tb_report.py`)

| Output | Pass if | What |
|---|---|---|
| `W1_t_wl` | < 5e-09 | dm_wwl pin to internal wwl, within a clock |
| `W1_t_bl_c0` | < 1e-08 | write driver pulls blba<0> to 10 % VDD before the WL rises (PREP + GAP) |
| `W1_Vbl_c0` | < 0.1 | blba<0> at the WL rise |
| `W1_t_bl_c15` | < 1e-08 | write driver pulls bla<15> to 10 % VDD before the WL rises (PREP + GAP) |
| `W1_Vbl_c15` | < 0.1 | bla<15> at the WL rise |
| `R2_t_rwl` | < 5e-09 | dm_rwl pin to internal rwl, within a clock |
| `R2_Vpre_c0` | < 0.01 | BL_B pair within 10 mV of VDD when precharge ends |
| `R2_dV_c0` | > 0.05 | bitline difference at SAE, right sign (assumed sense-amp need) |
| `R2_t50mV_c0` | < 5e-09 | 50 mV within ACCESS |
| `R2_Vpre_c15` | < 0.01 | BL_B pair within 10 mV of VDD when precharge ends |
| `R2_dV_c15` | > 0.05 | bitline difference at SAE, right sign (assumed sense-amp need) |
| `R2_t50mV_c15` | < 5e-09 | 50 mV within ACCESS |
| `R2_word` | = 0x5555 | read word at the capture edge |
| `R2_nerr` | < 0.5 | sum of bit errors at the capture edge |
| `R2_setup_c0` | > 0 | dm_sensed valid before the capture edge |
| `R2_hold_c0` | > 0 | dm_sensed still valid after the capture edge |
| `R3_t_rwl` | < 5e-09 | dm_rwl pin to internal rwl, within a clock |
| `R3_Vpre_c0` | < 0.01 | BL_B pair within 10 mV of VDD when precharge ends |
| `R3_dV_c0` | > 0.05 | bitline difference at SAE, right sign (assumed sense-amp need) |
| `R3_t50mV_c0` | < 5e-09 | 50 mV within ACCESS |
| `R3_Vpre_c15` | < 0.01 | BL_B pair within 10 mV of VDD when precharge ends |
| `R3_dV_c15` | > 0.05 | bitline difference at SAE, right sign (assumed sense-amp need) |
| `R3_t50mV_c15` | < 5e-09 | 50 mV within ACCESS |
| `R3_word` | = 0xAAAA | read word at the capture edge |
| `R3_nerr` | < 0.5 | sum of bit errors at the capture edge |
| `R3_setup_c15` | > 0 | dm_sensed valid before the capture edge |
| `R3_hold_c15` | > 0 | dm_sensed still valid after the capture edge |
| `W4_t_wl` | < 5e-09 | dm_wwl pin to internal wwl, within a clock |
| `W4_t_bl_c0` | < 1e-08 | write driver pulls bla<0> to 10 % VDD before the WL rises (PREP + GAP) |
| `W4_Vbl_c0` | < 0.1 | bla<0> at the WL rise |
| `W4_t_bl_c15` | < 1e-08 | write driver pulls blba<15> to 10 % VDD before the WL rises (PREP + GAP) |
| `W4_Vbl_c15` | < 0.1 | blba<15> at the WL rise |
| `R5_t_rwl` | < 5e-09 | dm_rwl pin to internal rwl, within a clock |
| `R5_Vpre_c0` | < 0.01 | BL_B pair within 10 mV of VDD when precharge ends |
| `R5_dV_c0` | > 0.05 | bitline difference at SAE, right sign (assumed sense-amp need) |
| `R5_t50mV_c0` | < 5e-09 | 50 mV within ACCESS |
| `R5_Vpre_c15` | < 0.01 | BL_B pair within 10 mV of VDD when precharge ends |
| `R5_dV_c15` | > 0.05 | bitline difference at SAE, right sign (assumed sense-amp need) |
| `R5_t50mV_c15` | < 5e-09 | 50 mV within ACCESS |
| `R5_word` | = 0xAAAA | read word at the capture edge |
| `R5_nerr` | < 0.5 | sum of bit errors at the capture edge |
| `R5_setup_c15` | > 0 | dm_sensed valid before the capture edge |
| `R5_hold_c15` | > 0 | dm_sensed still valid after the capture edge |
