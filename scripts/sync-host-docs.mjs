#!/usr/bin/env node
// Generates and verifies the 4 host Playbooks and 8 ds-flash / ds-pro agent files
// from the Single Source of Truth in templates/hosts.json, templates/playbook.core.md,
// and templates/agent.core.md.
//
// Usage:
//   node scripts/sync-host-docs.mjs          # write all 12 host files (LF)
//   node scripts/sync-host-docs.mjs --check  # exit 0 if synced, 1 if any drifted

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES_DIR = join(ROOT, 'templates');

function readLf(filePath) {
  return readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n');
}

function interpolate(template, vars) {
  let out = template;
  for (const [key, value] of Object.entries(vars)) {
    out = out.replaceAll(`{{${key}}}`, () => String(value));
  }
  const unresolved = out.match(/\{\{[A-Z0-9_]+\}\}/g);
  if (unresolved) {
    throw new Error(`Unresolved template placeholder(s): ${[...new Set(unresolved)].join(', ')}`);
  }
  return out;
}

function normalizeLf(text) {
  return text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
}

function renderYamlFrontmatter(fields) {
  const lines = ['---'];
  for (const [key, value] of Object.entries(fields)) {
    lines.push(`${key}: ${value}`);
  }
  lines.push('---');
  return lines.join('\n');
}

function renderWatchInvocation(host) {
  const pb = host.playbook;
  const prefix = host.toolPrefix;
  if (pb.watchMode === 'flowchart') {
    return [
      '```text',
      `${prefix}dsh_swarm_worker({ tasks: [...], wait: false })`,
      '    -> { ok, jobs, job_ids, watch_cmd }',
      '',
      'run_command (native background)',
      `    -> node ${pb.watchPath} --job <id1[,id2...]> --mode any|all --coalesce <sec> --deadline 0 [--hub-url <url>]`,
      '',
      'watcher exits',
      '    -> ONE single-line JSON, complete ids, on stdout:',
      '       { ok, r, settled: [{ id, st, sr, s, summary, report_path, report_index }], run: [...], next_watch_cmd }',
      '',
      'run still non-empty? -> re-arm exactly the returned next_watch_cmd',
      `otherwise           -> ${prefix}dsh_worker_result only if a payload needs it (or full_reply: true)`,
      '```',
    ].join('\n');
  }

  const lead = pb.watchMode === 'plugin-dir'
    ? `\`${prefix}dsh_swarm_worker\` with \`wait: false\` (the default) returns \`{ ok, jobs, job_ids, watch_cmd }\`. Run the exact returned \`watch_cmd\` in a native background shell (or construct it from \`scripts/dsh-watch.mjs\` under the installed \`dsh-crew-x\` plugin directory):`
    : `\`${prefix}dsh_swarm_worker\` with \`wait: false\` (the default) returns \`{ ok, jobs, job_ids, watch_cmd }\`. Hand the ids to the watcher in a native background shell:`;

  const blocks = [
    lead,
    '',
    '```bash',
    `node ${pb.watchPath} --job <id1[,id2...]> --mode any|all --coalesce <sec> --deadline 0 [--hub-url <url>]`,
    '```',
  ];

  if (pb.watchPathNote) {
    blocks.push('', pb.watchPathNote);
  }

  blocks.push(
    '',
    'The watcher exits with ONE single-line JSON and complete IDs on stdout:',
    '',
    '```json',
    '{ "ok": true, "r": "settled", "settled": [{ "id": "hub-17-mx32ehgk", "st": "done", "sr": "completed", "s": 12, "summary": "...", "report_path": "...", "report_index": {} }], "run": ["hub-18-abcdefgh"], "next_watch_cmd": "node ... --job hub-18-abcdefgh --mode any --coalesce 0 --deadline 0" }',
    '```',
  );

  return blocks.join('\n');
}

