# Final-project requirement map

Verified October 25, 2026 against the supplied local sources. Requirements below are a practice benchmark for this project. This summary does not replace the handout or later announcements.

## Authoritative files

All are in `/Users/ireneli/Library/Mobile Documents/com~apple~CloudDocs/School/Ece1388`:

- `Final+Project.pdf`, titled **Final Project Guidelines (Tentative)**,17 PDF pages. Its year is not established by the title; do not invent a2026 version label.
- `outline_2026.pdf`, p.1: newer dated schedule; the handout itself says the outline contains the latest schedule.
- `syllabus_2026_pages_5_6_removed.pdf`, pp.1,3–4: current methodology and team/project description.

## Requirements versus design choices

| Source | What it actually asks for | Evidence to prepare |
|---|---|---|
| Handout §1 p.1; syllabus p.1 and pp.3–4 | Complete verified IC layout including padframe; demonstrate the course design methodology. TSMC65nm is the supported course technology. | Hierarchy, custom circuits, synthesized logic, simulations, layout/padframe and verification. |
| Handout §3 p.2 | Approximately4mm² including padframe, with justified deviations. Topic/venue/age constraints are listed; paper preferably≤5years old from named venues. | Area budget and correctly cited2025 JSSC GPCIM paper. |
| Handout §5.1 pp.3–4 | Project definition must contain title and team members. Function, detailed specs, applications, rough diagram/floorplan and other listed extras are **optional at this initial milestone**. | Short definition; begin planning the optional items for later refinement. |
| Handout §5.2 pp.4–5 | Target performance-specification table; compare achieved specifications in the final presentation and explain differences. Quantitative block diagram: input/output, interfaces, signal type, operational parameters and system response. Refined floorplan with dimensions/pads. | This project's diagram/interface draft, then numeric targets, representative waveforms and a physically informed floorplan. A diagram alone does not finish this milestone. |
| Handout §5.3 p.5 | Circuit implementations, proper format/impedance/timing interfaces, bias/control waveforms and simulations; preserve hierarchy. | Loaded SRAM/compute/periphery simulation and integrated control/data evidence. |
| Handout §5.4 p.5 | Complete hierarchical schematic implementing the system and its interfaces. | Consistent block instances, names and connections; whole-system function. |
| Handout §5.5 pp.5–6 | Cell layouts, meaningful matching signals, DRC and LVS; start checks early. | Verified cells and abutting arrays, with source/layout agreement. |
| Handout §5.6 p.6 | Complete chip layout within provided padframe and final presentation. Top-level DRC/LVS need not be complete at this presentation stage. | Core within padframe, integration progress and final design story. |
| Handout §5.7 p.6 | Complete-chip DRC and LVS; final report2pages text plus figures, individual contributions, final DRC/LVS summary pages and Cadence library path. Supplied handout specifies PDF+HTML and≤10MB total. | Reproducible final verification and concise chip-specific report; check for newer format instructions. |
| Handout §4 pp.2–3 | Written update≤5slides PDF; presentations approximately5–10min/team; organize What/Why/How. At least3new lecture/textbook references each update/presentation, with **blue** checkmarks; by week12 demonstrate at least70%of lecture topics used. | Trace real design choices to lecture topic+slide or textbook section+page; avoid invented coverage. |
| Handout §7 p.8 | Presentation checklist, including≥16pt text, numbered slides, full figure attribution, balanced speaking and highlighted block context. | Apply when preparing actual slides; this architecture note is not a slide deck. |

The current syllabus says teams are typically4–6; this is more specific/current than the handout's typical3–4 with exceptions. The five-person team fits the syllabus description. [Syllabus p.3, Final project; handout §5.1 p.3.]

## Schedule from the2026 outline, p.1

| Milestone | Source wording/date | Interpretation |
|---|---|---|
| Definition/team | Week7, October23 | Earlier discussion brief's November6 definition claim is outdated. |
| Written system outline | Week9, November6; due Tuesday | November3 is an inferred calendar date, not separately verified. |
| Cells/simulation | Week10, November13 | Development milestone. |
| First presentation / complete schematic | November20 | Dated outline entry. |
| Cell layout | November27 | Development milestone. |
| Complete layout/padframe; second presentation | Approximately December4, TBD | Tentative. Full-chip LVS optional at this presentation. |
| Final report / full-chip DRC+LVS | Approximately December22, TBD | Tentative; later announcements may change it. |

## Measurements: do not overstate the requirements

The handout requires target-versus-achieved performance and simulations showing operation. It does **not** prescribe a fixed checklist of pJ/MAC, Monte Carlo counts, neural-network accuracy, CPU speedup, or matching the paper's frequency.

Our proposed evidence is bit-exact computation; custom memory/compute functionality; safe CCU/DOMEM handoffs; cycles and achieved timing; layout area; and workload energy if supported by valid electrical simulation. Define scope, supply/load, workload and included blocks for each result. Arithmetic issue counts are not elapsed cycles. A DNN-only implementation cannot reproduce full-processor/CPU-mode latency claims.

## Manual way to verify this map

Open the three source PDFs in a PDF reader. Use its page selector to visit the pages above, match the numbered section headings and read the exact wording. Check outline p.1 against the handout's week table before using dates. No course-site announcement, Cadence operation or remote action was executed for this summary.
