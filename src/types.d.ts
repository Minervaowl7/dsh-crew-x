export type TierName = 'flash' | 'pro';
export type EffortLevel = 'off' | 'high' | 'max';
export type CrewMode = 'auto' | 'hub';
export type HubTarget = 'auto' | 'desktop' | 'web';
export type OnApprovalPolicy = 'abort' | 'wait' | 'deny';
export type DshApprovalPolicy = 'ask' | 'never';
export type WorkerPermission = 'read-only' | 'workspace-write' | 'auto' | 'full-access';
export type SandboxMode = 'read-only' | 'workspace-write' | 'danger-full-access';
export type JobStatus = 'running' | 'done' | 'failed' | 'cancelled' | 'needs_input';
export type StreamState = 'idle' | 'waiting' | 'streaming';

export interface CustomProviderConfig {
  id: string;
  name?: string;
  type?: 'api' | 'cli';
  models?: string[];
  base_url?: string;
  api_key?: string;
  imagegen_model?: string;
  vision_command?: string;
  imagegen_command?: string;
  [key: string]: unknown;
}

export interface CustomTierConfig {
  id: string;
  provider: string;
  model: string;
  preset: string;
}

export interface GlobalConfig {
  default_tier: TierName;
  default_effort: EffortLevel;
  mode: CrewMode;
  default_timeout_seconds: number;
  hub_url: string;
  tier_policy: 'auto' | 'flash-only' | 'pro-only';
  escalate_on_failure: boolean;
  vision_provider: string;
  vision_model: string;
  imagegen_provider: string;
  custom_providers: CustomProviderConfig[];
  extra_models: Record<string, string[]>;
  custom_tiers: CustomTierConfig[];
  flash_provider: string;
  flash_model: string;
  pro_provider: string;
  pro_model: string;
  preset_flash: string;
  preset_pro: string;
  preset_readonly: string;
  report_dir: string;
  persistent_sessions: boolean;
  persistent_session_idle_timeout_enabled: boolean;
  persistent_session_idle_timeout_minutes: number;
  stall_timeout_sec: number;
  on_approval: OnApprovalPolicy;
  max_steps: number | null;
  max_output_tokens: number | null;
  inline_max_chars: number;
  hub_target: HubTarget;
  hub_auto_start: boolean;
  hub_idle_shutdown_sec: number;
  hub_profile: string;
  hub_boot_timeout_sec: number;
  [key: string]: unknown;
}

export interface SessionConfig extends Partial<GlobalConfig> {
  enabled: boolean;
  origin_depth_limit: number;
}

export interface TierBinding {
  provider: string;
  model: string;
  reasoningEffort?: EffortLevel;
}

export interface HubRouteInfo {
  url: string;
  kind: string | null;
  managed?: boolean;
  reused?: boolean;
}

/**
 * One redacted failure/rejection observed while probing or resolving a hub.
 * Exposed through `getLastProbeDiagnostics()` so read-only tools and dispatch
 * refusals can explain WHY no hub was usable without leaking credentials.
 */
export interface HubProbeDiagnostic {
  url: string | null;
  status: number | null;
  reason: string;
  detail: string;
}

export interface HubDiscoveryEntry {
  url: string;
  pid: number | null;
  startedAt: string | null;
  updatedAt: string | null;
  kind?: string;
  profile?: string;
  managed?: boolean;
}

export interface TokenUsage {
  input: number;
  output: number;
  reasoning: number;
}

export interface OriginHop {
  backend: string;
  cwd: string;
  source?: string | null;
}

export interface OriginInfo {
  depth: number;
  chain: OriginHop[];
  limit?: number;
}

export interface DispatchSpec {
  task?: string;
  tier?: TierName | string;
  effort?: EffortLevel | string;
  cwd?: string;
  source?: string;
  provider?: string;
  model?: string;
  preset?: string | null;
  permission?: WorkerPermission | string;
  allowConcurrentCwd?: boolean;
  allow_concurrent_cwd?: boolean;
  maxPermission?: WorkerPermission | string;
  max_permission?: WorkerPermission | string;
  timeout_seconds?: number;
  timeoutMs?: number;
  maxTokens?: number;
  worker?: string;
  persistent?: boolean;
  sessionId?: string;
  session_id?: string;
  workspace_id?: string | null;
  workspaceId?: string | null;
  createWorktree?: (opts: { cwd: string; jobId: string }) => Promise<any>;
  removeWorktree?: (wt: any) => Promise<any>;
  worktreeBaseDir?: string;
  report_dir?: string;
  inline_max_chars?: number;
  inlineMaxChars?: number;
  inline_limit?: number;
  inlineLimit?: number;
  full_reply?: boolean;
  stall_timeout_sec?: number;
  stallTimeoutSec?: number;
  on_approval?: OnApprovalPolicy | string;
  onApproval?: OnApprovalPolicy | string;
  max_steps?: number | null;
  maxSteps?: number | null;
  max_output_tokens?: number | null;
  maxOutputTokens?: number | null;
  /** Direct Hub dispatch only. Zero disables the breaker for this job or turn. */
  max_approval_denials?: number | null;
  maxApprovalDenials?: number | null;
  origin?: OriginInfo | null;
  origin_chain?: OriginHop[];
  origin_depth?: number;
  turnTimeoutMs?: number;
  _deps?: Record<string, any>;
  [key: string]: unknown;
}