function renderPlaybook(host, playbookCore) {
  const pb = host.playbook;
  const parts = [];
  if (pb.frontmatter) {
    parts.push(renderYamlFrontmatter(pb.frontmatter));
  }
  if (pb.intro) {
    parts.push(pb.intro);
  }
  if (pb.namespaceNote) {
    parts.push(pb.namespaceNote);
  }

  const body = interpolate(playbookCore, {
    TOOL_PREFIX: host.toolPrefix,
    FORWARDER_PERSISTENT_CLAUSE: pb.forwarderPersistentClause,
    PERSISTENT_SESSION_BOUNDS: pb.persistentSessionBounds,
    HUB_CONFIG_HINT: pb.hubConfigHint,
    WATCH_INVOCATION: renderWatchInvocation(host),
    REPORT_DIR_REF: pb.reportDirRef,
  });

  parts.push(body.trimEnd());
  return normalizeLf(parts.join('\n\n'));
}

function parseAgentSections(agentCore) {
  const coreMarker = '<!-- section:core -->\n';
  const persistentMarker = '<!-- section:persistent -->\n';
  const coreStart = agentCore.indexOf(coreMarker);
  const persistentStart = agentCore.indexOf(persistentMarker);
  if (coreStart === -1 || persistentStart === -1 || persistentStart <= coreStart) {
    throw new Error('templates/agent.core.md must define <!-- section:core --> followed by <!-- section:persistent -->');
  }
  const core = agentCore.slice(coreStart + coreMarker.length, persistentStart).trim();
  const persistent = agentCore.slice(persistentStart + persistentMarker.length).trim();
  return { core, persistent };
}

function autoNumberSteps(text) {
  let step = 0;
  return text.replace(/^\{\{n\}\}\. /gm, () => {
    step += 1;
    return `${step}. `;
  });
}

function tomlBasicString(value) {
  return JSON.stringify(String(value));
}

function tomlMultilineBasicString(value) {
  if (value.includes('"""') || value.includes('\\')) {
    throw new Error('TOML multiline basic string cannot contain unescaped backslashes or triple quotes');
  }
  return `"""\n${value}\n"""`;
}

function renderAgentBody(host, tierSpec, sections) {
  const ag = host.agent;
  const prefix = host.toolPrefix;
  const modeSelector = ag.persistentMode
    ? '\n> **Mode selector.** The numbered rules below are the DEFAULT and they apply to every dispatch, with exactly one exception: when the orchestrator explicitly asks for a *persistent session*, this subagent is deliberately kept alive and reused for that one session (see **Persistent Mode (opt-in)** at the end of this file). Nothing else changes. When in doubt, stay one-shot.\n'
    : '';

  const forwardingModelStep = ag.includeForwardingModelStep
    ? `{{n}}. **Forwarding model vs DSH tier**: This forwarder uses the lowest-tier host model (\`${ag.frontmatter.model}\` / \`flash_lite\`) solely for message forwarding. The \`tier\` argument passed to \`${prefix}dsh_swarm_worker\` is fixed to \`"${tierSpec.tier}"\` — the two are independent.\n`
    : '';

  const persistentSection = ag.persistentMode
    ? `\n${interpolate(sections.persistent, { TIER: tierSpec.tier })}`
    : '';

  const renderedCore = interpolate(sections.core, {
    MODE_SELECTOR: modeSelector,
    TOOL: `${prefix}dsh_swarm_worker`,
    TOOL_STATUS: `${prefix}dsh_worker_status`,
    TOOL_RESULT: `${prefix}dsh_worker_result`,
    MCP_CONTEXT: ag.mcpContext,
    FORWARDING_MODEL_STEP: forwardingModelStep,
    ORCHESTRATOR_PERSISTENT_NOTE: ag.orchestratorPersistentNote,
    TIER: tierSpec.tier,
    PERSISTENT_SECTION: persistentSection,
  });

  return autoNumberSteps(renderedCore).replace(/\n{3,}/g, '\n\n').trim();
}

