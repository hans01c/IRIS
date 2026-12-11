// ============================================================================
// puf_ctrl.v -- PUF key reconstruction: TMV, dark-bit mask, 3x repetition
//               code, and KDF through the ASCON core
//
// Block    : PUF control and key
// Paper    : Ashok et al., JSSC 2025, Sec. III-B2 and Fig. 7: the weight-SRAM
//            cell is used as a PUF (feedback cut -> pre-discharge -> reconnect
//            -> normal read), noise is reduced with temporal majority voting
//            (TMV), unstable cells can be masked, and the key never leaves the
//            chip. The paper corrects errors off-chip (BCH); this block does
//            the correction on chip with a repetition code (block page,
//            first version).
//
// What it does (after puf_start, once per reset)
//   for each row r = 0 .. 31:
//     take two helper words from serial: M_r (mask: 1 = stable cell) and
//     W_r (offset bits at the masked positions);
//     ask for E evaluations of row r (puf_req / puf_rsp) and count the ones
//     of every cell (16 counters);
//     vote: v = (count >= (E+1)/2), x = (v ^ W_r) & M_r;
//     feed the selected bits of x in order (bit 0 first); every 3 bits give
//     one key bit by majority (3x repetition code), shifted into `key`;
//   after the last row, 128 key bits must have been made (else ecc_fail);
//   KDF: run the ASCON core once with key = S (the 128 bits just made), the
//   fixed KDF nonce, no AD and one 16-byte zero ciphertext block; the
//   plaintext it outputs (the first key stream block) becomes the key K.
//   key_valid = 1 from then on. puf_start is ignored until the next reset,
//   so the PUF cannot be evaluated again (it would wipe the weights).
//
// Interfaces
//   puf_req_valid/ready, puf_req_row : "evaluate row r" to B08, which runs the
//       PF_CUT / PF_EVAL / PF_HOLD / PF_JOIN phases and the read on the weight
//       SRAM (no Write Reset: not needed, decided 11/19)
//   puf_rsp_valid/ready, puf_rsp_data : the 16 cells of that row
//   helper_valid/ready, helper_data   : M_0, W_0, M_1, W_1, ... (64 words, public)
//   kdf_start, kdf_ct_valid, asc_ready, asc_done, asc_pt : to the ASCON core in
//       puf_ascon (the core is owned by this block until key_valid = 1)
//   key       : only to the ASCON core; never readable; not on a scan path
//   key_valid, ecc_fail, puf_busy : to the controller
//   All handshakes: fire = valid & ready.
//
// Storage: key 128 + counters 16 x CW + mask/offset/x/sel 64 + FSM 4
//          + row 5 + eval count EW + bit index 4 + triple 4 + key count 8
//          + key_valid + ecc_fail.
// Reset: synchronous, active-low RST_N (team spec). Every register of this
// block is cleared by reset, the key too. (A register without reset in the
// same always block as reset registers gets RST_N as an extra hold
// condition, and its X after power-up can reach the control logic in a
// gate-level simulation.) TEST_SCAN = 1 holds every register and forces
// every valid / ready / start output low.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module puf_ctrl #(
    parameter integer E = 7                 // TMV evaluations per row (odd)
)(
    input  wire         CLK,
    input  wire         RST_N,              // synchronous, active-low (team spec)
    input  wire         TEST_SCAN,          // 1 = every register holds
    input  wire         puf_start,          // from the controller, once after reset
    // PUF row evaluation (B08 + weight SRAM in PUF mode)
    output wire         puf_req_valid,
    output wire [4:0]   puf_req_row,
    input  wire         puf_req_ready,
    input  wire         puf_rsp_valid,
    input  wire [15:0]  puf_rsp_data,       // bit i = cell i of the row
    output wire         puf_rsp_ready,
    // helper data from serial (public)
    input  wire         helper_valid,
    input  wire [15:0]  helper_data,
    output wire         helper_ready,
    // KDF through the ASCON core
    output wire         kdf_start,          // 1 cycle: start the core
    output wire         kdf_ct_valid,       // the zero ciphertext block
    input  wire         asc_ready,
    input  wire         asc_done,
    input  wire [127:0] asc_pt,
    // key
    output reg  [127:0] key,                // S while decoding, then K
    output reg          key_valid,
    output reg          ecc_fail,
    output wire         puf_busy
);

    // RST_N is a synchronous reset. The next line tells Design Compiler so;
    // it then puts the reset gate right in front of each flip-flop. Without
    // it the tool may mix RST_N into the next-state logic, and in gate-level
    // simulation a flip-flop can stay X during reset (the silicon would
    // still reset). It does not change the logic.
    // synopsys sync_set_reset "RST_N"

    localparam integer CW   = $clog2(E + 1);       // counter width (E = 7 -> 3)
    localparam integer EW   = (E > 1) ? $clog2(E) : 1;
    localparam integer HALF = (E + 1) / 2;          // votes needed for a 1

    localparam [3:0] ST_IDLE  = 4'd0,
                     ST_HMASK = 4'd1,   // take helper word M_r
                     ST_HOFF  = 4'd2,   // take helper word W_r
                     ST_REQ   = 4'd3,   // ask for one evaluation of row r
                     ST_RSP   = 4'd4,   // wait for the 16 cells
                     ST_VOTE  = 4'd5,   // majority of the E evaluations
                     ST_FEED  = 4'd6,   // 16 cycles: selected bits -> repetition decoder
                     ST_CHECK = 4'd7,   // 128 key bits made?
                     ST_KGO   = 4'd8,   // start the ASCON core
                     ST_KCT   = 4'd9,   // hand it the zero block
                     ST_KWAIT = 4'd10,  // wait for asc_done, take K
                     ST_DONE  = 4'd11,
                     ST_FAIL  = 4'd12;

    reg  [3:0]       st;
    reg  [4:0]       row;
    reg  [EW-1:0]    ev;            // evaluations done in this row
    reg  [16*CW-1:0] cnt;           // one counter per cell, cell i = cnt[CW*i +: CW]
    reg  [15:0]      mask_q, off_q, x_q, sel_q;
    reg  [3:0]       bi;            // bit index while feeding
    reg  [1:0]       tpos;          // position in the current triple (0, 1, 2)
    reg  [1:0]       tones;         // ones seen in the current triple
    reg  [7:0]       nkey;          // key bits made (0 .. 128)

    wire run = ~TEST_SCAN;

    // ------------------------------------------------------------------
    // 1. Handshakes
    // ------------------------------------------------------------------
    assign helper_ready  = run & ((st == ST_HMASK) | (st == ST_HOFF));
    assign puf_req_valid = run & (st == ST_REQ);
    assign puf_req_row   = row;
    assign puf_rsp_ready = run & (st == ST_RSP);
    assign kdf_start     = run & (st == ST_KGO);
    assign kdf_ct_valid  = run & (st == ST_KCT);
    assign puf_busy      = (st != ST_IDLE) & (st != ST_DONE) & (st != ST_FAIL);

    wire hlp_fire = helper_valid & helper_ready;
    wire req_fire = puf_req_valid & puf_req_ready;
    wire rsp_fire = puf_rsp_valid & puf_rsp_ready;
    wire ct_fire  = kdf_ct_valid & asc_ready;

    // ------------------------------------------------------------------
    // 2. Vote: a cell is 1 if at least (E+1)/2 of its E reads were 1
    // ------------------------------------------------------------------
    reg [15:0] vote;
    integer i;
    always @(*) begin
        for (i = 0; i < 16; i = i + 1)
            vote[i] = (cnt[CW*i +: CW] >= HALF);
    end

    // ------------------------------------------------------------------
    // 3. Repetition decoder input: the selected bit at index bi
    // ------------------------------------------------------------------
    wire fbit    = x_q[bi];
    wire fuse    = sel_q[bi] & (nkey != 8'd128);   // stop after 128 key bits
    wire [1:0] ones3 = tones + {1'b0, fbit};
    wire kbit    = (ones3 >= 2'd2);                // majority of 3

    // ------------------------------------------------------------------
    // 4. FSM and datapath
    // ------------------------------------------------------------------
    integer j;
    always @(posedge CLK) begin
        if (!RST_N) begin
            st        <= ST_IDLE;
            row       <= 5'd0;
            ev        <= {EW{1'b0}};
            cnt       <= {16*CW{1'b0}};
            mask_q    <= 16'd0;
            off_q     <= 16'd0;
            x_q       <= 16'd0;
            sel_q     <= 16'd0;
            bi        <= 4'd0;
            tpos      <= 2'd0;
            tones     <= 2'd0;
            nkey      <= 8'd0;
            key       <= 128'd0;
            key_valid <= 1'b0;
            ecc_fail  <= 1'b0;
        end else if (run) begin
            case (st)
                ST_IDLE: if (puf_start) begin
                    st    <= ST_HMASK;
                    row   <= 5'd0;
                    tpos  <= 2'd0;
                    tones <= 2'd0;
                    nkey  <= 8'd0;
                end
                ST_HMASK: if (hlp_fire) begin
                    mask_q <= helper_data;
                    st     <= ST_HOFF;
                end
                ST_HOFF: if (hlp_fire) begin
                    off_q <= helper_data;
                    cnt   <= {16*CW{1'b0}};
                    ev    <= {EW{1'b0}};
                    st    <= ST_REQ;
                end
                ST_REQ: if (req_fire) st <= ST_RSP;
                ST_RSP: if (rsp_fire) begin
                    for (j = 0; j < 16; j = j + 1)
                        cnt[CW*j +: CW] <= cnt[CW*j +: CW] + puf_rsp_data[j];
                    if (ev == E - 1) begin
                        st <= ST_VOTE;
                    end else begin
                        ev <= ev + 1'b1;
                        st <= ST_REQ;
                    end
                end
                ST_VOTE: begin
                    x_q   <= (vote ^ off_q) & mask_q;
                    sel_q <= mask_q;
                    bi    <= 4'd0;
                    st    <= ST_FEED;
                end
                ST_FEED: begin
                    if (fuse) begin
                        if (tpos == 2'd2) begin
                            key   <= {kbit, key[127:1]};   // first key bit ends in key[0]
                            nkey  <= nkey + 1'b1;
                            tpos  <= 2'd0;
                            tones <= 2'd0;
                        end else begin
                            tpos  <= tpos + 1'b1;
                            tones <= ones3;
                        end
                    end
                    bi <= bi + 1'b1;
                    if (bi == 4'd15) begin
                        if (row == 5'd31) begin
                            st <= ST_CHECK;
                        end else begin
                            row <= row + 1'b1;
                            st  <= ST_HMASK;
                        end
                    end
                end
                ST_CHECK: begin
                    if (nkey == 8'd128) begin
                        st <= ST_KGO;
                    end else begin
                        ecc_fail <= 1'b1;            // helper data gave too few bits
                        st       <= ST_FAIL;
                    end
                end
                ST_KGO:   st <= ST_KCT;
                ST_KCT:   if (ct_fire) st <= ST_KWAIT;
                ST_KWAIT: if (asc_done) begin
                    key       <= asc_pt;        // K = first key stream block
                    key_valid <= 1'b1;
                    st        <= ST_DONE;
                end
                ST_FAIL:  ;                      // stays here until reset
                ST_DONE:  ;                      // stays here until reset
                default:  st <= ST_IDLE;
            endcase
        end
    end

endmodule

`default_nettype wire
