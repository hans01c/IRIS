# ECE1388 Final Project：团队讨论文档（中文版）

版本：2026-10-13。写给五位组员（Alex、Hans、Irene Li、Ana Liu、Jiawei），也可以交给各自的 LLM 作为参考。内容与英文版 [discussion_brief_en.md](discussion_brief_en.md) 一致，两者有出入时以英文版为准。

---

## 0. 阅读说明（给组员和 LLM）

- **现状：**团队**还没有选定**主实现论文。候选有三篇（第 3 节）。目前的推荐是以 **DIMCA** 为主论文，Colonnade 第二，6TP 第三。这是供讨论的建议，不是决定。
- **论文资格规则（来自往年的 Final Project 要求，见 1.1 节）：**论文只能来自 ISSCC、JSSC、TBioCAS、IEEE Spectrum、Science 或 Nature，而且**不超过 5 年**；其他情况要逐个申请教授批准，并且"不推荐"。**三篇里只有 DIMCA 直接符合。**Colonnade（JSSC，2021 年 7 月）刚好超过 5 年，6TP 发表在 TCAS-II，不在列表里。
- **事实与推断：**数字、图号和表号都出自论文全文，标 **（推断）** 的除外。推断是我们自己的分析，需要核对。
- **AI 使用（教授已说明）：**syllabus 原文写的是 AI 只用于学习和收集信息，不能用来写代码。教授在 2026-10-09（周五）和组员讨论时表示，**和 LLM 充分讨论形成方案之后，再让 LLM 生成代码是可以接受的**。所以 LLM 可以帮忙理解论文、讨论取舍和架构；方案定下来之后，也可以生成 RTL、测试平台和 Python 黄金模型。设计决定仍由团队负责，每个模块都要能讲清楚、能验证。
- **公式**用 LaTeX 书写。
- 已经放弃的方向（RO-PUF、CIS+PUF、SerDes/FEC、Ising、抗辐射 SRAM 等）只在第 9 节简要列出，避免被重新提出。

---

## 1. 决定选题的课程约束

来自 ECE1388 2026F syllabus：

| 约束 | 对项目的影响 |
|---|---|
| 工艺：TSMC 65 nm（课程 PDK）；Cadence Virtuoso、Spectre、DRC/LVS/PEX、ModelSim、Synopsys 综合、Innovus 布局布线 | 其他工艺的论文要按 65 nm 重新确定尺寸 |
| 4–6 人一组；第 7–14 周（约 8 周） | 工作要能清楚地分给 5 个人 |
| 交付物：**含 padframe 的完整、经过验证的芯片版图**，最后是**整芯片 LVS** | 评分对象是整颗芯片，不是一个漂亮的单元。阵列规模、pad 数量和整芯片 LVS 的运行时间都很重要 |
| 方法学：全定制数字 + 综合数字 + 混合信号仿真 + 全定制与自动版图 | 好的题目应同时有全定制模块和综合 RTL 模块 |
| 默认题目是 CMOS 图像传感器；其他题目 "subject to limitations" | 我们的题目需要在 project definition（2026-11-06 截止）之前得到教授同意 |
| Final project 占总成绩 50% | |

里程碑（syllabus）：project definition → 系统框图（WU1）→ 单元与仿真（第 1 次展示，WU2）→ 完整原理图 → 单元版图（WU3）→ padframe 内的完整版图（最终展示）→ LVS（最终报告）。

### 1.1 往年的 "Final Project Guidelines (Tentative)"

今年的要求还没有发布。往年版本补充了下面这些内容。和 2026 syllabus 冲突的地方，在新要求发布前以 syllabus 为准。

