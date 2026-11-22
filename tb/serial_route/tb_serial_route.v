// ============================================================================
// tb_serial_route.v -- self-checking testbench for serial_route.v (block 01)
//
// serial_route is combinational, so every case is checked directly:
//   * all 256 opcodes x all 256 addresses x req_valid 0/1 x enroll_mode 0/1,
//     random ready / error / read data from every target (262,144 cases)
//   * enrollment mode: only RD_CSR, WR_CSR and RD_PUF reach a target; all other
//     opcodes ERROR with no target valid. Normal mode: RD_PUF ERROR, no valid
//   * RD_PUF with ADDR[7:5] != 0: ERROR and no host_p_valid
//   * exactly one target valid per known opcode, none for unknown ones, none
//     when req_valid = 0
//   * req_ready / req_error / rd_data come from the selected target only
//   * LOAD_H with an address above 63: req_error = 1 AND helper_valid = 0,
//     even when the PUF is ready and reports no error (2026-11-17 fix:
//     before it, address 64 reached the PUF as address 0)
//   * payload slices: LOAD_W DATA[15:0], LOAD_X DATA[7:0], LOAD_H DATA[15:0]
// Expected last line: "PASS: tb_serial_route ...".
// ============================================================================
`timescale 1ns/1ps

module tb_serial_route;

    parameter SEED = 101;

    reg         req_valid;
    reg  [7:0]  req_op, req_addr;
    reg  [31:0] req_wdata;
    wire        req_ready, req_error;
    wire [31:0] rd_data;
    wire        csr_valid, csr_write;
    wire [7:0]  csr_addr;
    wire [31:0] csr_wdata;
    reg         csr_ready, csr_error;
    reg  [31:0] csr_rdata;
    wire        host_w_valid;
    wire [7:0]  host_w_addr;
    wire [15:0] host_w_data;
    reg         host_w_ready, host_w_error;
    wire        host_x_valid;
    wire [7:0]  host_x_addr, host_x_data;
    reg         host_x_ready, host_x_error;
    wire        host_out_valid;
    wire [7:0]  host_out_addr;
    reg         host_out_ready, host_out_error;
    reg  [7:0]  out_rdata;
    wire        helper_valid;
    wire [5:0]  helper_addr;
    wire [15:0] helper_data;
    reg         helper_ready, helper_error;
    reg         enroll_mode;
    wire        host_p_valid;
    wire [4:0]  host_p_row;
    reg         host_p_ready, host_p_error;

    serial_route DUT (
        .req_valid      (req_valid),
        .req_op         (req_op),
        .req_addr       (req_addr),
        .req_wdata      (req_wdata),
        .req_ready      (req_ready),
        .req_error      (req_error),
        .rd_data        (rd_data),
        .csr_valid      (csr_valid),
        .csr_write      (csr_write),
        .csr_addr       (csr_addr),
        .csr_wdata      (csr_wdata),
        .csr_ready      (csr_ready),
        .csr_error      (csr_error),
        .csr_rdata      (csr_rdata),
        .host_w_valid   (host_w_valid),
        .host_w_addr    (host_w_addr),
        .host_w_data    (host_w_data),
        .host_w_ready   (host_w_ready),
        .host_w_error   (host_w_error),
        .host_x_valid   (host_x_valid),
        .host_x_addr    (host_x_addr),
        .host_x_data    (host_x_data),
        .host_x_ready   (host_x_ready),
        .host_x_error   (host_x_error),
        .host_out_valid (host_out_valid),
        .host_out_addr  (host_out_addr),
        .host_out_ready (host_out_ready),
        .host_out_error (host_out_error),
        .out_rdata      (out_rdata),
        .helper_valid   (helper_valid),
        .helper_addr    (helper_addr),
        .helper_data    (helper_data),
        .helper_ready   (helper_ready),
        .helper_error   (helper_error),
        .enroll_mode    (enroll_mode),
        .host_p_valid   (host_p_valid),
        .host_p_row     (host_p_row),
        .host_p_ready   (host_p_ready),
        .host_p_error   (host_p_error)
    );

    integer seed, errors, checks, op, a, v, m, n_bad_h, n_bad_p, n_mode_err;
    task chk;
        input            cond;
        input [8*72-1:0] msg;
        begin
            checks = checks + 1;
            if (cond !== 1'b1) begin
                errors = errors + 1;
                if (errors <= 30) $display("FAIL op %h addr %h valid %b enroll %b: %0s", req_op, req_addr, req_valid, enroll_mode, msg);
            end
        end
    endtask

    reg        e_ready, e_error, h_ok, p_ok, m_ok, go;
    reg [31:0] e_rd;
    initial begin
        seed = SEED; errors = 0; checks = 0; n_bad_h = 0; n_bad_p = 0; n_mode_err = 0;
        for (m = 0; m < 2; m = m + 1)
        for (op = 0; op < 256; op = op + 1)
        for (a = 0; a < 256; a = a + 1)
        for (v = 0; v < 2; v = v + 1) begin
            req_valid = v; req_op = op; req_addr = a; req_wdata = $random(seed); enroll_mode = m;
            host_p_ready = $random(seed); host_p_error = $random(seed);
            csr_ready = $random(seed); csr_error = $random(seed); csr_rdata = $random(seed);
            host_w_ready = $random(seed); host_w_error = $random(seed);
            host_x_ready = $random(seed); host_x_error = $random(seed);
            host_out_ready = $random(seed); host_out_error = $random(seed); out_rdata = $random(seed);
            helper_ready = $random(seed); helper_error = $random(seed);
            // the bug case: PUF ready, no PUF error, address above 63
            if (op == 6 && a >= 64) begin helper_ready = 1'b1; helper_error = 1'b0; end
            if (op == 7 && a >= 32) begin host_p_ready = 1'b1; host_p_error = 1'b0; end
            #1;
            h_ok = (a < 64);
            p_ok = (a < 32);
            m_ok = m ? (op == 1 || op == 2 || op == 7) : (op != 7);
            go   = v && m_ok;
            case (op)
                1, 2: begin e_ready = csr_ready;      e_error = csr_error;                   end
                3:    begin e_ready = host_w_ready;   e_error = host_w_error;                end
                4:    begin e_ready = host_x_ready;   e_error = host_x_error;                end
                5:    begin e_ready = host_out_ready; e_error = host_out_error;              end
                6:    begin e_ready = helper_ready;   e_error = helper_error | !h_ok;        end
                7:    begin e_ready = host_p_ready;   e_error = host_p_error | !p_ok;        end
                default: begin e_ready = 1'b0;        e_error = 1'b0;                        end
            endcase
            if (!m_ok) e_error = 1'b1;
            e_rd = (op == 2) ? csr_rdata : (op == 5) ? {24'd0, out_rdata} : 32'd0;
            chk(req_ready === e_ready, "req_ready");
            chk(req_error === e_error, "req_error");
            chk(rd_data   === e_rd,    "rd_data");
            chk(csr_valid      === (go && (op == 1 || op == 2)), "csr_valid");
            chk(host_w_valid   === (go && op == 3),              "host_w_valid");
            chk(host_x_valid   === (go && op == 4),              "host_x_valid");
            chk(host_out_valid === (go && op == 5),              "host_out_valid");
            chk(helper_valid   === (go && op == 6 && h_ok),      "helper_valid (LOAD_H address above 63 must not reach the PUF)");
            chk(host_p_valid   === (go && op == 7 && p_ok),      "host_p_valid (RD_PUF: enrollment mode and row 0..31 only)");
            if (op == 7) chk(host_p_row === a[4:0], "RD_PUF row");
            if (op == 7 && a >= 32 && v == 1 && m == 1) n_bad_p = n_bad_p + 1;
            if (v == 1 && !m_ok && op >= 1 && op <= 7) n_mode_err = n_mode_err + 1;
            if (op == 1 || op == 2) chk(csr_write === (op == 1) && csr_addr === a && csr_wdata === req_wdata, "csr fields");
            if (op == 3) chk(host_w_addr === a && host_w_data === req_wdata[15:0], "LOAD_W fields");
            if (op == 4) chk(host_x_addr === a && host_x_data === req_wdata[7:0],  "LOAD_X fields");
            if (op == 5) chk(host_out_addr === a,                                  "READ_OUT address");
            if (op == 6) chk(helper_addr === a[5:0] && helper_data === req_wdata[15:0], "LOAD_H fields");
            if (op == 6 && a >= 64 && v == 1 && m == 0) n_bad_h = n_bad_h + 1;
        end
        if (errors == 0)
            $display("PASS: tb_serial_route, 262144 cases (%0d bad LOAD_H, %0d bad RD_PUF addresses with the target ready, %0d wrong-mode commands), %0d checks, 0 errors",
                     n_bad_h, n_bad_p, n_mode_err, checks);
        else
            $display("FAIL: tb_serial_route, %0d errors in %0d checks", errors, checks);
        $finish;
    end

endmodule
