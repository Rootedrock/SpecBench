#!/usr/bin/env node
/**
 * SpecBench Standalone Local System Information Agent
 * Read-only hardware & thermal probe for Desktop PCs and Laptops.
 * Never modifies OS settings or fabricates missing hardware data.
 */
import os from 'node:os';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function safeExec(cmd, args) {
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: 2500 });
    return stdout?.trim() || null;
  } catch {
    return null;
  }
}

function safeRead(file) {
  try {
    return existsSync(file) ? readFileSync(file, 'utf8').trim() : null;
  } catch {
    return null;
  }
}

async function main() {
  const cpus = os.cpus();
  const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));

  const report = {
    agent: 'smartspec-agent/1.0',
    platform: os.platform(),
    arch: os.arch(),
    hostname: os.hostname(),
    cpuModel: cpus[0]?.model?.trim() || null,
    logicalThreads: cpus.length,
    totalRamGb,
    freeRamGb,
    nvidiaSmi: await safeExec('nvidia-smi', [
      '--query-gpu=name,memory.total,temperature.gpu,power.limit',
      '--format=csv,noheader,nounits',
    ]),
    batteryPercent: (() => {
      const batDir = '/sys/class/power_supply';
      if (!existsSync(batDir)) return null;
      const bat = readdirSync(batDir).find((e) => e.startsWith('BAT'));
      const cap = bat ? safeRead(`${batDir}/${bat}/capacity`) : null;
      return cap ? Number(cap) : null;
    })(),
  };

  console.log(JSON.stringify(report, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
