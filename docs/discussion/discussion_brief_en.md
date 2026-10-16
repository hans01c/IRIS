# ECE1388 Final Project: Team Discussion Brief

Version: 2026-10-13. Prepared for the five team members (Alex, Hans, Irene Li, Ana Liu, Jiawei) and for the LLMs they use as a research aid. Chinese version: [discussion_brief_zh.md](discussion_brief_zh.md).

---

## 0. How to read this document (for humans and LLMs)

- **Status:** the team has **not yet chosen** the main implementation paper. Three candidates are on the table (Section 3). The current recommendation is **DIMCA** as the main paper, with Colonnade second and 6TP third. Treat this as a proposal for discussion, not a decision.
- **Paper-eligibility rule (from a previous year's project handout, Section 1.1):** papers must come from ISSCC, JSSC, TBioCAS, IEEE Spectrum, Science or Nature and be **no more than 5 years old**; anything else needs case-by-case instructor approval and is "not recommended". **Only DIMCA meets this rule as is.** Colonnade (JSSC, July 2021) is just over 5 years old, and 6TP is in TCAS-II, which is not on the list.
- **Facts vs. inference:** numbers, figure and table references come from the full texts of the papers unless marked **(inferred)**. Inferred items are our own analysis and should be checked.
- **AI use (as clarified by the instructor):** the written syllabus says AI is for learning and information gathering, not for creating code. In a discussion with the team on Friday 2026-10-09, the professor said it is acceptable to **use an LLM to generate code once the design has been worked out through thorough discussion with the LLM**. So an LLM reading this may help with understanding the papers, discussing trade-offs and architecture, and, after the design is settled, generating RTL, testbenches and the Python golden model. The team still owns the design decisions and must be able to explain and verify every block.
- **Formulas** are written in LaTeX.
- Earlier directions that were dropped (RO-PUF, CIS+PUF, SerDes/FEC, Ising, rad-hard SRAM, etc.) are summarized only in Section 9 so they are not re-proposed by accident.

---

## 1. Course constraints that decide the project

From the ECE1388 2026F syllabus:

| Constraint | Consequence for the project |
|---|---|
| Process: TSMC 65 nm (course PDK); Cadence Virtuoso, Spectre, DRC/LVS/PEX, ModelSim, Synopsys synthesis, Innovus P&R | Papers in other nodes must be resized to 65 nm |
| Team of 4 to 6; weeks 7 to 14 (about 8 weeks) | Scope must be split cleanly across 5 people |
| Deliverable: a **complete verified IC layout including a padframe**, ending with a **full-chip LVS** | The grade is on a whole chip, not one nice cell. Array size, pad count and full-chip LVS runtime matter |
| Methodology: custom digital + synthesized digital + mixed-signal simulation + custom and automated layout | A good project has both full-custom blocks and a synthesized RTL block |
| Default topic is a CMOS image sensor; other topics "subject to limitations" | Our topic needs the instructor's OK before the project definition (due 2026-11-06) |
| Final project = 50% of the grade | |

Milestones (syllabus): project definition → system outline (WU1) → cells + simulation (1st presentation, WU2) → full schematic → cell layout (WU3) → full layout in padframe (final presentation) → LVS (final report).

### 1.1 Previous year's "Final Project Guidelines (Tentative)"

This year's handout has not been posted yet. A previous year's version adds the following. Where it conflicts with the 2026 syllabus, the syllabus wins until the new handout appears.

| Rule (old handout) | Consequence for us |
|---|---|
| Choose papers only from **IEEE Spectrum, ISSCC, JSSC, IEEE TBioCAS, Science, Nature** (papers with ICs) | DIMCA (JSSC) and Colonnade (JSSC) qualify by venue; **6TP (TCAS-II) does not** and would need approval |
| **Do not select papers more than 5 years old**; older or other-venue papers need case-by-case approval and are "not recommended" | **DIMCA (2024) is fine. Colonnade (JSSC vol. 56, no. 7, July 2021) is just over 5 years old** by the project start; Yu JSSC 2022 is fine; TSMC ISSCC 2021 is too old |
| Topic must be approved by the instructor **during or before the first week** of the project (week 7) | Settle the main paper early |
| Area budget about **4 mm² including the padframe** (deviations allowed with justification) | A 64×16 macro plus wrapper fits easily; the padframe will likely dominate, so check core-limited vs. pad-limited |
| A padframe library (schematics + layouts) is provided | Pad count comes from that library |
| Team size "typically 3–4; 2 or 5 possible in special cases" (2026 syllabus says 4–6) | Five is fine under the 2026 syllabus |
| Work and presentation time divided **approximately equally**; the final report must say **who did exactly what** | Keep the per-person split in Section 5.5 balanced and traceable |
| Project definition must include: title, members, target function, **detailed spec table**, applications/motivation, rough **block diagram**, rough **floor plan**, references on every slide | Section 5 already has a block diagram; spec table and floor plan are still needed |
| System outline: quantitative block diagram with I/O and timing waveforms, refined floor plan with block dimensions and pad arrangement | |
| Each presentation/update needs **at least 3 references to lecture topics** (slide # or textbook section), marked with a big green ✓; by week 12, **at least 70% of lecture topics** used in the design | Map blocks to lecture topics early (SRAM, adders, logical effort, low power, timing, I/O, DFT, etc.) |
| Presentations: about 5–10 min per team; order slides as **What? Why? How?**; "Why?" is the most overlooked; explain the conventional approach first | The application story (Section 7) and "conventional SRAM + MAC vs. CIM" comparison carry the "Why?" |
| Week 13: full layout in padframe (top-level DRC/LVS not yet required); week 14: full-chip DRC + LVS and final report | |
| Final report: 2 pages of text + figures, PDF and HTML, ≤10 MB, includes final DRC and LVS summary pages and the Cadence library path | |
| Grading: delivery 45% (written update + two presentations), technical content 45% (system design, schematic, layout, DRC, LVS, report), engagement 10% (asking questions, feedback forms) | |
| Slide rules: presenter photos and programs on slide 1, numbered slides, ≥16 pt font, one line per bullet, full citations under every borrowed figure, ≤2–3 slides per minute, keep the block diagram in a corner with the current block highlighted | |
| Schedule in the old handout: week 7 definition, 8 system outline (≤5 slides), 9 cells + sims, 10 break, 11 complete schematic + initial presentation, 12 cell layout, 13 layout in padframe + final presentation, 14 LVS + report | The 2026 syllabus order is similar; follow the 2026 dates |

Unofficial advice from a past student (older year, lower weight than both documents): the professor cares about the application story and background (medical, aerospace, AI) as much as circuit detail, and asks deep questions during Q&A. (That student said papers within about 10 years; the old handout says 5, so use 5.)

---

## 2. Team and paper ownership

| Person | Proposed paper | Notes |
|---|---|---|
| Irene Li, Ana Liu | **6TP** (TCAS-II 2024, analog BNN CIM) | |
| Alex, Hans | **Colonnade** (JSSC 2021, digital bit-serial CIM) | Alex prefers mostly digital work |
| Jiawei | **DIMCA** (JSSC 2024, digital CIM with approximate compressors) + a digital SoC/NPU wrapper | |

All five members lean digital. The team must pick **one** main implementation paper; the other two can contribute ideas (Section 5.6).

---

## 3. The three candidate papers

### 3.1 DIMCA (proposed by Jiawei)

C.-T. Lin, D. Wang, B. Zhang, G. K. Chen, P. C. Knag, R. K. Krishnamurthy, M. Seok (Columbia + Intel), "DIMCA: An Area-Efficient Digital In-Memory Computing Macro Featuring Approximate Arithmetic Hardware in 28 nm," *IEEE JSSC*, vol. 59, no. 3, pp. 960–971, Mar. 2024, DOI 10.1109/JSSC.2023.3313519. **Measured silicon.** Not from the Colonnade group (it cites Colonnade as ref. [24]).

| Item | From the paper |
|---|---|
| Array | 256 rows × 64 columns (16 kb) |
| Bitcell | Standard 6T + 2 pass transistors for XNOR (8T), Fig. 4. Activations enter bit-serially on MWL/MWLB; product appears on the MAC bitline (MBL) |
| Per column | 16 compressors (each counts the 1s among 16 rows) → one 16-input adder tree → one 11-bit shift accumulator. Finally subtract the number of $-1$s, $256-\#(+1)$, to get a 2's-complement result |
| Timing | 4 cycles to multiply a 4-bit 256-D activation vector by a 1-bit 256×64 weight matrix (one cycle per activation bit) |
| Two versions | **DIMCA1**: single-approximate compressors, 4b activation / 1b weight, CIFAR-10 90.41%. **DIMCA2**: double-approximate compressors, 1b/1b, 86.96% |
| Approximate compressors | Replace full adders with interleaved AND/OR gates (AND can cause a $-1$ error, OR a $+1$ error; interleaving keeps the mean error near 0). 40% (single) and 55% (double) fewer transistors than an exact compressor. Error is **deterministic** |
| Full adder | Custom 12T pass/transmission-gate FA, $1.764\,\mu\text{m}^2$; inverters inserted so no more than two pass gates are in series (Vt-drop fix, Fig. 6, Fig. 8) |
| Density | Exact version needs 247 FA per column, 19.5 T/b; DIMCA2 13.67 T/b (30% less) |
| Error | Worst-case RMSE 4.03% (DIMCA1) and 6.76% (DIMCA2) |
| Training dependency | With conventional training, 1b/1b CIFAR-10 accuracy is only 50.9% (DIMCA1) and 25.2% (DIMCA2); exact hardware gives 89.6%. **Approximation-aware training** recovers 89.0% and 86.9% (Fig. 10) |
| Number format (MB-XNOR) | Each activation bit is $\pm1$: $x=\sum_{i=0}^{N-1} b_i 2^i$, $b_i\in\{+1,-1\}$. Weights are $\pm1$. A small lookup table converts 2's complement to MB-XNOR (Table I). Gives about 5–6% better accuracy than 2's complement (Fig. 11) |
| Results | 28 nm, 0.5–1.1 V. DIMCA2 932–2219 TOPS/W, DIMCA1 458–990 TOPS/W (normalized to 1b/1b). Areas 0.049 mm² (DIMCA1) and 0.033 mm² (DIMCA2). Weight update 256 cycles at 752 MHz |
| Argument | Analog CIM worst-case PVT RMSE can reach 22.5% (Fig. 2); digital is more robust |

Key consequences for us:

1. **MB-XNOR cannot represent 0.** With $b_i\in\{\pm1\}$, a 4-bit activation only takes the odd values $-15,-13,\dots,15$. The paper says ReLU cannot be used and uses tanh (3-bit tanh in Fig. 13) instead. Any wrapper that does "ReLU + requantize" must either switch to tanh / leaky ReLU and keep MB-XNOR, or use ordinary 2's-complement/unsigned activations and accept lower accuracy.
2. **Approximate compressors only work with approximation-aware training.** Recommendation: **exact compressors for the main datapath** (accuracy does not depend on training), plus one or two approximate columns as a comparison and novelty point.
3. **28 nm → 65 nm.** Digital circuits just need resizing; when comparing to the paper, state the node difference or normalize.
4. The 12T pass-gate FA has Vt-drop issues; re-check noise margins at 65 nm, or fall back to a standard 28T mirror FA (larger, more robust).

### 3.2 Colonnade (proposed by Alex and Hans)

H. Kim, T. Yoo, T. T.-H. Kim, B. Kim, "Colonnade: A Reconfigurable SRAM-Based Digital Bit-Serial Compute-In-Memory Macro for Processing Neural Networks," *IEEE JSSC*, vol. 56, no. 7, pp. 2221–2233, Jul. 2021, DOI 10.1109/JSSC.2021.3061508. **65 nm, measured silicon**, 128×128 array.

| Item | From the paper |
|---|---|
| Bitcell (Fig. 7, Fig. 17) | 6T SRAM + XNOR + two 2:1 MUXes + full adder, stacked; $1.88\times5.60\,\mu\text{m}=10.53\,\mu\text{m}^2$. Inputs arrive on BL/BLB (shared with writes). About 40–50 transistors **(inferred)** |
| Cell types | **Type-A**: SRAM + XNOR + FA (multiply-add). **Type-B**: FA only (sign extension / carry headroom) |
| Column MAC | $B_w$ Type-A cells + $\lceil\log_2 N\rceil$ Type-B cells stacked vertically form a ripple-carry adder ($N$ = number of columns; 7 Type-B for 128 columns) |
| Dot product | The $N$ column MACs of one row group are chained horizontally; the partial sum flows left to right, each column adding $\pm w_i$ |
| Reconfigurable precision | Weight bits = number of Type-A rows per group; 128×128 gives 16 dot products at 1b, 8 at 9b, 5 at 16b (Fig. 9) |
| Input encoding (Table I) | Each input bit $s^{(b)}\in\{0,1\}$ means $-1$/$+1$: $x=\sum_{b=0}^{B_x-1}2^b(2s^{(b)}-1)$. For a $-1$ bit, XNOR outputs $\overline{w}$ and carry-in $C_0=1$ gives $\overline{w}+1=-w$ |
| Per-cycle partial sum | $P^{(b)}=\sum_{i=0}^{N-1}(2s_i^{(b)}-1)\,w_i$ |
| Post-accumulator (Fig. 11) | $Y=\sum_{b=0}^{B_x-1}2^b P^{(b)}$, outside the array |
| Pipelining (Fig. 13–14) | Register column every $128/K$ columns, $K\in\{1,2,4,8,16\}$. 1b: 18.2 → 138.4 MHz; 16b: 16.4 → 75.8 MHz |
| Throughput | $\text{Throughput}=\dfrac{2\,N\,D\,f_{\text{clk}}}{B_x}$, $D$ = parallel dot products. Check: $2\cdot128\cdot16\cdot138\,\text{MHz}\approx565$ GOPS vs. 567 reported |
| Efficiency | Measured at 0.6 V: 117.3 TOPS/W (1b) to 2.06 TOPS/W (16b) |
| Area / power breakdown | Bitcell array 83.9% area, 60.2% power; BL drivers 28.8% power |

Notes: like MB-XNOR, the $\pm1$ input encoding cannot represent 0. A mapping $x=2u-(2^B-1)$ for unsigned $u$, with a constant $(2^B-1)\sum_i w_i$ subtracted at the output, fixes this **(inferred; the paper does not discuss it)**. The paper's 24-bit output for 9b×9b×128 is 1 bit short of the worst case $B_w+\lceil\log_2N\rceil+B_x$ **(inferred)**.

### 3.3 6TP (proposed by Irene and Ana)

I. Shah, K. Sarfraz, M. Chan (HKUST), "An Efficient 6TP SRAM-Based CIM Macro With Column ADCs for Binarized Neural Networks," *IEEE TCAS-II*, vol. 71, no. 5, pp. 2509–2513, May 2024, DOI 10.1109/TCSII.2024.3379330. **65 nm LP, post-layout simulation only (no silicon).** A 5-page brief.

| Item | From the paper |
|---|---|
| Supply | $V_{DD}=1.2\,\text{V}$, $V_{DDL}=0.67\,\text{V}$ |
| Array | 96 rows × 128 columns: top 64 rows do MAC, bottom 32 rows do comparator offset calibration; column 129 is a replica for gain calibration |
| Bitcell | 6T with **PMOS** access transistors; $1.8\times0.6\,\mu\text{m}$ (foundry-SRAM density; with logic rules ours will be several times larger **(inferred)**) |
| MoM caps | Over the array, connected to BL only in compute mode; value not given |
| Encoding | Input $x\in\{0,1\}$ on WL, weight $w\in\{+1,-1\}$ in the cell |
| Accumulation | **Current mode** (not charge sharing). BL/BLB pre-discharged to 0; active rows pulse WL from $V_{DD}$ to $V_{DDL}$ for 400 ps and charge BL or BLB |
| Transfer | $\Delta V_{BL}=V_{BL}-V_{BLB}\approx k\sum_i x_i w_i$, with $k\approx2.5\,\text{mV}$ read from Fig. 10 **(inferred)**; swing kept under 240 mV for linearity |
| Column ADC | 5-bit charge-balanced single-slope (CB-SS): 1 SA + 1 DFF + 2 pulsed current sources, no ramp generator. Cycle 1 gives the sign; 15 more cycles each inject $2k$ into the lower BL; the flip cycle gives a thermometer code |
| Output code | $\text{code}\approx\min\!\left(\left\lceil\dfrac{|DP|}{2}\right\rceil,15\right)$, so $|DP|$ saturates around 30 **(inferred)** |
| Clock | 370 MHz; 1 MAC cycle + 15 ADC cycles in 5-bit mode; 1-bit mode = sign only |
| Calibration | Offset: binary search with 32 replica rows, per column at power-up. Gain: 6-step binary search on CHG_PLS width via the replica column (6-bit trim C0–C5) |
| Results | 984 / 157.6 TOPS/W (1b / 5b), 242 / 15.16 TOPS/mm²; MAC $\sigma$ 5.4 mV over 3000 MC; SA offset $\sigma=25.3\,\text{mV}$; MNIST 96.5%, CIFAR-10 87.2% |
| Inconsistency | Table II says 79 TOPS/W at 5b; abstract and text say 157.6 |

6TP is clearly derived from C. Yu et al., "A 65-nm 8T SRAM CIM Macro With Column ADCs…," *IEEE JSSC* 57(11), 2022 (its ref. [10], same lineage as Colonnade). Yu's paper fills in details 6TP omits: replica-cell offset injection (Fig. 12), StrongARM SA with 14.2 mV offset $\sigma$, and an ADC whose cycles scale as $2^N-1$. In Yu's Table II efficiency drops from 490 TOPS/W (1b ADC) to 15.8 TOPS/W (5b); $490/15.8\approx31=2^5-1$, so the ADC sweep dominates energy **(inferred)**.

---

## 4. Comparison

| | DIMCA | Colonnade | 6TP |
|---|---|---|---|
| Type | Digital (8T XNOR + compressors + adder tree) | Digital (FA inside every cell) | Analog current-mode + column ADC |
| Node | 28 nm (resize needed) | **65 nm** | **65 nm** |
| Evidence | Measured silicon, 2024 | Measured silicon, 2021 | Post-layout sim only, 2024 |
| Eligible under the old handout's rule (listed venue, ≤5 years)? | **Yes** (JSSC 2024) | **Borderline**: JSSC, but July 2021 is just over 5 years | **No**: TCAS-II is not a listed venue |
| Paper detail | 12 pages, good | 13 pages, most complete | 5 pages; enough together with Yu 2022 |
| Where complexity sits | Column periphery: compressors, FA, adder tree, accumulator (splits across several people) | One ~10.5 µm² cell + horizontal carry chain timing (hard to split) | Analog: PMOS current integration, MoM caps, SA offset, current-source ADC, calibration |
| Verification | Bit-exact vs. a golden model | Bit-exact | Statistical (Monte Carlo, INL/DNL) |
| Training dependency | Only for approximate columns | None | BNN training |
| Fit for an all-digital team | Best | Good | Weakest |
| Main risk | Number format / activation choice; 12T FA Vt drop; node difference | Cell layout tiling; carry-chain timing; workload concentrated in the cell | Analog linearity, offset, leakage; long PEX sims |

### Recommendation (pending team decision)

| Rank | Paper | Reason |
|---|---|---|
| **1** | **DIMCA** | All digital. The bitcell is simple; the complexity is in the column periphery, which can be split between three full-custom people while two do RTL. Jiawei's wrapper plan already exists. Recent, with silicon data. **The only candidate that meets the old handout's venue and 5-year rule without approval** |
| 2 | Colonnade | Same 65 nm node, most detailed paper, no training dependency, measured. But nearly all the complexity is in one cell, which is hard to split five ways, and the Type-A/B structure and ripple carry timing are the hardest to tune. Just over the 5-year limit, so it would need instructor approval |
| 3 | 6TP | Analog core; the riskiest for an all-digital team. TCAS-II is not a listed venue, so it would need instructor approval |

On technical grounds DIMCA and Colonnade are close, and Colonnade's same-node comparison is attractive. The paper-age rule tips the balance further toward DIMCA: choosing Colonnade means asking the instructor for an exception. Using Colonnade only as a cited idea (Section 5.6) is not affected, since the rule is about the main paper.

---

## 5. Recommended plan if DIMCA is chosen

### 5.1 Scale

64 rows × 16 columns (Jiawei's proposal). With 64 rows each column needs only 4 sixteen-input compressors and a 4-input adder tree **(inferred)**. A 64-row popcount fits in 7 bits; with 4-bit bit-serial activations the accumulator needs roughly 11 bits **(inferred)**. Reason for shrinking: simulation time, padframe area and full-chip LVS within 8 weeks, not the silicon area itself.

### 5.2 Three decisions that come with DIMCA

1. **Exact compressors in the main datapath**, plus one or two approximate columns for comparison.
2. **Number format and activation:** MB-XNOR + tanh/leaky ReLU (paper-faithful), or 2's complement + ReLU (simpler NN, lower accuracy). The wrapper's post-processing depends on this.
3. **28 nm → 65 nm** resizing, and how we normalize when comparing to the paper.

### 5.3 Chip block diagram (inferred)

```
 SPI pins (≈4 pads)
     │
 SPI → APB bridge (synth)
     │ on-chip APB
 ┌───┴────────────┬────────────────────┐
 Config regs    Sequencer / addr gen   Activation buffer
 (mode, precision,   BUSY/DONE         + bit-plane serializer
  format, θ, bias)                     (MB-XNOR LUT)
     │                  │                    │ MWL/MWLB
 ┌───▼──────────────────▼────────────────────▼───┐
 │ DIMCA macro, 64 × 16, 8T XNOR cells (custom)    │
 │ per column: 4 × 16-in compressors → adder tree │
 │ → shift accumulator                             │
 └──────────────────────┬─────────────────────────┘
                        │ per-column result
 Format fix (subtract #(−1)) → multi-bit weight combine → bias / activation / requantize (synth)
                        │
                  Output buffer → SPI
```

AXI-Lite has too many signals for pads; use APB on chip and SPI off chip.

### 5.4 Wrapper scope: required vs. stretch

- **Required:** SPI→APB, config registers, bit-plane serializer, result format fix after the shift accumulator, BUSY/DONE.
- **Stretch:** sequencer and address generator, bias, activation and requantization, performance counters (cycles, MACs, stalls), IRQ.

### 5.5 Proposed 5-person split

| Person | Work | Type |
|---|---|---|
| Irene | 8T XNOR bitcell, 64×16 array, MWL/MWLB drivers, write and read circuits | Full custom |
| Ana | 16-input compressors (exact + single-approximate), 12T pass-gate FA (check Vt drop) | Full custom |
| Hans | 4-input adder tree, ripple-carry adders, 11-bit shift accumulator; padframe and full-chip LVS | Full custom + integration |
| Alex | Precision control and bit-plane serializer, MB-XNOR LUT, result format fix, multi-bit weight combining (from Colonnade), bias / activation / requantize; synthesis and P&R | Synthesized digital |
| Jiawei | SPI→APB, config registers, sequencer and address generator, buffers and handshakes, status and performance counters; golden model (incl. approximate error and 6TP error model) and top-level verification | Synthesized digital + verification |

Code (RTL, testbenches, golden model) may be LLM-generated once each block's design has been settled through discussion; the owner of each block reviews, verifies and can explain it.

### 5.6 How the other two papers still contribute

- **Colonnade:** DIMCA supports only 1-bit weights. Store weight bit $k$ in column $k$ and combine in the wrapper:
  $$
  y=\sum_{k=0}^{B_w-1}2^k\,y_k
  $$
  This gives configurable weight precision to compare against Colonnade's 1–16-bit reconfigurability.
- **6TP:** no circuit; plug its reported error (MAC $\sigma$ 5.4 mV, about 1.2% of full scale) into the Python model and compare "analog CIM accuracy" vs. "our digital CIM accuracy" on the same network. This answers "why digital?" at almost no extra cost **(inferred)**.

---

## 6. Fallback plans

### 6.1 If Colonnade is chosen ("Mini-Colonnade-65")

32 columns × 32 rows of Colonnade cells ($N=32$, 5 Type-B rows), weights and inputs 1–8 bits, a register column every 8 columns (4 stages), output width $B_w+5+B_x$ (13 bits at 4b/4b). Example estimate: 4b/4b, $D=3$, 100 MHz gives $\dfrac{2\cdot32\cdot3\cdot100\,\text{MHz}}{4}=4.8$ GOPS **(inferred)**. Digital array area about $1024\times10.53\,\mu\text{m}^2\approx0.011\,\text{mm}^2$ **(inferred)**. Split: cell; array tiling + drivers + register columns; RTL (post-accumulator, FSM, SPI) + synth/P&R; golden model + verification; padframe + LVS. Main risks: clean cell tiling (do 2×2 DRC/LVS early), slow transistor-level sims (simulate one row with parasitics, model the rest behaviorally).

### 6.2 If 6TP is chosen ("BinCIM-SoC-65")

Keep 96 rows (64 MAC + 32 calibration), shrink to 32 columns + 1 replica column. Digital wrapper: timing FSM generating PDCH/WL/SAE/CLK_FF/CHG_PLS (Fig. 7), offset and gain calibration FSMs, thermometer-to-binary, configurable ADC bits (1 cycle sign-only up to 16 cycles at 5b), bit-serial multi-bit input $y=\sum_{j=0}^{B_x-1}2^j DP_j$, zero-skip (inputs are $\{0,1\}$; skip all-zero vectors or bit planes, saving the 15 ADC cycles, and the ADC is 62% of power at 5b, Fig. 9d), vector-length control, BN threshold $a=\operatorname{sign}(y-\theta)$, SPI→APB. Split: Irene cell/array/MoM/MC; Ana CB-SS ADC (SA, current sources, CHG_PLS trim); Hans WL driver, decoders, write drivers, padframe/LVS; Alex FSMs + post-processing + synth/P&R; Jiawei registers/APB/SPI + golden model.

### 6.3 Two-macro option (discussed earlier, not recommended now)

DIMCA 64×16 and 6TP 96×16 sharing one wrapper and one 64-D input register, for a same-chip analog-vs-digital comparison. Recommended when Irene and Ana wanted analog work; dropped from the recommendation once all five said they lean digital, because it means two full-custom macros.

---

## 7. Application story

The professor values a real application. Suggested framing: always-on edge AI on a wearable or IoT device (activity recognition, keyword spotting, ECG anomaly detection), where battery life makes energy efficiency the main metric. The configurable-precision wrapper is the system-level selling point: low precision for always-on screening, higher precision when needed.

Questions to prepare for:
- Why digital and not analog CIM? (DIMCA Fig. 2 argument; our 6TP error-model comparison.)
- How do you handle zeros after ReLU when the format is $\pm1$-only? (Section 3.1 point 1.)
- What do approximate compressors cost in accuracy, and why is the error acceptable? (Deterministic error + approximation-aware training.)
- Where exactly does CIM save energy vs. SRAM + a MAC unit? (Weights never leave the array; no bitline read-out and bus traffic per weight.)

---

## 8. Open questions for the group

1. **Main paper:** DIMCA, Colonnade, or 6TP?
2. If DIMCA: MB-XNOR + tanh, or 2's complement + ReLU? How many approximate columns, if any?
3. Pad-count limit (decides SPI vs. a parallel interface); check the provided padframe library and the ~4 mm² area budget.
4. Array size (proposed 64×16 for DIMCA).
5. Ask the instructor before the project definition: (a) is a non-CIS topic OK; (a2) is this year's paper rule still "listed venues, ≤5 years" (matters only if Colonnade or 6TP is chosen); (b) is an all-digital design acceptable given the AMS part of the methodology (full-custom cells still need transistor-level simulation, so probably yes **(inferred)**); (c) is "replicate a paper's macro + our own digital wrapper" an acceptable scope.
6. Who owns the network training (needed for any approximate column and for the accuracy comparison)?
7. Spec table and rough floor plan for the project definition (required by the old handout).
8. A map from chip blocks to lecture topics (≥3 green ✓ per presentation, ≥70% of topics by week 12).

---

## 9. Directions already considered and dropped (do not re-propose without a reason)

| Direction | Why dropped |
|---|---|
| RO-PUF identity controller ("OptiTrust-65 Lite") | Replaced by CIM on 2026-10-09; weaker AI story |
| CMOS image sensor + pixel-FPN PUF | Main paper (Cao, TCAS-I 2015) is over 10 years old; newer CIS-PUF work is not IEEE circuit papers |
| ASCH-PUF (Rice, JSSC 2023, 65 nm) | Best PUF paper found, but the team chose AI/CIM |
| SRAM power-up PUF as a CIM add-on | Kept only as a last-resort stretch idea |
| TSMC ISSCC 2021 digital CIM (22 nm) | Only a 2-page conference paper; replaced by Colonnade as the detailed reference; also over 5 years old |
| Yu et al. JSSC 2022 8T analog CIM as a sub-array | Superseded; now only a detail reference for 6TP |
| SerDes, FEC/CRC, ASCON, Ising annealer, rad-hard SRAM, digital SNN, HDC | Explored as alternatives; not pursued |

---

## 10. References

1. C.-T. Lin et al., "DIMCA: An Area-Efficient Digital In-Memory Computing Macro Featuring Approximate Arithmetic Hardware in 28 nm," *IEEE JSSC*, 59(3), 960–971, 2024, DOI 10.1109/JSSC.2023.3313519.
2. H. Kim, T. Yoo, T. T.-H. Kim, B. Kim, "Colonnade: A Reconfigurable SRAM-Based Digital Bit-Serial Compute-In-Memory Macro for Processing Neural Networks," *IEEE JSSC*, 56(7), 2221–2233, 2021, DOI 10.1109/JSSC.2021.3061508.
3. I. Shah, K. Sarfraz, M. Chan, "An Efficient 6TP SRAM-Based CIM Macro With Column ADCs for Binarized Neural Networks," *IEEE TCAS-II*, 71(5), 2509–2513, 2024, DOI 10.1109/TCSII.2024.3379330.
4. C. Yu, T. Yoo, K. T. C. Chai, T. T.-H. Kim, B. Kim, "A 65-nm 8T SRAM Compute-in-Memory Macro With Column ADCs for Processing Neural Networks," *IEEE JSSC*, 57(11), 3466–3476, 2022, DOI 10.1109/JSSC.2022.3162602.
5. Y.-D. Chih et al., "An 89TOPS/W and 16.3TOPS/mm² All-Digital SRAM-Based Full-Precision Compute-In Memory Macro in 22nm for Machine-Learning Edge Applications," ISSCC 2021, paper 16.4, DOI 10.1109/ISSCC42613.2021.9365766 (architecture reference only).
6. 6. Y. Ju, Y. Wei, J. Gu, "A 65 nm General-Purpose Compute-in-Memory Processor Supporting Both General Programming and Deep Learning Tasks," *IEEE JSSC*, 60(4), 1500–1511, 2025, DOI 10.1109/JSSC.2024.3453114.
