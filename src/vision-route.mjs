// @ts-check
// Vision route: lets users paste images into DSH conversations on the
// text-only DeepSeek models.
//
// Two cooperating pieces:
// 1. A duck-typed LLM adapter registered as provider "deepseek-vision" that
//    advertises image input modality (passing the api-proxy admission gate)
//    and delegates every stream straight back to "deepseek-official".
//    registerAdapter does no instanceof check, so a plain object keeps the
//    zero-@deepseek-imports realm discipline.
// 2. A global agent/pre-step waterfall that appends a text transcription (via
//    the multimodal describeFile pipeline) after each ImageBlock. The image
//    block itself stays in history so the conversation still shows the picture;
//    the adapter above drops image blocks on the way to the model, which is
//    what keeps the DeepSeek serializer (it throws on any image block) happy.

import { writeFileSync, mkdirSync, existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { describeFileWithProvenance } from './multimodal.mjs';
import { tr } from './i18n.mjs';

const VISION_PROVIDER = 'deepseek-vision';
const DELEGATE = 'deepseek-official';
const MAX_ATTACH_FILES = 100;
const MAX_ATTACH_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function getAttachDir() {
  return join(homedir(), '.config', 'dsh-crew', 'attachments');
}

function pruneAttachments(dir) {
  try {
    const now = Date.now();
    const entries = [];
    for (const name of readdirSync(dir)) {
      const fullPath = join(dir, name);
      try {
        const st = statSync(fullPath);
        if (!st.isFile()) continue;
        if (now - st.mtimeMs > MAX_ATTACH_AGE_MS) {
          rmSync(fullPath, { force: true });
          continue;
        }
        entries.push({ fullPath, mtimeMs: st.mtimeMs });
      } catch {}
    }
    if (entries.length > MAX_ATTACH_FILES) {
      entries.sort((a, b) => a.mtimeMs - b.mtimeMs);
      for (const stale of entries.slice(0, entries.length - MAX_ATTACH_FILES)) {
        try { rmSync(stale.fullPath, { force: true }); } catch {}
      }
    }
  } catch {}
}

const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

const TRANSCRIPT_PREFIX = (name) => tr(`[图片「${name}」已由视觉桥转写]`, `[Image "${name}" transcribed by the vision bridge]`);
// Both locales' prefixes must be recognised: the user may switch language after
// a transcription was written, and re-transcribing would duplicate it.
const TRANSCRIPT_MARKERS = ['[图片「', '[Image "'];

/** True when `block` is a transcription this route wrote for `imageBlock`. */
function isTranscriptFor(block, imageBlock) {
  if (block?.type !== 'text' || typeof block.text !== 'string') return false;
  const name = imageBlock?.attachment?.name;
  if (name && (block.text.startsWith(`[图片「${name}」`) || block.text.startsWith(`[Image "${name}"`))) return true;
  return TRANSCRIPT_MARKERS.some((m) => block.text.startsWith(m));
}

/**
 * Images live on in history for the UI, but never reach the model: the
 * transcription that follows each one already carries the content, so the image
 * block is dropped rather than replaced with a placeholder.
 */
function stripImages(content) {
  if (!Array.isArray(content)) return content;
  if (!content.some((b) => b?.type === 'image')) return content;
  const out = content.filter((b) => b?.type !== 'image');
  return out.length > 0 ? out : [{ type: 'text', text: tr('[图片已由视觉桥转写，详见随后的描述]', '[image transcribed by the vision bridge — see the description that follows]') }];
}

/** @param {unknown} value @param {number} [fallback] */
function posInt(value, fallback = 1) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return fallback;
  const rounded = Math.max(1, Math.round(value));
  return Number.isSafeInteger(rounded) ? rounded : fallback;
}

/** @param {any} payload */
function resolveActiveModelSelection(payload) {
  const candidates = [payload?.modelSelection];
  try {
    candidates.push(payload?.agent?.model?.current?.());
  } catch {}
  candidates.push(payload?.agent?.options);
  for (const sel of candidates) {
    if (typeof sel?.provider === 'string' && sel.provider.length > 0
      && typeof sel?.model === 'string' && sel.model.length > 0) {
      return sel;
    }
  }
  return null;
}