function renderAgent(host, tierSpec, sections) {
  const ag = host.agent;
  const name = `ds-${tierSpec.tier}`;
  const description = interpolate(ag.descriptionTemplate, {
    tier: tierSpec.tier,
    title: tierSpec.title,
    claudeFlavor: tierSpec.claudeFlavor,
    claudeScope: tierSpec.claudeScope,
  });
  const body = renderAgentBody(host, tierSpec, sections);

  if (ag.format === 'toml') {
    const mcp = ag.mcpServer;
    const argsToml = `[${mcp.args.map(tomlBasicString).join(', ')}]`;
    const lines = [
      `# Codex agent role: DeepSeek V4 ${tierSpec.title} worker via DSH.`,
      '# Install: copy this file to ~/.codex/agents/ (or <project>/.codex/agents/).',
      '',
      `name = ${tomlBasicString(name)}`,
      `description = ${tomlBasicString(description)}`,
      `model = ${tomlBasicString(ag.model)}`,
      '',
      `developer_instructions = ${tomlMultilineBasicString(body)}`,
      '',
      `[mcp_servers.${mcp.name}]`,
      `command = ${tomlBasicString(mcp.command)}`,
      `args = ${argsToml}`,
      `default_tools_approval_mode = ${tomlBasicString(mcp.default_tools_approval_mode)}`,
      `tool_timeout_sec = ${mcp.tool_timeout_sec}`,
    ];
    return normalizeLf(lines.join('\n'));
  }

  const fm = {
    name,
    description: ag.quoteDescription ? JSON.stringify(description) : description,
    ...ag.frontmatter,
  };
  return normalizeLf(`${renderYamlFrontmatter(fm)}\n\n${body}`);
}

export function buildExpectedFiles() {
  const manifest = JSON.parse(readLf(join(TEMPLATES_DIR, 'hosts.json')));
  const playbookCore = readLf(join(TEMPLATES_DIR, 'playbook.core.md'));
  const agentSections = parseAgentSections(readLf(join(TEMPLATES_DIR, 'agent.core.md')));

  const outputs = [];
  for (const host of Object.values(manifest.hosts)) {
    outputs.push({
      relPath: host.playbook.path,
      content: renderPlaybook(host, playbookCore),
    });
    for (const tierSpec of Object.values(manifest.tiers)) {
      outputs.push({
        relPath: host.agent.paths[tierSpec.tier],
        content: renderAgent(host, tierSpec, agentSections),
      });
    }
  }
  return outputs;
}

function main() {
  const args = new Set(process.argv.slice(2));
  const checkOnly = args.has('--check');
  for (const arg of args) {
    if (arg !== '--check') {
      console.error(`Unknown argument: ${arg}`);
      console.error('Usage: node scripts/sync-host-docs.mjs [--check]');
      process.exit(1);
    }
  }

  const outputs = buildExpectedFiles();

  if (checkOnly) {
    const drifted = [];
    for (const { relPath, content } of outputs) {
      const fullPath = join(ROOT, relPath);
      if (!existsSync(fullPath)) {
        drifted.push(`${relPath} (missing)`);
        continue;
      }
      const diskBuf = readFileSync(fullPath);
      const expectedBuf = Buffer.from(content, 'utf8');
      if (!diskBuf.equals(expectedBuf)) {
        drifted.push(relPath);
      }
    }
    if (drifted.length > 0) {
      console.error(`DRIFT detected in ${drifted.length} host doc(s):`);
      for (const item of drifted) {
        console.error(`  - ${item}`);
      }
      console.error('Run: node scripts/sync-host-docs.mjs');
      process.exit(1);
    }
    console.log(`OK: all ${outputs.length} host docs match SSOT templates.`);
    return;
  }

  let written = 0;
  for (const { relPath, content } of outputs) {
    const fullPath = join(ROOT, relPath);
    mkdirSync(dirname(fullPath), { recursive: true });
    const expectedBuf = Buffer.from(content, 'utf8');
    const currentBuf = existsSync(fullPath) ? readFileSync(fullPath) : null;
    if (!currentBuf || !currentBuf.equals(expectedBuf)) {
      writeFileSync(fullPath, expectedBuf);
      written += 1;
      console.log(`updated: ${relPath}`);
    } else {
      console.log(`unchanged: ${relPath}`);
    }
  }
  console.log(`Synced ${outputs.length} host docs (${written} updated).`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