| 规则（往年要求） | 对我们的影响 |
|---|---|
| 论文只能来自 **IEEE Spectrum、ISSCC、JSSC、IEEE TBioCAS、Science、Nature**（含集成电路的论文） | DIMCA（JSSC）和 Colonnade（JSSC）的期刊符合；**6TP（TCAS-II）不符合**，需要批准 |
| **不要选超过 5 年的论文**；更早的或其他期刊的论文要逐个申请批准，并且"不推荐" | **DIMCA（2024）没问题。Colonnade（JSSC vol. 56, no. 7，2021 年 7 月）到项目开始时刚好超过 5 年**；Yu JSSC 2022 没问题；TSMC ISSCC 2021 太旧 |
| 题目要在项目**第一周或之前**（第 7 周）得到教授批准 | 主论文要尽早定 |
| 面积预算约 **4 mm²（含 padframe）**，有理由可以超出 | 64×16 的宏加外壳很容易放下；padframe 可能占大头，要判断是 core-limited 还是 pad-limited |
| 课程提供 padframe 库（原理图 + 版图） | pad 数量以这个库为准 |
| 组员人数"通常 3–4 人，特殊情况 2 或 5 人"（2026 syllabus 写的是 4–6 人） | 按 2026 syllabus，5 人没问题 |
| 工作量和展示时间要**大致平均**分配；最终报告要写清**每个人具体做了什么** | 第 5.5 节的分工要保持均衡、可追溯 |
| Project definition 要包含：题目、成员、目标功能、**详细规格表**、应用/动机、粗略**框图**、粗略**平面布局图（floor plan）**，每页引用来源 | 第 5 节已有框图；规格表和平面布局图还要做 |
| 系统框图阶段：定量的框图，含 I/O 和时序波形；细化的平面布局图，标出模块尺寸和 pad 排布 | |
| 每次展示/书面更新至少引用 **3 个课程知识点**（讲义页码或教材章节），用大绿勾 ✓ 标出；到第 12 周，设计里要用到**至少 70% 的课程内容** | 尽早把各模块对应到课程知识点（SRAM、加法器、logical effort、低功耗、时序、I/O、DFT 等） |
| 每组展示约 5–10 分钟；按 **What? Why? How?** 的顺序；"Why?" 最容易被忽略；先讲传统做法 | 应用故事（第 7 节）和"传统 SRAM + MAC 对比 CIM"负责回答 "Why?" |
| 第 13 周：padframe 内的完整版图（还不要求顶层 DRC/LVS）；第 14 周：整芯片 DRC + LVS 和最终报告 | |
| 最终报告：2 页文字 + 图，PDF 和 HTML 两种格式，不超过 10 MB，附最终 DRC 和 LVS 的汇总页以及 Cadence 库路径 | |
| 评分：展示 45%（书面更新 + 两次展示），技术内容 45%（系统设计、原理图、版图、DRC、LVS、报告），参与 10%（提问、填写反馈表） | |
| 幻灯片规定：第 1 页放展示者的照片和专业，页码，字号不小于 16 pt，每条要点一行，每张借用的图下面写完整出处，每分钟不超过 2–3 页，角落里保留框图并高亮当前讲的模块 | |
| 往年时间表：第 7 周定义，第 8 周系统框图（不超过 5 页），第 9 周单元与仿真，第 10 周休息，第 11 周完整原理图 + 第一次展示，第 12 周单元版图，第 13 周 padframe 内版图 + 最终展示，第 14 周 LVS + 报告 | 和 2026 syllabus 的顺序相近，以 2026 的日期为准 |

往届学生的非官方经验（权重低于上面两份文件）：教授看重应用故事和背景（医疗、航天、AI），不亚于电路细节，答辩时会问得很深。（那位学生说论文在 10 年以内即可，往年要求写的是 5 年，以 5 年为准。）

---

## 2. 成员与论文归属

| 成员 | 提出的论文 | 备注 |
|---|---|---|
| Irene Li、Ana Liu | **6TP**（TCAS-II 2024，模拟 BNN CIM） | |
| Alex、Hans | **Colonnade**（JSSC 2021，数字位串行 CIM） | Alex 希望主要做数字 |
| Jiawei | **DIMCA**（JSSC 2024，带近似压缩器的数字 CIM）+ 数字 SoC/NPU 外壳 | |

五个人都偏数字。团队必须选**一篇**作为主实现论文，另外两篇可以贡献思路（第 5.6 节）。

---

## 3. 三篇候选论文

### 3.1 DIMCA（Jiawei 提出）

C.-T. Lin, D. Wang, B. Zhang, G. K. Chen, P. C. Knag, R. K. Krishnamurthy, M. Seok（Columbia + Intel），"DIMCA: An Area-Efficient Digital In-Memory Computing Macro Featuring Approximate Arithmetic Hardware in 28 nm," *IEEE JSSC*, vol. 59, no. 3, pp. 960–971, Mar. 2024，DOI 10.1109/JSSC.2023.3313519。**有实测芯片。**它不是 Colonnade 组的论文，只是把 Colonnade 列为参考文献 [24]。

