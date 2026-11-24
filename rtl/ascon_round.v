// ============================================================================
// ascon_round.v -- one round of the Ascon permutation (combinational)
//
// Block    : ASCON (weight decryption)
// Standard : NIST SP 800-232, Section 3 (Ascon-p). The same permutation is used
//            by Ascon-AEAD128, Ascon-Hash256 and Ascon-XOF128, so this module can
//            also be reused by the PUF key derivation.
//
// State    : 320 bits = five 64-bit words, s = {x0, x1, x2, x3, x4}
//            (x0 = s[319:256] ... x4 = s[63:0]), so a hex dump of s reads in the
//            same order as the golden model's trace.
// Round    : r = 0..11 is the round index of p12; p8 uses r = 4..11.
//            1. constant addition  x2 ^= {~r, r}     (0xF0, 0xE1, ..., 0x4B)
//            2. substitution layer the 5-bit S-box on all 64 columns at once,
//                                  written in the bitsliced form of the standard
//            3. linear layer       xi ^= ROR(xi, a) ^ ROR(xi, b)
// No clock and no reset: the caller registers the state.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module ascon_round (
    input  wire [319:0] s_in,   // {x0, x1, x2, x3, x4}
    input  wire [3:0]   r,      // round index 0..11
    output wire [319:0] s_out
);

    // rotate right by a constant amount: only wiring after synthesis
    function [63:0] ror;
        input [63:0] x;
        input integer n;
        begin
            ror = (x >> n) | (x << (64 - n));
        end
    endfunction

    wire [63:0] x0 = s_in[319:256];
    wire [63:0] x1 = s_in[255:192];
    wire [63:0] x2 = s_in[191:128];
    wire [63:0] x3 = s_in[127:64];
    wire [63:0] x4 = s_in[63:0];

    // ------------------------------------------------------------------
    // 1. Constant addition: c = {0xF - r, r} = {~r, r} in the low byte of x2
    // ------------------------------------------------------------------
    wire [63:0] x2c = x2 ^ {56'd0, ~r, r};

    // ------------------------------------------------------------------
    // 2. Substitution layer (bitsliced 5-bit S-box, as in SP 800-232)
    // ------------------------------------------------------------------
    wire [63:0] a0 = x0 ^ x4;
    wire [63:0] a1 = x1;
    wire [63:0] a2 = x2c ^ x1;
    wire [63:0] a3 = x3;
    wire [63:0] a4 = x4 ^ x3;

    wire [63:0] b0 = a0 ^ (~a1 & a2);
    wire [63:0] b1 = a1 ^ (~a2 & a3);
    wire [63:0] b2 = a2 ^ (~a3 & a4);
    wire [63:0] b3 = a3 ^ (~a4 & a0);
    wire [63:0] b4 = a4 ^ (~a0 & a1);

    wire [63:0] c0 = b0 ^ b4;
    wire [63:0] c1 = b1 ^ b0;
    wire [63:0] c2 = ~b2;
    wire [63:0] c3 = b3 ^ b2;
    wire [63:0] c4 = b4;

    // ------------------------------------------------------------------
    // 3. Linear diffusion layer
    // ------------------------------------------------------------------
    wire [63:0] d0 = c0 ^ ror(c0, 19) ^ ror(c0, 28);
    wire [63:0] d1 = c1 ^ ror(c1, 61) ^ ror(c1, 39);
    wire [63:0] d2 = c2 ^ ror(c2,  1) ^ ror(c2,  6);
    wire [63:0] d3 = c3 ^ ror(c3, 10) ^ ror(c3, 17);
    wire [63:0] d4 = c4 ^ ror(c4,  7) ^ ror(c4, 41);

    assign s_out = {d0, d1, d2, d3, d4};

endmodule

`default_nettype wire
