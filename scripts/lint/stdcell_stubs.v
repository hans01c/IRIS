// stdcell_stubs.v -- lint only. Port-only models of the TSMC 65 nm standard cells that the RTL
// instantiates by name, so Verilator can elaborate the design without the library.
// Never synthesize or simulate with this file.
module TIEL (output wire ZN);
    assign ZN = 1'b0;
endmodule