| 项目 | 原文 |
|---|---|
| 阵列 | 256 行 × 64 列（16 kb） |
| 位单元 | 标准 6T + 2 个传输管做 XNOR，即 8T（Fig. 4）。激活值经 MWL/MWLB 按位串行送入，乘积出现在 MAC 位线（MBL）上 |
| 每列 | 16 个压缩器（每个数 16 行中 1 的个数）→ 一个 16 输入加法树 → 一个 11 位移位累加器。最后减去 $-1$ 的个数，即 $256-\#(+1)$，得到二进制补码结果 |
| 时序 | 4 个周期完成"4 位 256 维激活向量 × 1 位 256×64 权重矩阵"（每个激活位一个周期） |
| 两个版本 | **DIMCA1**：单近似压缩器，4 位激活 / 1 位权重，CIFAR-10 准确率 90.41%。**DIMCA2**：双近似压缩器，1b/1b，86.96% |
| 近似压缩器 | 用交错的 AND/OR 门代替全加器（AND 可能产生 $-1$ 误差，OR 可能产生 $+1$ 误差，交错放置使误差均值接近 0）。晶体管数比精确压缩器少 40%（单近似）和 55%（双近似）。误差是**确定的** |
| 全加器 | 自定义 12T 传输管/传输门全加器，$1.764\,\mu\text{m}^2$；插入反相器，使串联的传输管不超过两个（解决阈值压降，Fig. 6、Fig. 8） |
| 密度 | 精确版每列需要 247 个全加器，19.5 T/b；DIMCA2 为 13.67 T/b（少 30%） |
| 误差 | 最坏 RMSE 为 4.03%（DIMCA1）和 6.76%（DIMCA2） |
| 对训练的依赖 | 用普通训练时，1b/1b 的 CIFAR-10 准确率只有 50.9%（DIMCA1）和 25.2%（DIMCA2）；精确硬件为 89.6%。**近似感知训练**后恢复到 89.0% 和 86.9%（Fig. 10） |
| 数制（MB-XNOR） | 每个激活位取 $\pm1$：$x=\sum_{i=0}^{N-1} b_i 2^i$，$b_i\in\{+1,-1\}$。权重取 $\pm1$。用一个小查找表把补码转成 MB-XNOR（Table I）。准确率比补码高约 5–6%（Fig. 11） |
| 结果 | 28 nm，0.5–1.1 V。DIMCA2 为 932–2219 TOPS/W，DIMCA1 为 458–990 TOPS/W（都按 1b/1b 归一化）。面积 0.049 mm²（DIMCA1）和 0.033 mm²（DIMCA2）。写入全部权重需要 752 MHz 下 256 个周期 |
| 论点 | 模拟 CIM 在最坏 PVT 下 RMSE 可达 22.5%（Fig. 2），数字更鲁棒 |

对我们的关键影响：

1. **MB-XNOR 不能表示 0。**$b_i\in\{\pm1\}$ 时，4 位激活只能取奇数 $-15,-13,\dots,15$。原文说不能用 ReLU，改用 tanh（Fig. 13 用的是 3 位 tanh）。外壳里如果写的是"ReLU + 重量化"，要么改成 tanh / leaky ReLU 并保留 MB-XNOR，要么用普通补码或无符号激活并接受较低的准确率。
2. **近似压缩器必须配合近似感知训练。**建议：**主数据通路用精确压缩器**（准确率不依赖训练），再加一两列近似压缩器作为对比和创新点。
3. **28 nm 到 65 nm。**数字电路重新确定尺寸即可；和原文比较时要说明工艺差异，或者做归一化。
4. 12T 传输管全加器有阈值压降问题；在 65 nm 下要重新检查噪声容限，否则就退回标准的 28T 镜像全加器（面积更大，但更稳）。

### 3.2 Colonnade（Alex、Hans 提出）

H. Kim, T. Yoo, T. T.-H. Kim, B. Kim, "Colonnade: A Reconfigurable SRAM-Based Digital Bit-Serial Compute-In-Memory Macro for Processing Neural Networks," *IEEE JSSC*, vol. 56, no. 7, pp. 2221–2233, Jul. 2021，DOI 10.1109/JSSC.2021.3061508。**65 nm，有实测芯片**，128×128 阵列。

