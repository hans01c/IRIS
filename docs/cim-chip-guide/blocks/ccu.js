// Current 2026-10-26 word-parallel contract; RTL remains an unverified design template.
CIM.block({
  "id": "ccu",
  "owner": [
    "ana"
  ],
  "kind": "rtl",
  "stage": "design",
  "updated": "2026-10-29",
  "ref": {
    "no": "11",
    "diagram": "arch/11-ccu.svg",
    "src": "docs/architecture/11-ccu/",
    "status": {
      "zh": "10/26 word-parallel revision；尚未完成 RTL／電路驗證。",
      "en": "10/26 word-parallel revision; RTL/circuit verification pending."
    }
  },
  "changed": [
    {
      "zh": "10/29（Ana）：11-ccu 圖的加法樹改成 8 → 12 bit、S[11:0]、12 → 32；CIM 總圖的 CCU 補上 `TEST_SCAN`；網頁的加法樹元件改成 12 bit。",
      "en": "10/29 (Ana): 11-ccu drawing: adder tree 8 → 12 bits, S[11:0], 12 → 32; full CIM diagram: `TEST_SCAN` added at the CCU; site adder-tree widget: 12 bits."
    },
    {
      "zh": "10/26：恢復 raw256 → Group MUX128 → 16×8-bit CCU；其他新介面保留。",
      "en": "10/26: restore raw256 → Group MUX128 → 16×8-bit CCU; preserve compatible newer interfaces."
    }
  ],
  "name": {
    "zh": "11 CCU · 16 × 8-bit adder tree",
    "en": "11 CCU · 16 × 8-bit adder tree"
  },
  "short": {
    "zh": "11 CCU",
    "en": "11 CCU"
  },
  "oneLine": {
    "zh": "Sum sixteen raw NAND bytes; q7 loads A=S, q6..0 update A=2A-S; corrected S32 result=A-4080.",
    "en": "Sum sixteen raw NAND bytes; q7 loads A=S, q6..0 update A=2A-S; corrected S32 result=A-4080."
  },
  "tasks": [
    {
      "zh": "以 Verilog 合成 16×8-bit 加法樹和 ACC32。",
      "en": "Synthesize the sixteen-byte adder tree and ACC32; extend operands before addition.",
      "done": false
    },
    {
      "zh": "每個 dot：q7 到 q0，成功接受一次才更新一次。",
      "en": "Accept q7..q0 exactly once; hold all data and first/sub metadata during stalls.",
      "done": false
    },
    {
      "zh": "C=-4080 只修正一次，不可先反轉 NAND。",
      "en": "Apply C=-4080 once at the output; never pre-invert the NAND inputs.",
      "done": false
    },
    {
      "zh": "驗證隨機/極值、stalls、reset、低/高寫回保持。",
      "en": "Verify independent random/extreme references, stalls/reset and stable corrected low/high writeback.",
      "done": false
    },
    {
      "zh": "檢查 sum→shift/sub→ACC 及 corrected result→CI 的 STA。",
      "en": "Check STA for sum/shift/sub to ACC and corrected-result to CI capture; no frequency claim before characterization.",
      "done": false
    }
  ],
  "deliver": [
    {
      "zh": "ccu.v、測試、合成/STA 報告。",
      "en": "ccu.v, testbench, synthesis/STA reports."
    }
  ],
  "questions": [
    {
      "zh": "需要 pipeline 時要同時更新 metadata 和 handshake。",
      "en": "If pipelining is necessary, revise metadata and handshake together; this skeleton is not simulated RTL evidence."
    }
  ],
  "tables": [],
  "code": "// U8 activations / S8 weights; raw NAND words. Design template, not yet RTL-simulated.\nmodule ccu (\n input wire CLK, RST_N, TEST_SCAN,\n input wire [127:0] ci_prod_data,\n input wire ci_prod_valid, mac_en, acc_clear, ccu_first, ccu_sub,\n output wire signed [31:0] ccu_acc,\n output wire ccu_prod_ready, mac_fire\n);\n wire run=RST_N & ~TEST_SCAN;\n assign ccu_prod_ready=run & mac_en & ~acc_clear;\n assign mac_fire=ci_prod_valid & ccu_prod_ready;\n wire [8:0] x[0:15]; wire [9:0] l1[0:7];\n wire [10:0] l2[0:3]; wire [11:0] l3[0:1]; wire [12:0] sum;\n genvar i;\n generate\n  for(i=0;i<16;i=i+1) begin: ext\n   assign x[i]={1'b0,ci_prod_data[i*8 +: 8]};\n  end\n  for(i=0;i<8;i=i+1) begin: a1\n   assign l1[i]={1'b0,x[2*i]}+{1'b0,x[2*i+1]};\n  end\n  for(i=0;i<4;i=i+1) begin: a2\n   assign l2[i]={1'b0,l1[2*i]}+{1'b0,l1[2*i+1]};\n  end\n  for(i=0;i<2;i=i+1) begin: a3\n   assign l3[i]={1'b0,l2[2*i]}+{1'b0,l2[2*i+1]};\n  end\n endgenerate\n assign sum={1'b0,l3[0]}+{1'b0,l3[1]};\n wire signed [31:0] s32=$signed({19'd0,sum});\n reg signed [31:0] A;\n wire signed [31:0] signed_s=ccu_sub ? -s32:s32;\n wire signed [31:0] next_a=ccu_first ? signed_s:(A <<< 1)+signed_s;\n assign ccu_acc=A-32'sd4080;\n always @(posedge CLK) begin\n  if(!RST_N) A<=32'sd0;\n  else if(!TEST_SCAN) begin\n   if(acc_clear) A<=32'sd0;\n   else if(mac_fire) A<=next_a;\n  end\n end\nendmodule",
  "about": [
    {
      "zh": "8 次 accepted plane update / dot；64 次 / job；MAC_COUNT 仍為128 scalar MAC。",
      "en": "Eight accepted plane updates per dot; 64 per job; MAC_COUNT remains 128 scalar MACs."
    },
    {
      "zh": "ccu_acc 是 A-4080 的組合輸出，最後一次更新後才可寫回。",
      "en": "ccu_acc is the combinational corrected A-4080 output; writeback begins no earlier than the cycle after the final update. Hold A through both writes."
    }
  ],
  "widgets": [
    "ccu-math",
    "stepper"
  ],
  "signals": [
    {
      "name": "ccu_acc",
      "w": "32",
      "from": "ccu",
      "to": "cim-interface",
      "zh": "修正後的結果 A-4080；成對寫入期間保持。",
      "en": "Corrected result A-4080; stable through paired writeback."
    },
    {
      "name": "ccu_prod_ready / mac_fire",
      "w": "1 / 1",
      "from": "ccu",
      "to": "controller",
      "zh": "一次成功接受更新一次。",
      "en": "One arithmetic update per accepted successful response."
    }
  ],
  "params": {}
});