export interface ReportHeading {
  level: number;
  title: string;
  start_line: number;
  end_line: number;
}

export interface ReportIndex {
  path: string;
  total_chars: number;
  total_lines: number;
  headings: ReportHeading[];
  headings_truncated?: boolean;
  tail_summary: string;
}

export interface BlockedAction {
  id: string | null;
  toolName: string | null;
  callId: string | null;
  reason: string | null;
}

export interface JobRecord {
  id: string;
  sessionId?: string;
  _sessionIds?: Set<string>;
  tier: string;
  model: string;
  provider?: string;
  effort: string | null;
  task: string;
  source: string;
  cwd: string;
  permission?: WorkerPermission | null;
  effective_sandbox_mode?: SandboxMode | null;
  preset?: string | null;
  permission_warning?: string;
  worktree_path?: string | null;
  isolation?: string | null;
  degraded_from?: string | null;
  status: JobStatus | string;
  turn: number;
  step: number;
  currentTool: string | null;
  toolCalls: number;
  tokens: TokenUsage;
  startedAt: string;
  endedAt: string | null;
  result: string | null;
  error: string | null;
  stopReason: string | null;
  reasonDetail?: unknown;
  backend?: string;
  profile?: string | null;
  mode?: string;
  pid?: number | null;
  pgid?: number | null;
  origin_depth?: number | null;
  origin_chain?: OriginHop[] | null;
  harness?: any;
  handle?: any;
  promise?: Promise<void>;
  waiters: Array<() => void>;
  settled?: boolean;
  _settled?: boolean;
  _aborting?: boolean;
  dispose_timed_out?: boolean;
  dispose_warning?: string | null;
  lastEventAt?: string | null;
  lastEventMs?: number;
  lastTool?: string | null;
  streamState?: StreamState;
  blockedAction?: BlockedAction | null;
  approvalDenials?: number;
  consecutiveApprovalDenials?: number;
  deniedApprovals?: BlockedAction[];
  _hadApprovalDenialInStep?: boolean;
  _inStep?: boolean;
  _guardAbort?: Promise<void>;
  maxApprovalDenials?: number;
  aclDetected?: boolean;
  _allowAutoDegrade?: boolean;
  _aclDegrading?: boolean;
  modifiedFiles?: string[];
  _modifiedFilesSet?: Set<string>;
  _pendingWriteCalls?: Map<string | null, string>;
  _activeTools?: Map<string | symbol, string>;
  _drainingPriorTurn?: boolean;
  _stallActivityMs?: number;
  stallTimer?: any;
  stallTimeoutSec?: number;
  onApproval?: OnApprovalPolicy;
  maxSteps?: number | null;
  maxOutputTokens?: number | null;
  watchdogTimer?: any;
  persistent?: boolean;
  turnIndex?: number | null;
  turnEpoch?: number;
  report_dir?: string | null;
  report_path?: string;
  report_index?: ReportIndex;
  summary?: unknown;
  summary_missing?: boolean;
  tail_summary?: string;
  settleSeq?: number;
  inline_max_chars?: number;
  inline_limit?: number;
  texts?: string[];
  questions?: unknown;
  activity?: {
    events: number;
    lastEventAt: string | null;
  };
  liveness?: string | null;
  _releaseCwdLock?: (() => void) | null;
  _disposers?: Array<() => any>;
  _text?: string;
  _msgText?: string;
  _msgUsage?: any;
  _stopReason?: string | null;
  _agyStatus?: string | null;
  _grokIsError?: boolean;
  _rawLines?: string[];
  _stderrTail?: string;
  _timer?: any;
  _stallTimer?: any;
  _lastPublishAt?: number;
  _timedOut?: boolean;
  [key: string]: unknown;
}

