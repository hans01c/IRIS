// ============================================================================
// controller.v -- accelerator controller (block 03)
// Owner : Jiawei
//
// Decides which operation happens and when. One memory transaction at a
// time, always through the CIM interface (block 07). Addresses come from the
// AGU, data moves on its own paths; this block only holds the state.
//
// Job (codes 2..23, job_active = 1), started by an accepted START:
//   16 x  DA_REQ  -> DA_WAIT                    write DAMEM row k = {A1[k], A0[k]}
//    8 x  DOT_INIT                              clear the CCU, q = 7      (slot s)
//         8 x  W_REQ -> W_WAIT                  read weight row 8j + q
//              P_REQ -> MAC_WAIT                compute group g, one CCU update
//         LO_WREQ -> LO_WWAIT -> HI_WREQ -> HI_WWAIT   store the 32-bit sum
//         DOT_NEXT                              next slot
//         POST_INIT
//    8 x  LO_RREQ -> LO_RWAIT -> HI_RREQ -> HI_RWAIT   read the sum back
//         POST_REQ -> POST_WAIT -> POST_NEXT    bias / ReLU / shift, byte stored
//         PUBLISH -> FINISH                     8 bytes visible, DONE
// Outside a job:
//   IDLE         accepts START, LOAD_X (input buffer), LOAD_W, READ_OUT
//   HOST_W_WAIT  one weight-row write is running (service_busy = 1)
//   FAULT        after any error response; only RST_N leaves
//
// Handshakes: a request leaves its REQ state only on the edge it is accepted
// (valid & ready); a WAIT state never repeats the request and leaves only on
// the accepted response. An error response always goes to FAULT and causes no
// index step, no commit and no publication.
//
// Parameter SECURE (weights and power-up):
//   0  plaintext bring-up: an accepted LOAD_W is written straight into the
//      weight SRAM (CI takes DATA[15:0] on the same edge) -> HOST_W_WAIT.
//      This matches rtl/cim_if.v as it is today (host_w_data input).
//   1  team decision of 10/30 and the 11/11 proposal:
//      power-up  PUF_EVAL (one puf_start pulse) -> KEY_RECON (wait for
//                key_valid, or ecc_fail -> FAULT) -> IDLE. No CI request
//                is made in these states: 07 belongs to the PUF.
//      LOAD_W    is ciphertext for ASCON: accepted in IDLE when ASCON can take
//                a word; order checked with CT_COUNT; no memory request.
//      weights   for every decrypted word (asc_w_valid) one WS WRITE at row
//                W_COUNT -> HOST_W_WAIT; asc_w_accept on the edge 07 takes it.
//      AUTH      after row 31: wait for asc_done; tag_ok -> IDLE and the
//                weights may be used; otherwise ZEROIZE: 32 WS WRITEs of 0
//                (zeroize = 1) and then FAULT with auth_error.
//      START     needs authenticated weights.
//      KEY_RECON has no timeout on purpose: puf_ctrl first waits for the 64
//      LOAD_H helper words, so when key_valid arrives depends on the host.
//      puf_ctrl turns any puf_rsp_error into ecc_fail (Alex, 2026-11-17), so
//      the controller cannot hang there.
//      ASCON handshake confirmed by Ana (2026-11-17); asc_ct_last is
//      produced but not needed by her block (it counts 32 words itself).
//   ENROLL (SECURE = 1, team decision of 2026-11-17, no extra pad): the
//      TEST_SCAN pad is a reset-time strap. While RST_N is low, ENROLL_Q
//      takes TEST_SCAN; after reset it holds until the next reset, whatever
//      TEST_SCAN does. Host: hold TEST_SCAN = 1 through the whole reset pulse,
//      release RST_N, then drop TEST_SCAN to 0 (until then everything is held,
//      as in any TEST_SCAN period) and use the serial port. Opening enrollment
//      therefore needs a chip pin, not just the serial bus (threat model: the
//      attacker controls the serial bus). With ENROLL_Q = 1, PUF_EVAL
//      goes to the ENROLL state instead of KEY_RECON and gives no puf_start,
//      so puf_ctrl never builds a key. In ENROLL the only work is RD_PUF
//      (opcode 07): each accepted RD_PUF is one puf_raw_req pulse with its
//      row; puf_ctrl evaluates that row once through 07 / 08 and returns 16
//      raw bits (puf_raw_valid), which block 02 keeps in CSR PUF_RAW. No CI
//      request is made in ENROLL, so 08's PF_LOCK is never set. In enrollment
//      mode only RD_PUF, RD_CSR and WR_CSR are accepted (serial_route), and a
//      WR_CSR that sets START is ERROR (csr.v); RD_PUF is ERROR in normal
//      mode. service_busy is 0 in ENROLL so CSR writes work. ecc_fail in
//      ENROLL (07 reported an error) -> FAULT.
//      Only RST_N leaves ENROLL.
//
// Storage: STATE_REG 5 bits (+ AUTH_OK_Q, AUTH_ERR_Q, W_BATCH_Q, ENROLL_Q
//          when SECURE = 1).
// Reset: synchronous, active-low RST_N. TEST_SCAN = 1 holds the state and
// forces every valid / ready / event output low.
// ============================================================================
`timescale 1ns/1ps
`default_nettype none