export function installVisionRoute(ctx, getConfig) {
  const llm = ctx.llm;
  const disposers = [];

  const adapter = {
    providerInfo: (p) => ({ id: p, name: tr('DeepSeek (视觉)', 'DeepSeek (Vision)') }),
    providerRetryPolicy: () => undefined,
    async listModels(p) {
      const models = await llm.listModels(DELEGATE);
      return models.map((m) => ({ ...m, provider: p, name: `${m.name} ◉`, inputModalities: ['text', 'image'] }));
    },
    async resolveModel(p, model, signal) {
      const base = await llm.resolveModelInfo(DELEGATE, model, signal);
      return { ...base, provider: p, name: `${base.name} ◉`, inputModalities: ['text', 'image'] };
    },
    // `dsh-llm@0.3.0-rc.3`'s LlmRuntime calls these unconditionally on every
    // adapter (no `?.`), so a plain duck-typed adapter has to provide them.
    async prepareCall(provider, model, signal) {
      return {
        model: await this.resolveModel(provider, model, signal),
        stream: (options) => this.stream(options),
      };
    },
    imageRequestPricing(_provider, _model) {
      return undefined;
    },
    imageRequestTarget(_provider, _model, image) {
      const bytes = posInt(image?.bytes, 1);
      return {
        width: posInt(image?.width, 1),
        height: posInt(image?.height, 1),
        maxImageBytes: bytes,
        imageTargetBytes: bytes,
      };
    },
    async *stream(options) {
      // Safety net: any image block that survived pre-step would make the
      // DeepSeek serializer throw — strip defensively.
      // NOTE: routing reads top-level options.provider (adapterStream uses
      // this.registration(options.provider)); rewriting anything else
      // self-recurses into this adapter.
      const messages = options.messages?.map((m) => ({ ...m, content: stripImages(m.content) })) ?? options.messages;
      yield* llm.stream({ ...options, provider: DELEGATE, ...(messages === undefined ? {} : { messages }) });
    },
  };
  const handle = llm.registerAdapter([VISION_PROVIDER], adapter);
  disposers.push(() => handle());

  // Transcribe pending images before the step enters history. Applies to every
  // agent in this host: on a DS-only deployment any surviving image block is a
  // hard error downstream, so rewriting is strictly better than crashing.
  disposers.push(ctx.on('agent/pre-step', async (payload, next) => {
    const decision = await next();
    if (decision.kind !== 'enter') return decision;
    if (payload?.signal?.aborted) return decision;
    if (getConfig().vision_provider === 'off') return decision;
    const hasPendingImage = Array.isArray(decision.messages) && decision.messages.some(
      (message) => Array.isArray(message.content) && message.content.some(
        (block, i) => block?.type === 'image' && !isTranscriptFor(message.content[i + 1], block),
      ),
    );
    if (!hasPendingImage) return decision;
    // Skip transcription when the active non-vision-bridge model natively accepts images.
    const sel = resolveActiveModelSelection(payload);
    if (sel && sel.provider !== VISION_PROVIDER) {
      try {
        const info = await llm.resolveModelInfo(sel.provider, sel.model, payload?.signal);
        if (Array.isArray(info?.inputModalities) && info.inputModalities.includes('image')) {
          return decision;
        }
      } catch {}
      if (payload?.signal?.aborted) return decision;
    }
    let changed = false;
    const rewritten = [];
    for (const message of decision.messages) {
      if (!Array.isArray(message.content) || !message.content.some((b) => b?.type === 'image')) {
        rewritten.push(message);
        continue;
      }
      const content = [];
      for (const [i, block] of message.content.entries()) {
        if (block?.type !== 'image') { content.push(block); continue; }
        content.push(block); // keep the image so the conversation still shows it
        // Steps replay the whole history: skip anything already transcribed,
        // otherwise every step would append another copy.
        if (isTranscriptFor(message.content[i + 1], block)) continue;
        changed = true;
        try {
          const stored = await ctx.attachments.readImage(block.attachment, payload.signal);
          const sha = createHash('sha256').update(stored.data).digest('hex').slice(0, 12);
          const ext = EXT[block.attachment?.mediaType] ?? 'png';
          const attachDir = getAttachDir();
          mkdirSync(attachDir, { recursive: true });
          const path = join(attachDir, `${sha}.${ext}`);
          if (!existsSync(path)) {
            writeFileSync(path, stored.data);
            pruneAttachments(attachDir);
          }
          const name = block.attachment?.name ?? `${sha}.${ext}`;
          const { text: desc, provider } = await describeFileWithProvenance(getConfig, path, tr(
            '详细描述这张图片：整体内容、布局结构、可见文字（逐字）、颜色与显著元素。',
            'Describe this image in detail: overall content, layout, any visible text (verbatim), colours and notable elements.'));
          ctx.logger?.info?.(`dsh-crew: vision transcript for ${path} via ${provider}`);
          content.push({
            type: 'text',
            text: `${TRANSCRIPT_PREFIX(name)}\n${desc}\n${tr(
              `[原图: ${path} — 需要更多细节可用 describe_image 工具带具体问题查看]`,
              `[Original: ${path} — for more detail, ask the describe_image tool a specific question]`)}`,
          });
        } catch (err) {
          // Same prefix as a successful transcription so the dedup check above
          // treats it as handled — otherwise a broken provider would append a
          // fresh failure notice on every step.
          content.push({
            type: 'text',
            text: `${TRANSCRIPT_PREFIX(block.attachment?.name ?? tr('图片', 'image'))}\n${tr(`[转写失败: ${err?.message ?? err}]`, `[transcription failed: ${err?.message ?? err}]`)}`,
          });
        }
      }
      rewritten.push({ ...message, content });
    }
    return changed ? { ...decision, kind: 'enter', messages: rewritten } : decision;
  }));

  ctx.logger?.info?.('dsh-crew: vision route registered (provider "deepseek-vision" + pre-step transcription)');
  return () => { for (const d of disposers.reverse()) { try { d(); } catch {} } };
}
