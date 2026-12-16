# Experiment 10: Dynamic Production Line Balancing Using PLC-Based Workstation Control

A browser-based 3D industrial automation simulator for the Mechanical Engineering Automation Lab open-ended experiment, featuring a deterministic discrete-event simulation engine, a virtual PLC state-machine controller with live ladder logic, real-time performance analytics, and automated experiment reporting.

## Live Demonstration
- **Live Website (GitHub Pages)**: [https://armantorgal-cmyk.github.io/dynamic-production-line-balancing/](https://armantorgal-cmyk.github.io/dynamic-production-line-balancing/)
- **Source Repository**: [https://github.com/armantorgal-cmyk/dynamic-production-line-balancing](https://github.com/armantorgal-cmyk/dynamic-production-line-balancing)

> No software installation is required—anyone can open the live website link on desktop or mobile browsers to run the full 3D simulation.

---

## 1. Experiment Objective
Develop a PLC-based automated production line that dynamically redistributes compatible flexible tasks between workstations based on real-time availability, workload, and buffer queue status—demonstrating how dynamic task allocation reduces bottlenecks, minimizes idle time, and improves production efficiency.

## 2. Simulation Features
- **Realistic 3D Production Line**: Epoxy factory floor, safety perimeter walkways, extruded aluminum conveyor frames, rotating steel rollers, pneumatic press/fitting/packaging actuators, S3 inspection laser cone, photoelectric proximity sensors (`I0.0`–`I0.4`), 3-color industrial tower lights, 3 intermediate buffers, and a NEMA-style PLC control cabinet.
- **Deterministic Discrete-Event Engine (`50 ms` fixed step)**: Decoupled from 3D rendering; speed multipliers (`0.5×`, `1×`, `2×`, `5×`, `10×`) preserve exact calculated metrics.
- **Three Operating Modes**:
  - **Mode A (Conventional Fixed Allocation)**: Flexible task `F` always executes at `S2` (`18 s` bottleneck, `55.56%` theoretical efficiency).
  - **Mode B (Static Balanced Allocation)**: Flexible task `F` always executes at `S3` (`10-10-10-10 s`, `100%` nominal balance).
  - **Mode C (Dynamic PLC Allocation)**: Continuously monitors `S2` and `S3` remaining times, buffer workloads (`B1`, `B2`), and station fault status to assign `F` per unique product ID before entering `S2`.
- **Predefined Lab Scenarios**: Test 1 (Normal), Test 2 (High Demand), and Test 3 (Variable Times & Automatic Faults) with an automated multi-mode comparison table.
- **Exports**: CSV (comparison results, workstation metrics, PLC logs), 3D PNG screenshot, and formatted PDF Experiment Report.

## 3. Workstation Configuration
Serial layout: `Product Source → S1 → Buffer 1 → S2 → Buffer 2 → S3 → Buffer 3 → S4 → Finished Products`

| Station | Operation | Fixed Time | Flexible Task `F` | Total When `F` Assigned |
| :--- | :--- | :---: | :---: | :---: |
| **S1** | Base Assembly | 10 s | — | 10 s |
| **S2** | Component Fitting | 10 s | +8 s (optional) | 18 s |
| **S3** | Secondary Operation & Inspection | 2 s | +8 s (optional) | 10 s |
| **S4** | Final Assembly & Packaging | 10 s | — | 10 s |

Total work content per product: **40 seconds** (`F` executes exactly once per product).

## 4. PLC Control Logic
- **Digital Inputs**: `I0.0` (Arrival), `I0.1` (S1 Done), `I0.2` (S2 Detect), `I0.3` (S3 Detect), `I0.4` (S4 Detect), `I0.5` (Start), `I0.6` (Stop), `I0.7` (Emergency Stop).
- **Digital Outputs**: `Q0.0` (Conveyor Motor), `Q0.1`–`Q0.4` (Station Actuators), `Q0.5` (Finished Beacon), `Q0.6` (Fault Beacon).
- **Timers & Counters**: `TON_S1`–`TON_S4`, `CTU_IN`, `CTU_OUT`, `CTU_F_S2`, `CTU_F_S3`, rising-edge detection (`R_TRIG`), and E-Stop / buffer-capacity interlocks.
- **Live Ladder Logic (`LD`)**: Real-time energized contact and coil visualization linked directly to the PLC scan.

## 5. Technologies Used
- **Frontend & 3D**: React 18, TypeScript, Three.js, React Three Fiber, React Three Drei, Tailwind CSS, Lucide Icons
- **Analytics & Exports**: Recharts, jsPDF
- **Testing & Build**: Vitest, Vite, GitHub Actions, GitHub Pages

## 6. Simulation Screenshots
The application provides an interactive 3D viewport with `PERSPECTIVE`, `TOP`, `FRONT`, and `ISOMETRIC` camera presets, plus a one-click **Snap** button to capture PNG screenshots and embed them directly into the exported **PDF Report**.

## 7. Local Installation Instructions
```bash
git clone https://github.com/armantorgal-cmyk/dynamic-production-line-balancing.git
cd dynamic-production-line-balancing
npm install
npm test
npm run dev
```
Open `http://localhost:5173` in your browser.


## Native NVIDIA Isaac Sim project

[Download Experiment10_Isaac_Sim_Project.zip](./Experiment10_Isaac_Sim_Project.zip). Extract the archive, open the `isaac-sim` folder, and run `Launch_Experiment10.bat` on Windows with Isaac Sim 6.0 installed. Set `ISAAC_SIM_ROOT` if Isaac Sim is installed somewhere other than `C:/workspace/isaac-sim-6.0.0`.

The archive contains the editable OpenUSD scene, Python PLC controller, experiment data and tests, lab report, screenshots, and a video recorded in Isaac Sim.