export interface JobView {
  id: string;
  sessionId?: string;
  tier: string;
  model: string;
  provider: string;
  effort: string;
  status: JobStatus | string;
  source: string;
  task: string;
  cwd: string;
  turn: number;
  step: number;
  currentTool: string | null;
  toolCalls: number;
  tokens: TokenUsage;
  backend?: string;
  profile?: string | null;
  mode?: string;
  permission: WorkerPermission | null;
  effective_sandbox_mode: SandboxMode | null;
  preset: string | null;
  permission_warning?: string;
  worktree_path?: string | null;
  isolation?: string | null;
  degraded_from?: string | null;
  pid?: number | null;
  pgid?: number | null;
  origin_depth?: number | null;
  origin_chain?: OriginHop[] | null;
  startedAt: string;
  endedAt: string | null;
  result?: string | null;
  error?: string | null;
  stopReason?: string | null;
  reasonDetail?: unknown;
  report_path?: string;
  report_index?: ReportIndex;
  summary?: unknown;
  summary_missing?: boolean;
  tail_summary?: string;
  settleSeq?: number;
  persistent?: boolean;
  turnIndex?: number | null;
  lastTool?: string | null;
  lastEventAt?: string | null;
  dispose_timed_out?: boolean;
  dispose_warning?: string | null;
  durationMs?: number;
  modifiedFiles?: string[];
  reasoning_tokens?: number;
  blockedAction?: BlockedAction | null;
  approvalDenials?: number;
  consecutiveApprovalDenials?: number;
  maxApprovalDenials?: number;
  deniedApprovals?: BlockedAction[];
  questions?: unknown;
  activity?: {
    events: number;
    lastEventAt: string | null;
    staleSeconds: number | null;
  };
  liveness?: string | null;
  [key: string]: unknown;
}

export interface PersistentSessionRecord {
  sessionId: string;
  cwd: string;
  preset: string | null;
  tier: string;
  model: string | null;
  provider: string | null;
  selectionRef: {
    current: TierBinding | null;
    assembled: TierBinding | undefined;
  };
  dshSessionId: string;
  openedSessionId?: string;
  effectiveCwd: string;
  workspaceId?: string | null;
  worktreePath: string | null;
  isolation: string | null;
  degradedFrom: string | null;
  turns: number;
  status: 'idle' | 'running' | 'closed' | string;
  turnEpoch: number;
  turnTimeoutMs: number | null;
  lastActiveAt: number;
  handle: any;
  activeJob: JobRecord | null;
  createdAt: number;
  permission?: WorkerPermission;
  stallTimeoutSec?: number;
  maxApprovalDenials?: number;
  recoveredDegradation?: boolean;
  turnWatchdogTimer?: any;
  [key: string]: unknown;
}

declare global {
  interface ImportMeta {
    url: string;
  }
  interface TimerHandle {
    unref?: () => TimerHandle;
    ref?: () => TimerHandle;
  }
  const process: any;
  const Buffer: any;
  const console: any;
  function setTimeout(cb: (...args: any[]) => void, ms?: number, ...args: any[]): TimerHandle;
  function clearTimeout(id: any): void;
  function setInterval(cb: (...args: any[]) => void, ms?: number, ...args: any[]): TimerHandle;
  function clearInterval(id: any): void;
  function fetch(input: any, init?: any): Promise<any>;
  const AbortSignal: any;
  const AbortController: any;
  const URL: any;
  const URLSearchParams: any;
  const Response: any;
  interface Error {
    code?: string;
    status?: number;
    cause?: any;
    errors?: any[];
    response?: any;
  }
}

// Ambient Node built-in shims mapped via tsconfig.check.json `paths` when
// `@types/node` is not installed in node_modules.
export const accessSync: any;
export const basename: any;
export const closeSync: any;
export const constants: any;
export const copyFileSync: any;
export const createHash: any;
export const deflateSync: any;
export const delimiter: any;
export const dirname: any;
export const execFile: any;
export const execFileSync: any;
export const execSync: any;
export const existsSync: any;
export const extname: any;
export const fileURLToPath: any;
export const fstatSync: any;
export const homedir: any;
export const isAbsolute: any;
export const join: any;
export const mkdir: any;
export const mkdirSync: any;
export const openSync: any;
export const posix: any;
export const promisify: any;
export const randomBytes: any;
export const randomUUID: any;
export const readdirSync: any;
export const readFileSync: any;
export const readSync: any;
export const realpathSync: any;
export const relative: any;
export const rename: any;
export const renameSync: any;
export const resolve: any;
export const rmdirSync: any;
export const rmSync: any;
export const spawn: any;
export const spawnSync: any;
export const statSync: any;
export const tmpdir: any;
export const truncateSync: any;
export const unlink: any;
export const unlinkSync: any;
export const win32: any;
export const writeFile: any;
export const writeFileSync: any;