| 项目 | 原文 |
|---|---|
| 位单元（Fig. 7、Fig. 17） | 6T SRAM + XNOR + 两个 2:1 MUX + 全加器，上下堆叠；$1.88\times5.60\,\mu\text{m}=10.53\,\mu\text{m}^2$。输入从 BL/BLB 送入（与写操作共用）。约 40–50 个晶体管 **（推断）** |
| 单元类型 | **Type-A**：SRAM + XNOR + 全加器（乘加）。**Type-B**：只用全加器（符号扩展 / 进位余量） |
| 列 MAC | $B_w$ 个 Type-A 单元 + $\lceil\log_2 N\rceil$ 个 Type-B 单元竖向堆叠，构成行波进位加法器（$N$ 为列数；128 列时 Type-B 为 7 个） |
| 点积 | 同一行组的 $N$ 个列 MAC 横向串联；部分和从左往右流，每经过一列加上 $\pm w_i$ |
| 可重构精度 | 权重位数 = 每个行组里 Type-A 的行数；128×128 在 1 位时可做 16 个点积，9 位时 8 个，16 位时 5 个（Fig. 9） |
| 输入编码（Table I） | 每个输入位 $s^{(b)}\in\{0,1\}$ 代表 $-1$/$+1$：$x=\sum_{b=0}^{B_x-1}2^b(2s^{(b)}-1)$。输入位为 $-1$ 时 XNOR 输出 $\overline{w}$，进位输入 $C_0=1$，得到 $\overline{w}+1=-w$ |
| 每周期部分和 | $P^{(b)}=\sum_{i=0}^{N-1}(2s_i^{(b)}-1)\,w_i$ |
| 后累加器（Fig. 11） | $Y=\sum_{b=0}^{B_x-1}2^b P^{(b)}$，在阵列外 |
| 流水线（Fig. 13–14） | 每隔 $128/K$ 列插一列寄存器，$K\in\{1,2,4,8,16\}$。1 位：18.2 → 138.4 MHz；16 位：16.4 → 75.8 MHz |
| 吞吐量 | $\text{Throughput}=\dfrac{2\,N\,D\,f_{\text{clk}}}{B_x}$，$D$ 为并行点积数。验算：$2\cdot128\cdot16\cdot138\,\text{MHz}\approx565$ GOPS，论文写 567 |
| 能效 | 0.6 V 实测：117.3 TOPS/W（1 位）到 2.06 TOPS/W（16 位） |
| 面积 / 功耗分布 | 位单元阵列占面积 83.9%、功耗 60.2%；BL 驱动占功耗 28.8% |

说明：和 MB-XNOR 一样，$\pm1$ 输入编码表示不了 0。可以把无符号数 $u$ 映射为 $x=2u-(2^B-1)$，再在输出端减去常数 $(2^B-1)\sum_i w_i$ **（推断，原文没有讨论）**。原文 9b×9b×128 例子的 24 位输出比最坏情况 $B_w+\lceil\log_2N\rceil+B_x$ 少 1 位 **（推断）**。

### 3.3 6TP（Irene、Ana 提出）

I. Shah, K. Sarfraz, M. Chan（HKUST），"An Efficient 6TP SRAM-Based CIM Macro With Column ADCs for Binarized Neural Networks," *IEEE TCAS-II*, vol. 71, no. 5, pp. 2509–2513, May 2024，DOI 10.1109/TCSII.2024.3379330。**65 nm LP，只做到版图后仿真（没有流片）。**5 页的 brief。

