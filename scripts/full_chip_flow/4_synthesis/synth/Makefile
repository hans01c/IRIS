# Digital top synthesis. "make synth" runs DC, then removes the three empty
# black-box modules from the netlist (APR takes the macros from their LEF)
# and checks the result.
MACROS = ws_macro|dagm_macro|dm_macro

.PHONY: synth strip check shallow_clean clean

synth:
	mkdir -p outputs reports logs
	dc_shell -64bit -f synth.tcl -output_log_file logs/synth.log
	$(MAKE) strip check

strip:
	awk '/^module ($(MACROS))[ (]/ {skip=1} { if (!skip) print } skip && /^endmodule/ {skip=0}' \
	    outputs/$(DESIGN_NAME)_synth_raw.v > outputs/$(DESIGN_NAME)_synth.v

check:
	python3 ../scripts/check_netlist.py outputs/$(DESIGN_NAME)_synth.v | tee reports/$(DESIGN_NAME)_netlist_check.rpt

shallow_clean:
	rm -rf *.log *.svf *.pvl *.syn *.mr

clean: shallow_clean
	rm -rf outputs reports logs alib-*
