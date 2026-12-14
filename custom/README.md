# custom/

Empty. The custom circuits (memory cells, arrays, periphery, macros) are schematics and layouts in
the team members' Cadence libraries, not in git. What is in git about them:

- scripts that build or check them: `scripts/full_chip_flow/` (steps 1–3), `scripts/mem_arrays/`,
  `scripts/weight_sram/`;
- simulation models and stimulus: `tb/` (for example `tb/group_mux/`);
- results: `reports/` (one folder per block).