| 项目 | 原文 |
|---|---|
| 电源 | $V_{DD}=1.2\,\text{V}$，$V_{DDL}=0.67\,\text{V}$ |
| 阵列 | 96 行 × 128 列：上 64 行做 MAC，下 32 行做比较器失调校准；第 129 列是增益校准用的复制列 |
| 位单元 | 访问管换成 **PMOS** 的 6T；$1.8\times0.6\,\mu\text{m}$（代工厂 SRAM 级别的密度；我们按逻辑规则画会大好几倍 **（推断）**） |
| MoM 电容 | 盖在阵列上方，只在计算模式下接到 BL；电容值没有给 |
| 编码 | 输入 $x\in\{0,1\}$ 加在 WL 上，权重 $w\in\{+1,-1\}$ 存在单元里 |
| 累加方式 | **电流模式**（不是电荷共享）。BL/BLB 先预放电到 0；有效行的 WL 从 $V_{DD}$ 拉到 $V_{DDL}$，持续 400 ps，给 BL 或 BLB 充电 |
| 传递关系 | $\Delta V_{BL}=V_{BL}-V_{BLB}\approx k\sum_i x_i w_i$，从 Fig. 10 读出 $k\approx2.5\,\text{mV}$ **（推断）**；摆幅控制在 240 mV 以内以保证线性度 |
| 列 ADC | 5 位电荷平衡单斜率（CB-SS）：1 个 SA + 1 个 DFF + 2 个脉冲控制电流源，没有斜坡发生器。第 1 个周期得到符号位；之后 15 个周期每次向电压较低的 BL 注入 $2k$；大小关系翻转的周期给出温度计码 |
| 输出码 | $\text{code}\approx\min\!\left(\left\lceil\dfrac{|DP|}{2}\right\rceil,15\right)$，所以 $|DP|$ 在约 30 处饱和 **（推断）** |
| 时钟 | 370 MHz；5 位模式为 1 个 MAC 周期 + 15 个 ADC 周期；1 位模式只取符号 |
| 校准 | 失调：用 32 个复制行做二分搜索，上电时逐列校准。增益：用复制列对 CHG_PLS 脉宽做 6 步二分搜索（6 位微调 C0–C5） |
| 结果 | 984 / 157.6 TOPS/W（1 位 / 5 位），242 / 15.16 TOPS/mm²；3000 次 MC 下 MAC 标准差 5.4 mV；SA 失调 $\sigma=25.3\,\text{mV}$；MNIST 96.5%，CIFAR-10 87.2% |
| 前后不一致 | Table II 写 5 位能效为 79 TOPS/W，摘要和正文写的是 157.6 |

6TP 明显是从 C. Yu et al., "A 65-nm 8T SRAM CIM Macro With Column ADCs…," *IEEE JSSC* 57(11), 2022 演化来的（它的参考文献 [10]，和 Colonnade 同一个研究组）。Yu 的论文补上了 6TP 没写的细节：复制单元注入失调的方法（Fig. 12）、失调 $\sigma=14.2\,\text{mV}$ 的 StrongARM SA，以及周期数按 $2^N-1$ 增长的 ADC。Yu 的 Table II 中，能效从 490 TOPS/W（1 位 ADC）降到 15.8 TOPS/W（5 位）；$490/15.8\approx31=2^5-1$，说明 ADC 扫描主导了能耗 **（推断）**。

---

## 4. 对比

| | DIMCA | Colonnade | 6TP |
|---|---|---|---|
| 类型 | 数字（8T XNOR + 压缩器 + 加法树） | 数字（每个单元里都有全加器） | 模拟电流模式 + 列 ADC |
| 工艺 | 28 nm（需要换算） | **65 nm** | **65 nm** |
| 证据 | 实测芯片，2024 | 实测芯片，2021 | 只有后仿，2024 |
| 是否符合往年规则（列表期刊、不超过 5 年） | **符合**（JSSC 2024） | **临界**：JSSC，但 2021 年 7 月刚好超过 5 年 | **不符合**：TCAS-II 不在列表里 |
| 论文细节 | 12 页，充分 | 13 页，最完整 | 5 页；配合 Yu 2022 够用 |
| 复杂度在哪里 | 列底部外围：压缩器、全加器、加法树、累加器（可以分给几个人） | 一个约 10.5 µm² 的单元 + 横向进位链时序（难拆分） | 模拟：PMOS 电流积分、MoM 电容、SA 失调、电流源 ADC、校准 |
| 验证方式 | 与黄金模型逐位比对 | 逐位比对 | 统计（Monte Carlo、INL/DNL） |
| 对训练的依赖 | 只有近似列需要 | 无 | 需要 BNN 训练 |
| 是否适合全数字团队 | 最适合 | 适合 | 最不适合 |
| 主要风险 | 数制 / 激活函数的选择；12T 全加器阈值压降；工艺差异 | 单元版图拼接；进位链时序；工作量集中在单元上 | 模拟线性度、失调、漏电；带寄生的仿真耗时长 |

### 推荐（待团队决定）

