# SmartSpec — Hardware & Game Optimization Workbench

> **Quick Access:**
> - **Launch Public Web App:** https://rootedrock.github.io/smartspec/
> - **Download Windows PC & Linux Desktop App:** https://github.com/Rootedrock/smartspec/releases
> - **Build & Deploy Status (Actions):** https://github.com/Rootedrock/smartspec/actions

SmartSpec analyzes **Desktop PCs**, **Laptops**, and **Integrated GPUs** using separate hardware benchmark datasets to recommend safe, tailored settings, bottleneck diagnostics, performance forecasts, and component purchase targets across **138+ games and creative/developer workloads**.

## Ways to Use SmartSpec

### 1. Public Web App (Zero Install)
Open directly in any browser: **https://rootedrock.github.io/smartspec/** (browser hardware scan + manual hardware confirmation + local browser persistence).
- Browser APIs intentionally restrict exact CPU model strings, physical VRAM, storage drive type, and laptop GPU TGP — SmartSpec **never fabricates hidden fields** and clearly prompts you to confirm missing specs or run the local desktop/OS agent.

### 2. Desktop App for Windows PC & Linux (Full Native Hardware Detection)
Running SmartSpec locally or via the packaged Electron desktop build unlocks the **Local OS Hardware Probe** (`lscpu`, `lspci`, `nvidia-smi`, SMBIOS chassis/battery/thermals on Linux; `Win32_VideoController` on Windows; `sysctl` on macOS) and SQLite persistence.

- **Pre-built Installers:** Download Windows (`.exe` installer & portable) and Linux (`.AppImage` & `.deb`) builds from **[GitHub Releases](https://github.com/Rootedrock/smartspec/releases)** (or workflow artifacts in **[GitHub Actions](https://github.com/Rootedrock/smartspec/actions)**).
- **Run from Source on Linux:**
  ```bash
  chmod +x scripts/launch-linux.sh
  ./scripts/launch-linux.sh
  ```
- **Run from Source on Windows PC:**
  Double-click `scripts\launch-windows.bat` (requires Node.js 22+).

### 3. Standalone Read-Only Hardware CLI Agent
```bash
npm run agent
```

## Key Features
- **Separate Desktop PC vs Laptop vs Integrated GPU Intelligence:** TGP power-curve scaling, Dynamic Boost, Optimus vs MUX routing, cooling tier, battery vs AC limits, and desktop PSU/airflow validation.
- **Interactive Hardware Topology Blueprint:** Live visual schematic of your CPU, GPU, RAM, Storage, Power, and Display signal path.
- **Thermal-Power What-If Simulator:** Test Laptop TGP (35W–175W), Battery vs AC, MUX Switch, Thermal Throttling, Target Resolution, and Single vs Dual-Channel RAM live.
- **16 Categories / 138+ Workloads:** AAA, Competitive, FPS & Tactical Shooters, Open-world, RPG & Action RPG, Racing & Simulation, Survival & Sandbox, Strategy & MOBA, Fighting & Sports, Horror & Story Adventure, plus Video Editing, 3D Modelling, Development, ML/AI, Streaming, and Productivity.
- **Hardware Purchase Blueprint:** Recommends exact Minimum Playable, Recommended Smooth, and Ultra CPU, RAM, and GPU targets tailored to Desktop vs Laptop.

## Privacy & Hardware Safety
- **Read-Only Advisory Tool:** SmartSpec never automatically modifies OS registries, BIOS settings, overclock voltages, or game configuration files.
- **Zero Public Secrets:** No API keys, credentials, or personal machine telemetry databases are stored in or published to this repository.
