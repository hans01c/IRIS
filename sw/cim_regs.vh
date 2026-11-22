// ============================================================================
// cim_regs.vh -- register and command numbers for the testbench host
// Owner : Jiawei. Matches rtl/csr.v and rtl/serial_route.v (blocks 01, 02).
// `include inside a module (localparams only).
// ============================================================================
// Commands (OP byte): 01 WR_CSR, 02 RD_CSR, 03 LOAD_W, 04 LOAD_X, 05 READ_OUT,
//   06 LOAD_H, 07 RD_PUF (enrollment only: ADDR[4:0] = row; poll STATUS bit 19,
//   then RD_CSR PUF_RAW). Enrollment mode = TEST_SCAN held high through the
//   whole reset pulse (strap; drop it after RST_N rises, then use the serial
//   port). In enrollment mode only RD_CSR, WR_CSR (START -> ERROR) and RD_PUF
//   are accepted; in normal mode RD_PUF answers ERROR. On the board, TEST_SCAN
//   must be tied low after enrollment (a floating pin could boot into it).
// CSR index (ADDR byte of WR_CSR / RD_CSR)
localparam [7:0] REG_CONTROL = 8'h00,   // W1: bit0 START, bit1 CLEAR_STATUS; reads 0
                 REG_STATUS  = 8'h01,   // RO
                 REG_FORMAT  = 8'h02,   // RO 0x00200808
                 REG_CYCLE   = 8'h03,   // RO
                 REG_MAC     = 8'h04,   // RO
                 REG_STALL   = 8'h05,   // RO
                 REG_SHAPE   = 8'h06,   // RO 0x08040210
                 REG_PUF_RAW = 8'h07,   // RO {11'b0, row[4:0], bits[15:0]} of the last RD_PUF (enrollment)
                 REG_BIAS0   = 8'h10,   // BIASj  = 0x10 + 2j
                 REG_SHIFT0  = 8'h11,   // SHIFTj = 0x11 + 2j
                 REG_NONCE0  = 8'h20,   // NONCE0..3 = 0x20..0x23 (NONCE0 = bits 127:96)
                 REG_TAG0    = 8'h24;   // TAG0..3   = 0x24..0x27 (TAG0   = bits 127:96)
// CONTROL bits
localparam [31:0] CTRL_START = 32'h1, CTRL_CLEAR = 32'h2;
// STATUS bits
localparam integer ST_BUSY = 0, ST_DONE = 1, ST_ERROR = 2, ST_INPUT_READY = 3,
                   ST_WEIGHTS_READY = 4, ST_OUTPUT_READY = 5, ST_JOB_ACTIVE = 6,
                   ST_SERVICE_BUSY = 7, ST_STATE_LSB = 8, ST_KEY_VALID = 16, ST_AUTH_ERROR = 17,
                   ST_PUF_ERROR = 18, ST_PUF_RAW_VALID = 19, ST_ENROLL_MODE = 20;
// Byte order (security review 2026-11-17; implemented by Ana in puf_ascon_top.v
// and checked with the official Ascon-AEAD128 KAT key / nonce through the pins):
//   the 128-bit nonce / tag is a big-endian byte string N0..N15:
//   NONCE0[31:24] = N0 (asc_nonce[127:120]), ..., NONCE3[7:0] = N15; TAG likewise.
//   A LOAD_W word carries two ciphertext bytes: DATA[15:8] is the earlier byte.
//   ASCON converts to the little-endian loading of NIST SP 800-232 internally.
// Associated data: one fixed 16-byte block "ECE1388 CIM W v1"
//   = 45 43 45 31 33 38 38 20 43 49 4D 20 57 20 76 31 (byte 0 first). The host
//   must encrypt with this AD. Plaintext row k = {P[2k], P[2k+1]}.
// Host rules: a new nonce for every weight image encrypted for the same chip;
//   send the 64 LOAD_H helper words right after reset (the key is made only
//   after all 64 arrive).
localparam [31:0] FORMAT_VALUE = 32'h0020_0808, SHAPE_VALUE = 32'h0804_0210;