| 排名 | 论文 | 理由 |
|---|---|---|
| **1** | **DIMCA** | 全数字。位单元简单，复杂度在列底部外围，可以由三个人分别做全定制，另外两人做 RTL。Jiawei 的外壳方案已经写好。论文新，有实测数据。**三篇中唯一不需要批准就符合往年期刊和 5 年规则的** |
| 2 | Colonnade | 同为 65 nm，论文最详细，不依赖训练，有实测。但几乎所有复杂度都在一个单元里，很难分给 5 个人，Type-A/B 结构和行波进位时序最难调。刚好超过 5 年，需要教授批准 |
| 3 | 6TP | 核心是模拟，对全数字团队风险最大。TCAS-II 不在列表期刊里，需要教授批准 |

从技术上看，DIMCA 和 Colonnade 差距不大，Colonnade 同工艺、可以和原文一对一比较也很有吸引力。论文年限规则让天平更偏向 DIMCA：选 Colonnade 就要向教授申请例外。只把 Colonnade 作为引用的思路（第 5.6 节）不受影响，因为规则针对的是主论文。

---

## 5. 如果选 DIMCA，推荐方案

### 5.1 规模

64 行 × 16 列（Jiawei 的提案）。64 行时每列只需要 4 个 16 输入压缩器和一个 4 输入加法树 **（推断）**。64 行的 popcount 用 7 位就够；4 位激活按位串行输入时，累加器大约需要 11 位 **（推断）**。缩小规模是为了在 8 周内完成仿真、放进 padframe 并跑完整芯片 LVS，不是因为硅面积本身。

### 5.2 选 DIMCA 时要一起定的三件事

1. **主数据通路用精确压缩器**，再加一两列近似压缩器作对比。
2. **数制与激活函数：**MB-XNOR + tanh/leaky ReLU（忠实于原文），或补码 + ReLU（网络更简单，准确率较低）。外壳的后处理取决于这个选择。
3. **28 nm 到 65 nm** 的尺寸换算，以及和原文比较时怎么归一化。

### 5.3 芯片框图（推断）

```
 SPI 引脚（约 4 个 pad）
     │
 SPI → APB 桥（综合）
     │ 片内 APB
 ┌───┴────────────┬────────────────────┐
 配置寄存器       序列器 / 地址发生器     激活缓冲
 （模式、精度、     BUSY/DONE            + 比特平面串行器
  数制、θ、偏置）                         （MB-XNOR 查找表）
     │                  │                    │ MWL/MWLB
 ┌───▼──────────────────▼────────────────────▼───┐
 │ DIMCA 宏，64 × 16，8T XNOR 单元（全定制）         │
 │ 每列：4 个 16 输入压缩器 → 加法树 → 移位累加器     │
 └──────────────────────┬─────────────────────────┘
                        │ 每列结果
 格式修正（减去 #(−1)）→ 多比特权重组合 → 偏置 / 激活 / 重量化（综合）
                        │
                  输出缓冲 → SPI
```

AXI-Lite 信号太多，引不到 pad 上；片内用 APB，片外用 SPI。

### 5.4 外壳范围：必做与扩展

- **必做：**SPI→APB、配置寄存器、比特平面串行器、移位累加之后的结果格式修正、BUSY/DONE。
- **扩展：**序列器和地址发生器、偏置、激活与重量化、性能计数器（周期、MAC、停顿）、IRQ。

### 5.5 5 人分工建议

| 成员 | 内容 | 类型 |
|---|---|---|
| Irene | 8T XNOR 位单元、64×16 阵列、MWL/MWLB 驱动、写电路和读出 | 全定制 |
| Ana | 16 输入压缩器（精确版 + 单近似版）、12T 传输管全加器（检查阈值压降） | 全定制 |
| Hans | 4 输入加法树、行波进位加法器、11 位移位累加器；padframe 与整芯片 LVS | 全定制 + 集成 |
| Alex | 精度控制和比特平面串行器、MB-XNOR 查找表、结果格式修正、多比特权重组合（借鉴 Colonnade）、偏置/激活/重量化；综合与 P&R | 综合数字 |
| Jiawei | SPI→APB、配置寄存器、序列器和地址发生器、缓冲与握手、状态和性能计数器；黄金模型（含近似误差和 6TP 误差模型）与顶层验证 | 综合数字 + 验证 |

