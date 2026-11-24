// ============================================================================
// puf_ascon.v -- PUF control + ASCON core as one block
//
// Blocks   : PUF control and key, ASCON
// Why one block: the 128-bit key becomes an internal net (it never appears in
// the top-level routing), and the KDF of the PUF reuses the ASCON permutation
// instead of a second copy. RTL stays as separate modules (puf_ctrl,
// ascon_dec, ascon_round); this file only connects them.
//
// Who drives the ASCON core
//   boot = ~key_valid.
//   boot = 1: puf_ctrl owns the core. It runs it once for the KDF with
//             key = S, nonce = KDF_NONCE, no AD, one 16-byte zero block.
//             All ASCON outputs of this block stay 0; the controller's ASCON
//             inputs are ignored. If ecc_fail = 1 the block stays like this
//             (no key, no decryption) until reset.
//   boot = 0: the controller owns the core, exactly as on the ascon_dec ports.
//
// Key safety
//   * key goes only from puf_ctrl to the core.
//   * During the KDF the core's plaintext output is K. asc_pt of this block
//     stays 0 until the first plaintext of a controller run (pt_open), so K is
//     never on an output, even though the core keeps it in asc_pt until the
//     first ciphertext block of the controller.
//   * asc_done / tag_ok are shown only for runs the controller started
//     (ext_run), so the KDF run is never reported as a failed decryption.
//
// Reset: synchronous, active-low RST_N (team spec). TEST_SCAN = 1 holds every
// register (here and in both sub-blocks). All three modules carry the
// sync_set_reset directive (see puf_ctrl.v). puf_ctrl and the core watch each
// other's outputs through the boot muxes, so a reset that stays X in one of
// them in gate-level simulation would keep the other one X too.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none   // a typo in a net name becomes a compile error

module puf_ascon #(
    parameter integer E = 7                     // TMV evaluations per row
)(
    input  wire         CLK,
    input  wire         RST_N,
    input  wire         TEST_SCAN,
    // controller: PUF
    input  wire         puf_start,
    output wire         key_valid,
    output wire         ecc_fail,
    output wire         puf_busy,
    output wire         puf_kdf,        // the KDF has started, key not ready yet (11/13)
    // B08 / weight SRAM in PUF mode
    output wire         puf_req_valid,
    output wire [4:0]   puf_req_row,
    input  wire         puf_req_ready,
    input  wire         puf_rsp_valid,
    input  wire [15:0]  puf_rsp_data,
    output wire         puf_rsp_ready,
    // serial: helper data
    input  wire         helper_valid,
    input  wire [15:0]  helper_data,
    output wire         helper_ready,
    // controller / serial / config: ASCON (same meaning as on ascon_dec)
    input  wire         asc_start,
    input  wire [127:0] asc_nonce,
    input  wire [127:0] asc_tag_in,
    input  wire         asc_ad_valid,
    input  wire         asc_ad_last,
    input  wire         asc_ct_valid,
    input  wire         asc_ct_last,
    input  wire [127:0] asc_din,
    input  wire [4:0]   asc_din_bytes,
    output wire         asc_ready,
    output wire         asc_pt_valid,
    output wire [127:0] asc_pt,
    output wire         asc_done,
    output wire         tag_ok
);

    // RST_N is a synchronous reset (same directive and reason as in puf_ctrl.v)
    // synopsys sync_set_reset "RST_N"

    // "PUF-KDF/ASCON v1" as 16 bytes, byte 0 in bits [7:0] (little-endian)
    localparam [127:0] KDF_NONCE = 128'h3176204E4F4353412F46444B2D465550;

    wire run  = ~TEST_SCAN;
    wire boot = ~key_valid;

    // ------------------------------------------------------------------
    // 1. PUF control
    // ------------------------------------------------------------------
    wire [127:0] key;
    wire         kdf_start, kdf_ct_valid;
    wire         c_ready, c_pt_valid, c_done, c_tag_ok;
    wire [127:0] c_pt;

    puf_ctrl #(.E(E)) u_puf (
        .CLK           (CLK),
        .RST_N         (RST_N),
        .TEST_SCAN     (TEST_SCAN),
        .puf_start     (puf_start),
        .puf_req_valid (puf_req_valid),
        .puf_req_row   (puf_req_row),
        .puf_req_ready (puf_req_ready),
        .puf_rsp_valid (puf_rsp_valid),
        .puf_rsp_data  (puf_rsp_data),
        .puf_rsp_ready (puf_rsp_ready),
        .helper_valid  (helper_valid),
        .helper_data   (helper_data),
        .helper_ready  (helper_ready),
        .kdf_start     (kdf_start),
        .kdf_ct_valid  (kdf_ct_valid),
        .asc_ready     (c_ready),
        .asc_done      (c_done),
        .asc_pt        (c_pt),
        .key           (key),
        .key_valid     (key_valid),
        .ecc_fail      (ecc_fail),
        .puf_busy      (puf_busy)
    );

    // ------------------------------------------------------------------
    // 2. ASCON core inputs: puf_ctrl during boot, the controller after
    // ------------------------------------------------------------------
    ascon_dec u_asc (
        .CLK           (CLK),
        .RST_N         (RST_N),
        .TEST_SCAN     (TEST_SCAN),
        .asc_start     (boot ? kdf_start    : asc_start),
        .key           (key),
        .asc_nonce     (boot ? KDF_NONCE    : asc_nonce),
        .asc_tag_in    (asc_tag_in),
        .asc_ad_valid  (boot ? 1'b0         : asc_ad_valid),
        .asc_ad_last   (asc_ad_last),
        .asc_ct_valid  (boot ? kdf_ct_valid : asc_ct_valid),
        .asc_ct_last   (boot ? 1'b1         : asc_ct_last),
        .asc_din       (boot ? 128'd0       : asc_din),
        .asc_din_bytes (boot ? 5'd16        : asc_din_bytes),
        .asc_ready     (c_ready),
        .asc_pt_valid  (c_pt_valid),
        .asc_pt        (c_pt),
        .asc_done      (c_done),
        .tag_ok        (c_tag_ok)
    );

    // ------------------------------------------------------------------
    // 3. Outputs to the controller
    // ------------------------------------------------------------------
    reg ext_run;    // the controller has started a decryption since reset
    reg pt_open;    // the core's asc_pt now holds a controller plaintext
    reg kdf_seen;   // puf_ctrl has started the KDF (11/13, for the controller's KEY_RECON)

    always @(posedge CLK) begin
        if (!RST_N) begin
            ext_run  <= 1'b0;
            pt_open  <= 1'b0;
            kdf_seen <= 1'b0;
        end else if (run) begin
            if (~boot & asc_start)  ext_run  <= 1'b1;
            if (~boot & c_pt_valid) pt_open  <= 1'b1;
            if (kdf_start)          kdf_seen <= 1'b1;
        end
    end

    assign puf_kdf = kdf_seen & boot;

    wire pt_show = pt_open | (~boot & c_pt_valid);

    assign asc_ready    = ~boot & c_ready;
    assign asc_pt_valid = ~boot & c_pt_valid;
    assign asc_pt       = pt_show ? c_pt : 128'd0;
    assign asc_done     = ext_run & c_done;
    assign tag_ok       = ext_run & c_tag_ok;

endmodule

`default_nettype wire
