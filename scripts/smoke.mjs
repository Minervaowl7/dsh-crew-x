// Smoke test: dispatch one cheap flash job to verify the installation.
// DSH worker jobs run inside a DSH Hub (v0.6.0 retired standalone execution),
// so this reuses a live hub — or, when allowed, auto-starts a Managed Headless
// Web Hub — and fails closed with guidance when no hub can be reached.

import { hub, resolveHubTarget } from '../src/hub-client.mjs';
import { readGlobalConfig } from '../src/config-store.mjs';

try {
  const cfg = readGlobalConfig();
  const target = await resolveHubTarget({
    target: cfg.hub_target,
    autoStart: cfg.hub_auto_start,
    profile: cfg.hub_profile,
    bootTimeoutSec: cfg.hub_boot_timeout_sec,
    idleShutdownSec: cfg.hub_idle_shutdown_sec,
    allowAutoStart: true,
  });

  if (!target) {
    console.error('smoke test failed: no DSH hub is reachable');
    console.error('Hint: start DSH Desktop or a DSH Web Hub, or enable hub_auto_start: true (with hub_target: "auto" or "web") via dsh_worker_config so a Managed Web Hub can be auto-started.');
    console.error('External CLI workers (worker: "agy" | "grok") need no hub, but this smoke test exercises the DSH dispatch path.');
    process.exit(1);
  }

  const hubUrl = target.url;
  console.log(`using DSH hub at ${hubUrl} (${target.kind ?? 'hub'})`);
  const client = hub.forBase(hubUrl);

  const job = await client.spawn({
    task: 'Reply with exactly the word: ok',
    tier: 'flash',
    effort: 'off',
    cwd: process.cwd(),
    source: 'smoke',
  });
  console.log(`spawned ${job.id} ...`);
  const result = await client.get(job.id, 120);
  if (result.status === 'done') {
    console.log(`worker replied: ${result.result}`);
    console.log('smoke test passed — configuration OK');
  } else if (result.status === 'running') {
    // The wait returns early once the job settles, so this is a real timeout.
    console.error(`smoke test failed: job ${job.id} still running after 120s`);
    console.error('Hint: it is still live in the DSH instance — check its session for what is stuck');
    process.exit(1);
  } else {
    console.error(`smoke test failed: status=${result.status} error=${result.error}`);
    console.error('Hint: check the DSH instance logs and verify DeepSeek provider credentials');
    process.exit(1);
  }
} catch (err) {
  console.error(`smoke test failed: ${err.message}`);
  process.exit(1);
}