代码（RTL、测试平台、黄金模型）可以在每个模块的方案讨论清楚之后由 LLM 生成；模块负责人要审查、验证并能讲清楚。

### 5.6 另外两篇怎么用

- **Colonnade：**DIMCA 只支持 1 位权重。把权重的第 $k$ 位存在第 $k$ 列，在外壳里组合：
  $$
  y=\sum_{k=0}^{B_w-1}2^k\,y_k
  $$
  这样得到可配的权重精度，可以和 Colonnade 的 1–16 位可重构精度做对比。
- **6TP：**不做电路，只把原文给出的误差（MAC 标准差 5.4 mV，约为满量程的 1.2%）放进 Python 模型，在同一个网络上比较"模拟 CIM 的准确率"和"我们的数字 CIM 的准确率"。这样几乎不增加工作量就能回答"为什么选数字" **（推断）**。

---

## 6. 备用方案

### 6.1 如果选 Colonnade（"Mini-Colonnade-65"）

32 列 × 32 行 Colonnade 单元（$N=32$，Type-B 5 行），权重和输入 1–8 位，每 8 列一列寄存器（4 级流水线），输出位宽 $B_w+5+B_x$（4b/4b 时 13 位）。估算示例：4b/4b、$D=3$、100 MHz 时为 $\dfrac{2\cdot32\cdot3\cdot100\,\text{MHz}}{4}=4.8$ GOPS **（推断）**。数字阵列面积约 $1024\times10.53\,\mu\text{m}^2\approx0.011\,\text{mm}^2$ **（推断）**。分工：单元；阵列拼接 + 驱动 + 寄存器列；RTL（后累加器、FSM、SPI）+ 综合/P&R；黄金模型 + 验证；padframe + LVS。主要风险：单元版图能否干净拼接（尽早做 2×2 的 DRC/LVS），晶体管级仿真慢（只对一行做带寄生仿真，其余用行为模型）。

### 6.2 如果选 6TP（"BinCIM-SoC-65"）

保留 96 行（64 行 MAC + 32 行校准），列数缩到 32 列 + 1 列复制列。数字外壳：产生 PDCH/WL/SAE/CLK_FF/CHG_PLS 的时序 FSM（Fig. 7）、失调和增益校准 FSM、温度计码转二进制、可配 ADC 位数（只取符号 1 个周期，5 位时 16 个周期）、位串行多比特输入 $y=\sum_{j=0}^{B_x-1}2^j DP_j$、零跳过（输入为 $\{0,1\}$；全零向量或比特平面直接跳过，省掉 15 个 ADC 周期，5 位模式下 ADC 占功耗 62%，Fig. 9d）、向量长度控制、BN 阈值 $a=\operatorname{sign}(y-\theta)$、SPI→APB。分工：Irene 单元/阵列/MoM/MC；Ana CB-SS ADC（SA、电流源、CHG_PLS 微调）；Hans WL 驱动、译码器、写驱动、padframe/LVS；Alex 各个 FSM + 后处理 + 综合/P&R；Jiawei 寄存器/APB/SPI + 黄金模型。

### 6.3 双宏方案（之前讨论过，现在不推荐）

DIMCA 64×16 和 6TP 96×16 共用一套外壳和一个 64 维输入寄存器，在同一颗芯片上做模拟与数字的对比。当时 Irene 和 Ana 想做模拟，所以推荐过；五个人都表示偏数字之后不再推荐，因为要做两个全定制宏。

---

## 7. 应用故事

教授看重真实应用。建议的叙事：可穿戴或物联网设备上的常开边缘 AI（活动识别、关键词唤醒、心电异常检测），电池供电，能效是第一指标。可配精度的外壳是系统级卖点：常开筛查时用低精度，需要时切换到高精度。

要准备回答的问题：
- 为什么用数字而不用模拟 CIM？（DIMCA Fig. 2 的论点；我们的 6TP 误差模型对比。）
- 数制只有 $\pm1$ 时，ReLU 之后的 0 怎么处理？（第 3.1 节第 1 点。）
- 近似压缩器损失多少准确率，为什么可以接受？（误差确定 + 近似感知训练。）
- 和"SRAM + MAC 单元"相比，CIM 到底省在哪里？（权重不离开阵列，不需要逐个权重经过位线读出和总线搬运。）

