// ============================================================================
// ascon_dec.v -- Ascon-AEAD128 decryption and tag check (NIST SP 800-232)
//
// Block    : ASCON (weight decryption)
// Paper    : Ashok et al., "Digital In-Memory Compute for Machine Learning
//            Applications With Input and Model Security", JSSC 2025: the weights
//            stay encrypted outside the chip and are decrypted on chip with a
//            key from the SRAM PUF. The paper uses Ascon-128 (v1.2) with
//            threshold implementation; this block uses the standardized
//            Ascon-AEAD128 and no side-channel masking.
//
// What it does
//   key, nonce, AD and ciphertext in -> plaintext out (one 128-bit block per
//   ciphertext block) and tag_ok at the end. The plaintext comes out before
//   the tag is known, so the controller must not use the weights until
//   asc_done = 1 and tag_ok = 1, and must erase them if tag_ok = 0.
//   The computed tag is never an output: a chip that returned it would hand
//   an attacker the valid tag for any ciphertext they choose.
//
// Data format (SP 800-232 is little-endian)
//   key, asc_nonce, asc_tag_in, asc_din, asc_pt: byte k = bits [8k+7:8k].
//   Byte 0..7 of a block is x0 and byte 8..15 is x1, so no byte swapping.
//
// Input blocks (fire = (asc_ad_valid | asc_ct_valid) & asc_ready)
//   asc_din_bytes = number of valid bytes, 1..16 for AD, 0..16 for ciphertext;
//   unused bytes are ignored (masked inside).
//   AD : 0 or more blocks, the last one with asc_ad_last = 1. A block with
//        fewer than 16 bytes must be the last one. No AD = send no AD block.
//   CT : 1 or more blocks, the last one with asc_ct_last = 1. A block with
//        fewer than 16 bytes must be the last one. Empty ciphertext = one
//        block with asc_din_bytes = 0 and asc_ct_last = 1.
//   If the last block of a stream is full (16 bytes), the block adds the
//   padding-only block itself. Chip format (64-byte weight image, one 16-byte
//   AD block): AD x1 (last), CT x4 (last on the 4th), all 16 bytes.
//   Never assert asc_ad_valid and asc_ct_valid together; AD after the first
//   ciphertext block is ignored.
//
// Flow (one round per clock; s = {x0, x1, x2, x3, x4}, K = {K1, K0})
//   asc_start : s = {IV, K0, K1, N0, N1}                    (any state: restart)
//   INIT      : p12                                           12 cycles
//   KEY1      : x3 ^= K0, x4 ^= K1                             1 cycle
//   WAIT      : asc_ready = 1, wait for a block
//     AD block  : x0x1 ^= A (+ pad if < 16 B); first round of p8 in the same cycle
//     CT block  : P = x0x1 ^ C (to asc_pt); x0x1 = C; the first CT block
//                 also flips the domain bit x4 ^= 1 << 63
//                 16 B -> first round of p8
//                 < 16 B (final) -> pad, x2 ^= K0, x3 ^= K1, first round of p12
//   AD_PERM / CT_PERM : rounds 5..11 of p8                    7 cycles
//   ADPAD / CTPAD     : padding-only block after a full last block
//                       (CTPAD also does x2 ^= K0, x3 ^= K1 and starts p12)
//   FIN_PERM  : rounds 1..11 of p12                           11 cycles
//   TAG       : tag_ok = ({x4 ^ K1, x3 ^ K0} == asc_tag_in), asc_done = 1
//   Chip format: asc_done = 1 75 clock edges after the edge that takes
//   asc_start, plus any cycles spent waiting for blocks.
//   The tag compare is one 128-bit equality in one cycle, so its time never
//   depends on the data (constant time).
//
// Holding rules
//   key       must stay stable from asc_start until asc_done (it is held in
//             the PUF controller; this block keeps no copy of it).
//   asc_nonce is used only in the asc_start cycle.
//   asc_tag_in must be stable in the TAG cycle (keep it until asc_done).
//   asc_pt    holds the last plaintext until the next ciphertext block is
//             accepted; asc_pt_valid pulses for one cycle when it changes.
//   asc_done, tag_ok stay until the next asc_start.
//
// Storage: state 320 + asc_pt 128 + FSM 4 + round counter 4 + flags 3
//          + pt valid + asc_done + tag_ok = 462 bits.
// Reset: synchronous, active-low RST_N (team spec), on the control registers
//        only; the state and asc_pt are always written before they are used
//        (they are in their own always blocks, without RST_N). The
//        sync_set_reset directive below keeps the reset gate in front of
//        each control flip-flop, so gate-level simulation resets them even
//        when other inputs are still X.
// TEST_SCAN = 1 holds every register and forces asc_ready and asc_pt_valid low.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module ascon_dec (
    input  wire         CLK,
    input  wire         RST_N,          // synchronous, active-low (team spec)
    input  wire         TEST_SCAN,      // 1 = every register holds
    // control
    input  wire         asc_start,      // 1 cycle: load key + nonce and run p12
    input  wire [127:0] key,            // from the PUF controller, held stable
    input  wire [127:0] asc_nonce,      // from config/status, used at asc_start
    input  wire [127:0] asc_tag_in,     // from config/status, used at the end
    // input blocks
    input  wire         asc_ad_valid,   // an AD block on asc_din
    input  wire         asc_ad_last,    // it is the last AD block
    input  wire         asc_ct_valid,   // a ciphertext block on asc_din
    input  wire         asc_ct_last,    // it is the last ciphertext block
    input  wire [127:0] asc_din,        // byte k = asc_din[8k+7:8k]
    input  wire [4:0]   asc_din_bytes,  // valid bytes, 0..16 (16 = full block)
    output wire         asc_ready,      // ready for the next block
    // results
    output wire         asc_pt_valid,   // 1-cycle pulse: new plaintext in asc_pt
    output reg  [127:0] asc_pt,         // plaintext, unused bytes = 0
    output reg          asc_done,       // decryption finished
    output reg          tag_ok          // valid while asc_done = 1
);

    // RST_N is a synchronous reset (tells Design Compiler; no logic change)
    // synopsys sync_set_reset "RST_N"

    localparam [63:0] IV   = 64'h00001000808C0001;   // Ascon-AEAD128 IV
    localparam [63:0] DSEP = 64'h8000000000000000;   // domain separation bit

    localparam [3:0] ST_IDLE  = 4'd0,
                     ST_INIT  = 4'd1,
                     ST_KEY1  = 4'd2,
                     ST_WAIT  = 4'd3,
                     ST_ADP   = 4'd4,   // AD_PERM
                     ST_ADPAD = 4'd5,
                     ST_CTP   = 4'd6,   // CT_PERM
                     ST_CTPAD = 4'd7,
                     ST_FINP  = 4'd8,   // FIN_PERM
                     ST_TAG   = 4'd9;

    reg  [3:0]   st;            // FSM state
    reg  [3:0]   r;             // round index of the next round (0..11)
    reg  [319:0] S;             // Ascon state {x0, x1, x2, x3, x4}
    reg          first_ct;      // no ciphertext block accepted yet
    reg          ad_done;       // AD phase over (last AD block or first CT block)
    reg          pad_pend;      // a padding-only block must follow this permutation
    reg          pt_vld_q;      // asc_pt was written in the previous cycle

    wire run = ~TEST_SCAN;

    wire [63:0] x0 = S[319:256];
    wire [63:0] x1 = S[255:192];
    wire [63:0] x2 = S[191:128];
    wire [63:0] x3 = S[127:64];
    wire [63:0] x4 = S[63:0];
    wire [63:0] k0 = key[63:0];
    wire [63:0] k1 = key[127:64];

    // ------------------------------------------------------------------
    // 1. Handshake
    // ------------------------------------------------------------------
    assign asc_ready = run & (st == ST_WAIT);

    wire ad_fire = asc_ready & asc_ad_valid & ~ad_done;
    wire ct_fire = asc_ready & asc_ct_valid & ~asc_ad_valid;

    wire       full  = asc_din_bytes[4];        // 16 (values above 16 count as 16)
    wire [3:0] nb    = asc_din_bytes[3:0];      // bytes of a final partial block
    wire       ct_end = ct_fire & ~full;        // final partial CT block (0..15 B)

    // ------------------------------------------------------------------
    // 2. Byte mask and padding of the input block
    //    mask byte k = 1 if k < bytes;  pad = 0x01 at byte <bytes> (partial only)
    // ------------------------------------------------------------------
    reg [127:0] mask;
    reg [127:0] padv;
    integer k;
    always @(*) begin
        for (k = 0; k < 16; k = k + 1) begin
            mask[8*k +: 8] = (full || (k < nb)) ? 8'hFF : 8'h00;
            padv[8*k +: 8] = (!full && (k == nb)) ? 8'h01 : 8'h00;
        end
    end

    wire [127:0] rate = {x1, x0};                   // state bytes 0..15, same order as asc_din
    wire [127:0] pt_d = (rate ^ asc_din) & mask;    // plaintext of a CT block
    wire [127:0] ad_d = asc_din & mask;             // AD block

    // what is XORed into x0x1: for CT, rate ^ (rate ^ C) = C, i.e. the rate is replaced
    wire [127:0] rate_inj = ((st == ST_ADPAD) || (st == ST_CTPAD)) ? 128'h1 :   // pad at byte 0
                            ad_fire ? (ad_d ^ padv) :
                            ct_fire ? (pt_d ^ padv) : 128'd0;

    // ------------------------------------------------------------------
    // 3. Injection into the state (applied before the round, or alone)
    // ------------------------------------------------------------------
    wire fin_start = ct_end | (st == ST_CTPAD);     // last absorb -> key, start p12

    wire [63:0] inj0 = rate_inj[63:0];
    wire [63:0] inj1 = rate_inj[127:64];
    wire [63:0] inj2 = fin_start ? k0 : 64'd0;
    wire [63:0] inj3 = fin_start ? k1 : (st == ST_KEY1) ? k0 : 64'd0;
    wire [63:0] inj4 = ((st == ST_KEY1) ? k1 : 64'd0) ^ ((ct_fire & first_ct) ? DSEP : 64'd0);

    wire [319:0] s_x = S ^ {inj0, inj1, inj2, inj3, inj4};

    // ------------------------------------------------------------------
    // 4. Round: which cycles run a round, and with which index
    // ------------------------------------------------------------------
    wire perm_st  = (st == ST_INIT) | (st == ST_ADP) | (st == ST_CTP) | (st == ST_FINP);
    wire first_rd = ad_fire | ct_fire | (st == ST_ADPAD) | (st == ST_CTPAD);
    wire do_round = run & (perm_st | first_rd);

    wire [3:0] rnd = fin_start ? 4'd0 :             // first round of p12
                     first_rd  ? 4'd4 :             // first round of p8
                     r;                             // rounds inside a permutation
    wire last_rd = (rnd == 4'd11);

    wire [319:0] s_rnd;
    ascon_round u_round (
        .s_in  (s_x),
        .r     (rnd),
        .s_out (s_rnd)
    );

    // ------------------------------------------------------------------
    // 5. State register and round counter (no reset: loaded at asc_start)
    // ------------------------------------------------------------------
    wire start = run & asc_start;

    always @(posedge CLK) begin
        if (start)
            S <= {IV, k0, k1, asc_nonce[63:0], asc_nonce[127:64]};
        else if (do_round)
            S <= s_rnd;
        else if (run & (st == ST_KEY1))
            S <= s_x;
    end

    always @(posedge CLK) begin
        if (!RST_N)
            r <= 4'd0;
        else if (start)
            r <= 4'd0;
        else if (do_round)
            r <= last_rd ? 4'd4 : rnd + 4'd1;
    end

    // ------------------------------------------------------------------
    // 6. FSM
    // ------------------------------------------------------------------
    always @(posedge CLK) begin
        if (!RST_N) begin
            st       <= ST_IDLE;
            first_ct <= 1'b0;
            ad_done  <= 1'b0;
            pad_pend <= 1'b0;
            asc_done <= 1'b0;
            tag_ok   <= 1'b0;
        end else if (start) begin
            st       <= ST_INIT;
            first_ct <= 1'b1;
            ad_done  <= 1'b0;
            pad_pend <= 1'b0;
            asc_done <= 1'b0;
            tag_ok   <= 1'b0;
        end else if (run) begin
            case (st)
                ST_INIT:  if (last_rd) st <= ST_KEY1;
                ST_KEY1:  st <= ST_WAIT;
                ST_WAIT: begin
                    if (ad_fire) begin
                        st       <= ST_ADP;
                        ad_done  <= asc_ad_last | ~full;    // a short block ends the AD
                        pad_pend <= asc_ad_last & full;
                    end else if (ct_fire) begin
                        first_ct <= 1'b0;
                        ad_done  <= 1'b1;
                        if (full) begin
                            st       <= ST_CTP;
                            pad_pend <= asc_ct_last;
                        end else begin
                            st       <= ST_FINP;
                        end
                    end
                end
                ST_ADP:   if (last_rd) st <= pad_pend ? ST_ADPAD : ST_WAIT;
                ST_ADPAD: begin st <= ST_ADP; pad_pend <= 1'b0; end
                ST_CTP:   if (last_rd) st <= pad_pend ? ST_CTPAD : ST_WAIT;
                ST_CTPAD: begin st <= ST_FINP; pad_pend <= 1'b0; end
                ST_FINP:  if (last_rd) st <= ST_TAG;
                ST_TAG: begin
                    st       <= ST_IDLE;
                    asc_done <= 1'b1;
                    tag_ok   <= ({x4 ^ k1, x3 ^ k0} == asc_tag_in);
                end
                default:  st <= ST_IDLE;
            endcase
        end
    end

    // ------------------------------------------------------------------
    // 7. Plaintext output
    // ------------------------------------------------------------------
    wire pt_new = ct_fire & ~start & (asc_din_bytes != 5'd0);

    always @(posedge CLK) begin
        if (pt_new)
            asc_pt <= pt_d;
    end

    always @(posedge CLK) begin
        if (!RST_N)
            pt_vld_q <= 1'b0;
        else if (run)
            pt_vld_q <= pt_new;
    end

    assign asc_pt_valid = run & pt_vld_q;

endmodule

`default_nettype wire