module controller #(
    parameter SECURE = 1
)(
    input  wire        CLK,
    input  wire        RST_N,           // synchronous, active-low
    input  wire        TEST_SCAN,
    // ---- block 02 (CSR) ----
    input  wire        start_fire,      // accepted START (already qualified by start_ready)
    input  wire        done_flag,
    input  wire        error_flag,
    output wire        start_ready,
    output wire        job_active,      // state codes 2..23
    output wire        service_busy,
    output wire        job_done,        // one pulse, in FINISH
    output wire        error_event,     // one pulse, on the edge that enters FAULT
    output wire        dot_commit,      // both DOMEM halves of one sum written
    output wire        wait_tick,       // a job clock spent waiting
    output wire [7:0]  state_code,      // {3'b000, STATE_REG}
    output wire        input_ready,
    output wire        weights_ready,
    output wire        output_ready,
    output wire        nt_lock,         // NONCE / TAG may not be written now
    output wire        auth_error,      // tag mismatch (sticky until reset)
    // ---- serial routing ----
    input  wire        host_w_valid,
    input  wire [7:0]  host_w_addr,
    output wire        host_w_ready,
    output wire        host_w_error,
    input  wire        host_x_valid,
    output wire        host_x_ready,
    output wire        host_x_error,
    output wire        in_write_valid,
    output wire        host_out_ready,
    output wire        host_out_error,
    // ---- block 04 (AGU) ----
    input  wire        weights_complete,
    input  wire        w_load_addr_ok,
    input  wire        w_last,
    input  wire        host_out_addr_ok,
    input  wire        last_row,
    input  wire        first_q,
    input  wire        last_q,
    input  wire        last_slot,
    output wire        job_init,
    output wire        row_step,
    output wire        plane_init,
    output wire        q_step,
    output wire        slot_step,
    output wire        post_init,
    output wire        w_load_restart,
    output wire        w_load_step,
    output wire        ct_step,
    output wire        invalidate_job,  // 1 for as long as the state is FAULT
    output wire        half_sel,
    output wire        w_wr_sel,
    output wire        host_out_sel,
    // ---- blocks 05 / 06 ----
    input  wire        input_bank_ready,
    input  wire        in_write_ready,
    input  wire        in_write_error,
    input  wire        fmt_row_valid,
    output wire        input_lock,
    output wire        input_release,
    output wire        format_en,
    output wire        row_accept,
    // ---- block 07 (CIM interface) ----
    input  wire        ci_req_ready,
    input  wire        ci_rsp_valid,
    input  wire        ci_rsp_error,
    input  wire        ci_idle,
    input  wire        raw_valid,
    output wire        ci_req_valid,
    output wire        ci_rsp_ready,
    output wire [1:0]  ci_target,       // 00 WS / 01 DAMEM / 10 DOMEM
    output wire [1:0]  ci_op,           // 00 READ / 01 WRITE / 10 COMPUTE
    // ---- block 11 (CCU) ----
    input  wire        ccu_prod_ready,
    input  wire        mac_fire,
    output wire        acc_clear,
    output wire        mac_en,
    output wire        ccu_first,
    output wire        ccu_sub,
    // ---- blocks 13 / 14 ----
    input  wire        post_req_ready,
    input  wire        post_rsp_valid,
    input  wire        post_rsp_error,
    input  wire        out_can_start,
    input  wire        out_publish_ready,
    input  wire        out_valid,
    output wire        post_req_valid,
    output wire        post_rsp_ready,
    output wire        out_begin_job,
    output wire        out_publish_valid,
    output wire        out_invalidate,
    // ---- pad ----
    output wire        DONE_IRQ,
    // ---- security (used when SECURE = 1; tie the inputs to 0 otherwise) ----
    input  wire        key_valid,       // PUF: key ready (level)
    input  wire        ecc_fail,        // PUF: key cannot be made (level)
    input  wire        asc_ct_ready,    // ASCON can take a ciphertext word now
    input  wire        asc_w_valid,     // ASCON offers a decrypted 16-bit word (held)
    input  wire        asc_done,        // ASCON: tag check finished (level, until asc_start)
    input  wire        tag_ok,          // ASCON: tag matched (valid with asc_done)
    output wire        puf_start,       // one pulse after reset
    output wire        asc_start,       // accepted LOAD_W with address 0: new batch
    output wire        asc_ct_valid,    // accepted LOAD_W: ciphertext word on host_w_data
    output wire        asc_ct_last,     // ... and it is word 31
    output wire        asc_w_accept,    // 07 took the decrypted word on this edge
    output wire        zeroize,         // 07 must write 0 (ZEROIZE)
    // ---- enrollment (SECURE = 1; tie the inputs to 0 otherwise). Strap: TEST_SCAN during reset ----
    output wire        enroll_mode,     // to puf_ctrl, serial_route, CSR: level, fixed until the next reset
    input  wire        host_p_valid,    // serial: RD_PUF of row host_p_row
    input  wire [4:0]  host_p_row,
    output wire        host_p_ready,
    output wire        host_p_error,
    output wire        puf_raw_req,     // to puf_ctrl: one pulse = evaluate row puf_raw_row once
    output wire [4:0]  puf_raw_row,
    input  wire        puf_raw_ready    // puf_ctrl can start a raw evaluation now
);

    localparam [4:0] IDLE = 5'd0,       HOST_W_WAIT = 5'd1, DA_REQ = 5'd2,     DA_WAIT = 5'd3,
                     DOT_INIT = 5'd4,   W_REQ = 5'd5,       W_WAIT = 5'd6,     P_REQ = 5'd7,
                     MAC_WAIT = 5'd8,   LO_WREQ = 5'd9,     LO_WWAIT = 5'd10,  HI_WREQ = 5'd11,
                     HI_WWAIT = 5'd12,  DOT_NEXT = 5'd13,   POST_INIT = 5'd14, LO_RREQ = 5'd15,
                     LO_RWAIT = 5'd16,  HI_RREQ = 5'd17,    HI_RWAIT = 5'd18,  POST_REQ = 5'd19,
                     POST_WAIT = 5'd20, POST_NEXT = 5'd21,  PUBLISH = 5'd22,   FINISH = 5'd23,
                     FAULT = 5'd24,
                     // security states (SECURE = 1 only)
                     PUF_EVAL = 5'd25,  KEY_RECON = 5'd26,  AUTH = 5'd27,
                     ZERO_REQ = 5'd28,  ZERO_WAIT = 5'd29, ENROLL_ST = 5'd30;

    localparam [1:0] T_WS = 2'b00, T_DA = 2'b01, T_DM = 2'b10;
    localparam [1:0] OP_RD = 2'b00, OP_WR = 2'b01, OP_CMP = 2'b10;

    localparam [0:0] SEC = (SECURE != 0);

    reg [4:0] STATE_REG;
    reg       AUTH_OK_Q;                // SECURE: the loaded weights passed the tag check
    reg       AUTH_ERR_Q;               // SECURE: a tag check failed
    reg       W_BATCH_Q;                // SECURE: a weight batch is between its first LOAD_W and AUTH
    reg       ENROLL_Q;                 // SECURE: TEST_SCAN as it was during reset (strap)

    wire run = RST_N & ~TEST_SCAN;

    // ------------------------------------------------------------------
    // 1. State decode
    // ------------------------------------------------------------------
    wire s_idle      = (STATE_REG == IDLE);
    wire s_hostw     = (STATE_REG == HOST_W_WAIT);
    wire s_da_req    = (STATE_REG == DA_REQ);
    wire s_da_wait   = (STATE_REG == DA_WAIT);
    wire s_dot_init  = (STATE_REG == DOT_INIT);
    wire s_w_req     = (STATE_REG == W_REQ);
    wire s_w_wait    = (STATE_REG == W_WAIT);
    wire s_p_req     = (STATE_REG == P_REQ);
    wire s_mac_wait  = (STATE_REG == MAC_WAIT);
    wire s_lo_wreq   = (STATE_REG == LO_WREQ);
    wire s_lo_wwait  = (STATE_REG == LO_WWAIT);
    wire s_hi_wreq   = (STATE_REG == HI_WREQ);
    wire s_hi_wwait  = (STATE_REG == HI_WWAIT);
    wire s_dot_next  = (STATE_REG == DOT_NEXT);
    wire s_post_init = (STATE_REG == POST_INIT);
    wire s_lo_rreq   = (STATE_REG == LO_RREQ);
    wire s_lo_rwait  = (STATE_REG == LO_RWAIT);
    wire s_hi_rreq   = (STATE_REG == HI_RREQ);
    wire s_hi_rwait  = (STATE_REG == HI_RWAIT);
    wire s_post_req  = (STATE_REG == POST_REQ);
    wire s_post_wait = (STATE_REG == POST_WAIT);
    wire s_post_next = (STATE_REG == POST_NEXT);
    wire s_publish   = (STATE_REG == PUBLISH);
    wire s_finish    = (STATE_REG == FINISH);
    wire s_fault     = (STATE_REG == FAULT);
    wire s_puf_eval  = SEC & (STATE_REG == PUF_EVAL);
    wire s_key_recon = SEC & (STATE_REG == KEY_RECON);
    wire s_auth      = SEC & (STATE_REG == AUTH);
    wire s_zero_req  = SEC & (STATE_REG == ZERO_REQ);
    wire s_zero_wait = SEC & (STATE_REG == ZERO_WAIT);
    wire s_enroll    = SEC & (STATE_REG == ENROLL_ST);

    // job REQ states that talk to the CI, and all states that wait for a CI response
    wire s_job_ci_req = s_w_req | s_p_req | s_lo_wreq | s_hi_wreq | s_lo_rreq | s_hi_rreq;
    wire s_ci_wait    = s_hostw | s_da_wait | s_w_wait | s_lo_wwait | s_hi_wwait |
                        s_lo_rwait | s_hi_rwait | s_zero_wait;

    assign state_code   = {3'b000, STATE_REG};
    assign job_active   = (STATE_REG >= DA_REQ) && (STATE_REG <= FINISH);
    assign service_busy = s_hostw | s_puf_eval | s_key_recon | s_auth | s_zero_req | s_zero_wait;

    // ------------------------------------------------------------------
    // 2. Host commands (answered on serial edge 49, same clock)
    // ------------------------------------------------------------------
    // LOAD_W
    assign host_w_error = ~w_load_addr_ok;
    assign host_w_ready = run & s_idle &
                          (SEC ? (asc_ct_ready & ~asc_w_valid) : ci_req_ready);
    wire   w_accept     = host_w_valid & host_w_ready & ~host_w_error;
    wire   w_first      = (host_w_addr == 8'd0);        // address 0 starts a new batch

    // LOAD_X: straight into the input buffer, no wait state
    assign host_x_error   = in_write_error;
    assign host_x_ready   = run & s_idle & in_write_ready;
    assign in_write_valid = run & s_idle & host_x_valid;

    // RD_PUF: only in the ENROLL state, when puf_ctrl can start an evaluation
    assign enroll_mode  = SEC & ENROLL_Q;
    assign host_p_error = ~s_enroll | key_valid;
    assign host_p_ready = run & s_enroll & puf_raw_ready;
    assign puf_raw_req  = host_p_valid & host_p_ready & ~host_p_error;
    assign puf_raw_row  = host_p_row;

    // READ_OUT: only while idle (the AGU's out_addr then follows the host)
    assign host_out_error = ~host_out_addr_ok;
    assign host_out_ready = run & s_idle & out_valid;
    assign host_out_sel   = s_idle;

    // START
    wire   weights_ok   = weights_complete & (SEC ? (AUTH_OK_Q & ~asc_w_valid) : 1'b1);
    assign start_ready  = run & s_idle & ci_idle & weights_ok & input_bank_ready & out_can_start;
    wire   start_go     = run & s_idle & start_fire;

    assign job_init      = start_go;
    assign input_lock    = start_go;
    assign out_begin_job = start_go;

    // ------------------------------------------------------------------
    // 3. CIM interface requests and responses
    // ------------------------------------------------------------------
    // weight write issued from IDLE: plaintext LOAD_W (SECURE = 0) or an ASCON word (SECURE = 1)
    wire idle_w_req = s_idle & (SEC ? (asc_w_valid & ~weights_complete)
                                    : (host_w_valid & w_load_addr_ok));

    assign ci_req_valid = run & (idle_w_req | (s_da_req & fmt_row_valid) | s_job_ci_req | s_zero_req);

    assign ci_target = (s_da_req | s_p_req)                          ? T_DA :
                       (s_lo_wreq | s_hi_wreq | s_lo_rreq | s_hi_rreq) ? T_DM : T_WS;
    assign ci_op     = s_p_req                                        ? OP_CMP :
                       (s_w_req | s_lo_rreq | s_hi_rreq)              ? OP_RD  : OP_WR;

    assign ci_rsp_ready = run & (s_mac_wait ? (ci_rsp_error | ccu_prod_ready) : s_ci_wait);

    wire ci_req_fire = ci_req_valid & ci_req_ready;
    wire ci_rsp_fire = ci_rsp_valid & ci_rsp_ready;
    wire rsp_ok      = ci_rsp_fire & ~ci_rsp_error;
    wire rsp_bad     = ci_rsp_fire &  ci_rsp_error;

    assign half_sel = s_hi_wreq | s_hi_wwait | s_hi_rreq | s_hi_rwait;
    assign w_wr_sel = ~job_active;                      // weight writes happen only outside a job

    assign format_en  = run & s_da_req;
    assign row_accept = s_da_req & ci_req_fire;

    // ------------------------------------------------------------------
    // 4. CCU
    // ------------------------------------------------------------------
    assign acc_clear = run & s_dot_init;
    assign mac_en    = run & s_mac_wait;                // state permission, not mac_fire
    assign ccu_first = first_q;                         // q = 7: A = S
    assign ccu_sub   = ~first_q;                        // q = 6..0: A = 2A - S

    // a good COMPUTE response must be the edge on which the CCU updates
    wire mac_ok  = s_mac_wait & rsp_ok &  mac_fire;
    wire mac_bad = s_mac_wait & rsp_ok & ~mac_fire;     // protocol error -> FAULT

    // ------------------------------------------------------------------
    // 5. Post-processing and output bank
    // ------------------------------------------------------------------
    assign post_req_valid    = run & s_post_req & raw_valid & ci_idle;
    wire   post_req_fire     = post_req_valid & post_req_ready;
    assign post_rsp_ready    = run & s_post_wait;
    wire   post_rsp_fire     = post_rsp_valid & post_rsp_ready;
    assign out_publish_valid = run & s_publish;
    wire   publish_fire      = out_publish_valid & out_publish_ready;

    // ------------------------------------------------------------------
    // 6. Next state
    // ------------------------------------------------------------------
    reg [4:0] state_d;
    always @* begin
        state_d = STATE_REG;
        case (STATE_REG)
            IDLE: begin
                if (start_go)                    state_d = DA_REQ;
                else if (idle_w_req & ci_req_fire) state_d = HOST_W_WAIT;
            end
            HOST_W_WAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = (SEC & w_last) ? AUTH : IDLE;
            end
            DA_REQ:      if (ci_req_fire)        state_d = DA_WAIT;
            DA_WAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = last_row ? DOT_INIT : DA_REQ;
            end
            DOT_INIT:                            state_d = W_REQ;
            W_REQ:       if (ci_req_fire)        state_d = W_WAIT;
            W_WAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = P_REQ;
            end
            P_REQ:       if (ci_req_fire)        state_d = MAC_WAIT;
            MAC_WAIT: begin
                if (rsp_bad | mac_bad)           state_d = FAULT;
                else if (mac_ok)                 state_d = last_q ? LO_WREQ : W_REQ;
            end
            LO_WREQ:     if (ci_req_fire)        state_d = LO_WWAIT;
            LO_WWAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = HI_WREQ;
            end
            HI_WREQ:     if (ci_req_fire)        state_d = HI_WWAIT;
            HI_WWAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = DOT_NEXT;
            end
            DOT_NEXT:                            state_d = last_slot ? POST_INIT : DOT_INIT;
            POST_INIT:                           state_d = LO_RREQ;
            LO_RREQ:     if (ci_req_fire)        state_d = LO_RWAIT;
            LO_RWAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = HI_RREQ;
            end
            HI_RREQ:     if (ci_req_fire)        state_d = HI_RWAIT;
            HI_RWAIT: begin
                if (rsp_bad)                     state_d = FAULT;
                else if (rsp_ok)                 state_d = POST_REQ;
            end
            POST_REQ:    if (post_req_fire)      state_d = POST_WAIT;
            POST_WAIT: begin
                if (post_rsp_fire)               state_d = post_rsp_error ? FAULT : POST_NEXT;
            end
            POST_NEXT:                           state_d = last_slot ? PUBLISH : LO_RREQ;
            PUBLISH:     if (publish_fire)       state_d = FINISH;
            FINISH:                              state_d = IDLE;
            FAULT:                               state_d = FAULT;       // only RST_N leaves
            PUF_EVAL:                            state_d = !SEC ? FAULT : (ENROLL_Q ? ENROLL_ST : KEY_RECON);
            ENROLL_ST: begin
                if (!SEC)                        state_d = FAULT;
                else if (ecc_fail)               state_d = FAULT;   // only RST_N leaves ENROLL otherwise
            end
            KEY_RECON: begin
                if (!SEC)                        state_d = FAULT;
                else if (ecc_fail)               state_d = FAULT;
                else if (key_valid)              state_d = IDLE;
            end
            AUTH: begin
                if (!SEC)                        state_d = FAULT;
                else if (asc_done)               state_d = tag_ok ? IDLE : ZERO_REQ;
            end
            ZERO_REQ: begin
                if (!SEC)                        state_d = FAULT;
                else if (ci_req_fire)            state_d = ZERO_WAIT;
            end
            ZERO_WAIT: begin
                if (!SEC)                        state_d = FAULT;
                else if (rsp_bad)                state_d = FAULT;
                else if (rsp_ok)                 state_d = w_last ? FAULT : ZERO_REQ;
            end
            default:                             state_d = FAULT;       // illegal code
        endcase
    end

    // ------------------------------------------------------------------
    // 7. Events (each is one clock, on the edge of its accepted handshake)
    // ------------------------------------------------------------------
    wire auth_pass = run & s_auth & asc_done &  tag_ok;
    wire auth_fail = run & s_auth & asc_done & ~tag_ok;

    assign row_step       = s_da_wait & rsp_ok;
    assign plane_init     = run & s_dot_init;
    assign q_step         = mac_ok & ~last_q;
    assign dot_commit     = s_hi_wwait & rsp_ok;
    assign slot_step      = run & (s_dot_next | s_post_next) & ~last_slot;
    assign post_init      = run & s_post_init;
    assign job_done       = run & s_finish;
    assign input_release  = run & s_finish;

    assign w_load_step    = (s_hostw | s_zero_wait) & rsp_ok;
    assign ct_step        = w_accept;
    assign w_load_restart = (w_accept & w_first) | auth_fail;

    assign error_event    = run & ~s_fault & (state_d == FAULT);
    assign invalidate_job = run & s_fault;
    assign out_invalidate = run & s_fault;

    // a job clock spent waiting: a request not yet accepted or a response not yet there
    assign wait_tick = run & (((s_da_req | s_job_ci_req) & ~ci_req_fire) |
                              ((s_da_wait | s_w_wait | s_mac_wait | s_lo_wwait | s_hi_wwait |
                                s_lo_rwait | s_hi_rwait) & ~ci_rsp_fire) |
                              (s_post_req  & ~post_req_fire) |
                              (s_post_wait & ~post_rsp_fire) |
                              (s_publish   & ~publish_fire));

    // ------------------------------------------------------------------
    // 8. Status
    // ------------------------------------------------------------------
    assign input_ready   = input_bank_ready;
    assign weights_ready = weights_ok;
    assign output_ready  = out_valid;
    assign DONE_IRQ      = (done_flag | error_flag) & ~TEST_SCAN;

    // ------------------------------------------------------------------
    // 9. Security outputs (all 0 when SECURE = 0)
    // ------------------------------------------------------------------
    assign puf_start    = run & s_puf_eval & ~ENROLL_Q;
    assign asc_ct_valid = SEC & w_accept;
    assign asc_ct_last  = SEC & w_accept & (host_w_addr == 8'd31);
    assign asc_start    = SEC & w_accept & w_first;
    assign asc_w_accept = SEC & idle_w_req & ci_req_fire;
    assign zeroize      = s_zero_req | s_zero_wait;
    assign nt_lock      = SEC & W_BATCH_Q;
    assign auth_error   = SEC & AUTH_ERR_Q;

    // ------------------------------------------------------------------
    // 10. Registers
    // ------------------------------------------------------------------
    // synopsys sync_set_reset "RST_N"
    always @(posedge CLK) begin
        if (!RST_N) begin
            STATE_REG  <= SEC ? PUF_EVAL : IDLE;
            AUTH_OK_Q  <= 1'b0;
            AUTH_ERR_Q <= 1'b0;
            W_BATCH_Q  <= 1'b0;
            ENROLL_Q   <= SEC & TEST_SCAN;      // strap: the mode is chosen during reset only
        end else if (!TEST_SCAN) begin
            STATE_REG <= state_d;
            if (SEC) begin
                // weights are usable from a passed tag check until the next LOAD_W or a fault
                if (w_accept || s_fault)   AUTH_OK_Q <= 1'b0;
                else if (auth_pass)        AUTH_OK_Q <= 1'b1;
                if (auth_fail)             AUTH_ERR_Q <= 1'b1;
                // NONCE / TAG are frozen from the first LOAD_W of a batch until its tag check
                if (auth_pass || auth_fail || s_fault) W_BATCH_Q <= 1'b0;
                else if (w_accept)                     W_BATCH_Q <= 1'b1;
            end
        end
    end

    // ------------------------------------------------------------------
    // 11. Simulation-only checks (ignored by synthesis)
    // ------------------------------------------------------------------
    // synopsys translate_off
    always @(posedge CLK) begin
        if (RST_N === 1'b1 && TEST_SCAN === 1'b0) begin
            if (mac_fire === 1'b1 && !s_mac_wait)
                $display("ERROR controller %0t: mac_fire outside MAC_WAIT (state %0d)", $time, STATE_REG);
            if (ci_rsp_valid === 1'b1 && !(s_ci_wait || s_mac_wait))
                $display("ERROR controller %0t: CI response in state %0d, where none is expected", $time, STATE_REG);
            if (start_fire === 1'b1 && !start_ready)
                $display("ERROR controller %0t: start_fire without start_ready", $time);
            if (STATE_REG > ENROLL_ST || (!SEC && STATE_REG > FAULT))
                $display("ERROR controller %0t: illegal state code %0d", $time, STATE_REG);
        end
    end
    // synopsys translate_on

endmodule

`default_nettype wire
