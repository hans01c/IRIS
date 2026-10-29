// ============================================================================
// ccu.v -- Central Compute Unit (CCU), ECE1388 65-nm secure CIM chip
// Owner : Ana (CCU)
//
// What it does (team architecture 2026-10-26, docs/architecture/11-ccu):
//   * Each accepted "plane" brings 16 raw NAND bytes from DAMEM via the
//     Group MUX and the CIM-interface capture register:
//         byte k = ~(activation_k & {8{weight_k[q]}})
//   * Adder tree: S = sum of the 16 bytes                  (0 .. 4080, 12 bit)
//   * MSB-first accumulation over weight planes q7 .. q0:
//         q7     : A <= S                (ccu_first = 1, ccu_sub = 0)
//         q6..q0 : A <= 2*A - S          (ccu_first = 0, ccu_sub = 1)
//   * Output correction, applied once, combinational:
//         ccu_acc = A - 4080             (4080 = 16 rows x 255)
//     => ccu_acc = sum_k activation_k * weight_k   (U8 x S8, 16 terms)
//
// Reference paper: Y. Ju, Y. Wei, J. Gu, "A 65 nm General-Purpose
//   Compute-in-Memory Processor Supporting Both General Programming and Deep
//   Learning Tasks," IEEE JSSC, vol. 60, no. 4, pp. 1500-1511, 2025.
//   Sec. II-A: CCUs sit between DAMEM and DOMEM and accumulate 32b results.
//   Sec. III-B / Fig. 8: CCU = 32b adder trees + shifter/register for the
//   partial-sum shift accumulation in DNN mode.  VLSI 2023 version, Fig. 4:
//   "32x 8b data" -> adder tree widening 8b -> 9b -> 10b -> 11b -> 12b,
//   then shifter + 32b adder + 32b register.
//   Our CCU is the DNN-mode subset with 16 inputs instead of 32, one CCU
//   instead of four, synthesized standard cells instead of the paper's
//   custom 16T full adder, and no CPU-mode logic.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module ccu #(
    // Accumulator width. 20 bits is the verified minimum for 16 x (U8 x S8):
    // A stays in [-518160, 522240]. 32 matches the paper and the team contract.
    parameter integer ACC_W = 32
)(
    input  wire                CLK,
    input  wire                RST_N,          // synchronous, active-low (team spec)
    input  wire                TEST_SCAN,      // 1 = test mode: no arithmetic update
    input  wire [127:0]        ci_prod_data,   // 16 raw NAND bytes, byte k = ci_prod_data[8k+7:8k]
    input  wire                ci_prod_valid,  // data valid, held by CI until accepted
    input  wire                mac_en,         // controller permits an update
    input  wire                acc_clear,      // synchronous clear of A
    input  wire                ccu_first,      // plane q7
    input  wire                ccu_sub,        // planes q6..q0
    output wire signed [31:0]  ccu_acc,        // corrected result A - 4080
    output wire                ccu_prod_ready, // CCU can accept this cycle
    output wire                mac_fire        // accepted: A updates on this clock edge
);

    localparam integer N_ROWS = 16;
    localparam integer CORR   = N_ROWS * 255;  // 4080, NAND correction constant

    // ------------------------------------------------------------------
    // 1. Handshake: one accepted plane = exactly one update of A
    // ------------------------------------------------------------------
    wire run = RST_N & ~TEST_SCAN;
    assign ccu_prod_ready = run & mac_en & ~acc_clear;
    assign mac_fire       = ci_prod_valid & ccu_prod_ready;

    // ------------------------------------------------------------------
    // 2. Adder tree, minimum widths (paper Fig. 4 style: 8b->9b->10b->11b->12b)
    //    Bytes are summed as unsigned raw NAND values; no pre-inversion.
    // ------------------------------------------------------------------
    wire [8:0]  l1 [0:7];   // 8 sums,  max  510
    wire [9:0]  l2 [0:3];   // 4 sums,  max 1020
    wire [10:0] l3 [0:1];   // 2 sums,  max 2040
    wire [11:0] sum_s;      // 1 sum,   max 4080

    genvar i;
    generate
        for (i = 0; i < 8; i = i + 1) begin : g_l1
            assign l1[i] = {1'b0, ci_prod_data[16*i +: 8]} + {1'b0, ci_prod_data[16*i+8 +: 8]};
        end
        for (i = 0; i < 4; i = i + 1) begin : g_l2
            assign l2[i] = {1'b0, l1[2*i]} + {1'b0, l1[2*i+1]};
        end
        for (i = 0; i < 2; i = i + 1) begin : g_l3
            assign l3[i] = {1'b0, l2[2*i]} + {1'b0, l2[2*i+1]};
        end
    endgenerate
    assign sum_s = {1'b0, l3[0]} + {1'b0, l3[1]};

    // ------------------------------------------------------------------
    // 3. MSB-first shift accumulation (paper: shifter + adder + register)
    // ------------------------------------------------------------------
    wire signed [ACC_W-1:0] s_ext  = $signed({{(ACC_W-12){1'b0}}, sum_s});
    wire signed [ACC_W-1:0] s_term = ccu_sub ? -s_ext : s_ext;
    reg  signed [ACC_W-1:0] acc_q;
    wire signed [ACC_W-1:0] acc_d  = ccu_first ? s_term : ((acc_q <<< 1) + s_term);

    // Synchronous active-low reset (team spec): A clears at the next rising
    // edge of CLK. The directive below tells Design Compiler that RST_N is a
    // synchronous reset, so it keeps the reset gate right at each flop's D
    // input instead of mixing it into the adder logic.
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            acc_q <= 0;
        end else if (!TEST_SCAN) begin
            if (acc_clear)     acc_q <= 0;
            else if (mac_fire) acc_q <= acc_d;
            // otherwise hold: stalls, the two DOMEM writebacks, idle
        end
    end

    // ------------------------------------------------------------------
    // 4. Correction, applied once at the output (combinational).
    //    acc_q and CORR are signed, so acc_q is sign-extended to 32 bits.
    // ------------------------------------------------------------------
    assign ccu_acc = acc_q - CORR;

    // ------------------------------------------------------------------
    // 5. Simulation-only checks (ignored by Design Compiler)
    //    a) ACC_W range.
    //    b) Controller contract, checked on every accepted plane:
    //       - ccu_first and ccu_sub are opposite (never both 1 or both 0);
    //       - a dot is one ccu_first plane (q7) followed by seven ccu_sub
    //         planes (q6..q0); a reset or acc_clear starts a new dot.
    //       A broken controller makes the CCU compute a wrong result with
    //       no other sign, so these checks print "ERROR ccu ..." in any
    //       testbench, including integration tests with the real controller.
    // ------------------------------------------------------------------
    // synopsys translate_off
    initial begin
        if (ACC_W < 20 || ACC_W > 32)
            $display("ERROR ccu: ACC_W=%0d is outside the safe range 20..32", ACC_W);
    end

    integer chk_plane;      // planes accepted so far in the current dot
    initial chk_plane = 0;
    always @(posedge CLK) begin
        if (RST_N !== 1'b1 || (acc_clear === 1'b1 && TEST_SCAN === 1'b0)) begin
            chk_plane = 0;
        end else if (mac_fire === 1'b1) begin
            if (ccu_first === ccu_sub)
                $display("ERROR ccu %0t: ccu_first=%b and ccu_sub=%b must be opposite",
                         $time, ccu_first, ccu_sub);
            if (ccu_first === 1'b1) begin
                if (chk_plane != 0 && chk_plane != 8)
                    $display("ERROR ccu %0t: new q7 plane after only %0d planes of the last dot",
                             $time, chk_plane);
                chk_plane = 1;
            end else begin
                if (chk_plane == 0 || chk_plane >= 8)
                    $display("ERROR ccu %0t: q6..q0 plane without a q7 plane first (plane %0d of the dot)",
                             $time, chk_plane + 1);
                chk_plane = chk_plane + 1;
            end
        end
    end
    // synopsys translate_on

endmodule

`default_nettype wire