---

## 8. 待团队讨论的问题

1. **主论文：**DIMCA、Colonnade 还是 6TP？
2. 如果选 DIMCA：MB-XNOR + tanh，还是补码 + ReLU？做几列近似压缩器，还是不做？
3. pad 数量上限（决定用 SPI 还是并行接口）；查看课程提供的 padframe 库和约 4 mm² 的面积预算。
4. 阵列规模（DIMCA 建议 64×16）。
5. 在 project definition 之前问教授：(a) 不做 CIS 的题目可以吗；(a2) 今年的论文规则是否仍是"列表期刊、不超过 5 年"（只有选 Colonnade 或 6TP 时才有影响）；(b) 全数字设计是否满足方法学里的 AMS 要求（全定制单元仍要做晶体管级仿真，所以大概率可以 **（推断）**）；(c) "复刻论文的宏 + 自己设计的数字外壳"这个范围是否可以接受。
6. 谁负责网络训练（近似列和准确率对比都需要）？
7. Project definition 需要的规格表和粗略平面布局图（往年要求）。
8. 芯片各模块与课程知识点的对应表（每次展示至少 3 个绿勾，第 12 周前覆盖 70%）。

---

## 9. 已经考虑并放弃的方向（没有新理由不要重新提出）

| 方向 | 放弃原因 |
|---|---|
| RO-PUF 身份控制器（"OptiTrust-65 Lite"） | 2026-10-09 被 CIM 取代；AI 故事更弱 |
| CMOS 图像传感器 + 像素 FPN PUF | 主论文（Cao，TCAS-I 2015）超过 10 年；更新的 CIS-PUF 工作不是 IEEE 电路论文 |
| ASCH-PUF（Rice，JSSC 2023，65 nm） | 找到的最好的 PUF 论文，但团队选了 AI/CIM |
| CIM 上加 SRAM 上电 PUF | 只作为最后的扩展想法 |
| TSMC ISSCC 2021 数字 CIM（22 nm） | 只有 2 页会议论文，详细参考换成了 Colonnade；也超过了 5 年 |
| Yu et al. JSSC 2022 8T 模拟 CIM 作为子阵列 | 已被取代；现在只作为 6TP 的细节参考 |
| SerDes、FEC/CRC、ASCON、Ising 退火、抗辐射 SRAM、数字 SNN、HDC | 作为备选研究过，未采用 |

---

## 10. 参考文献

1. C.-T. Lin et al., "DIMCA: An Area-Efficient Digital In-Memory Computing Macro Featuring Approximate Arithmetic Hardware in 28 nm," *IEEE JSSC*, 59(3), 960–971, 2024, DOI 10.1109/JSSC.2023.3313519.
2. H. Kim, T. Yoo, T. T.-H. Kim, B. Kim, "Colonnade: A Reconfigurable SRAM-Based Digital Bit-Serial Compute-In-Memory Macro for Processing Neural Networks," *IEEE JSSC*, 56(7), 2221–2233, 2021, DOI 10.1109/JSSC.2021.3061508.
3. I. Shah, K. Sarfraz, M. Chan, "An Efficient 6TP SRAM-Based CIM Macro With Column ADCs for Binarized Neural Networks," *IEEE TCAS-II*, 71(5), 2509–2513, 2024, DOI 10.1109/TCSII.2024.3379330.
4. C. Yu, T. Yoo, K. T. C. Chai, T. T.-H. Kim, B. Kim, "A 65-nm 8T SRAM Compute-in-Memory Macro With Column ADCs for Processing Neural Networks," *IEEE JSSC*, 57(11), 3466–3476, 2022, DOI 10.1109/JSSC.2022.3162602.
5. Y.-D. Chih et al., "An 89TOPS/W and 16.3TOPS/mm² All-Digital SRAM-Based Full-Precision Compute-In Memory Macro in 22nm for Machine-Learning Edge Applications," ISSCC 2021, paper 16.4, DOI 10.1109/ISSCC42613.2021.9365766（仅作架构参考）.
6. 6. Y. Ju, Y. Wei, J. Gu, "A 65 nm General-Purpose Compute-in-Memory Processor Supporting Both General Programming and Deep Learning Tasks," *IEEE JSSC*, 60(4), 1500–1511, 2025, DOI 10.1109/JSSC.2024.3453114.
