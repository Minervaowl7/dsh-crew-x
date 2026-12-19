// Builds lib/server.mjs: a self-contained bundle of the MCP stdio server.
// Only the third-party packages the MCP protocol itself needs - the MCP SDK
// and zod - are inlined, so the published plugin works from a plain
// directory copy with no node_modules (Claude Code's directory marketplace
// copies the repo without installing anything, and a bundled file needs no
// install step).
//
// Every @deepseek-ai/* package stays external (v0.6.0 retired the standalone
// DSH runtime, so nothing in the MCP server loads @deepseek-ai/* at runtime
// any more; the external guard remains as defense-in-depth). Inlining the DSH
// stack here would re-couple the MCP server to the SDK version and bloat the
// bundle.
//
// Equivalent esbuild CLI (what `npm run build:mcp` asks for):
//   esbuild src/server.mjs --bundle --platform=node --format=esm --packages=bundle --external:@deepseek-ai/* --target=node18 --outfile=lib/server.mjs
//
// --target=node18: the MCP SDK requires node >= 18; this keeps the bundle
// runnable on every node that can run the SDK, instead of pinning the
// output to the build machine's node version.

import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
mkdirSync(join(ROOT, 'lib'), { recursive: true });

// @modelcontextprotocol/sdk's Server constructor instantiates AjvJsonSchemaValidator
// solely for elicitInput(), which dsh-crew-x never invokes (all tool inputs are
// validated with zod). Ajv compiles schemas with the Function constructor, which triggers
// static scanners' `dynamic-code` flag and adds ~200 KB to the bundle. Replace it
// with a fail-closed stub so lib/server.mjs contains zero dynamic code generation.
const stripAjvPlugin = {
  name: 'strip-mcp-ajv',
  setup(buildApi) {
    buildApi.onResolve({ filter: /validation[\\/]ajv-provider\.js$/ }, (args) => {
      if (args.importer && args.importer.includes('@modelcontextprotocol')) {
        return { path: 'mcp-ajv-stub', namespace: 'dsh-crew-stub' };
      }
      return null;
    });
    buildApi.onLoad({ filter: /.*/, namespace: 'dsh-crew-stub' }, () => ({
      contents: `export class AjvJsonSchemaValidator {
  constructor() {}
  getValidator() {
    throw new Error('dsh-crew-x: JSON Schema elicitation validation (ajv) is disabled in the bundled MCP server.');
  }
}
`,
      loader: 'js',
    }));
  },
};

await build({
  entryPoints: [join(ROOT, 'src', 'server.mjs')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'bundle',
  // @deepseek-ai/* stays external as defense-in-depth (v0.6.0 retired the
  // only runtime consumer, jobs.mjs startJob); external takes precedence over
  // packages:bundle for these specifiers.
  external: ['@deepseek-ai/*'],
  plugins: [stripAjvPlugin],
  target: 'node18',
  outfile: join(ROOT, 'lib', 'server.mjs'),
  logLevel: 'info',
});

