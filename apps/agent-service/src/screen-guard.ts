import { formatElements, type StructuredNode } from "@lusor/format";
import type { JevAnswer, JevImage, JevQuestion } from "@lusor/local/checker";
import { readDefaultHome } from "@lusor/local/default-home";
import {
  foregroundId,
  type CaptureOutcome,
  type CaptureRequest,
  type ChannelShellOutcome,
  type ClipboardOutcome,
  type ClipboardRequest,
  type DeviceDetails,
  type FilePullOutcome,
  type FilePullRequest,
  type FilePushOutcome,
  type FilePushRequest,
  type ForegroundApp,
  type ForegroundAppUnsupported,
  type FrameOutcome,
  type OpenIntentOutcome,
  type OpenIntentRequest,
  type PageMotion,
  type PageMotionRequest,
  type RecorderOutcome,
  type RecordingStartRequest,
  type RecordingStopRequest,
  type SavedFrameHoldRequest,
  type ScreenReadOutcome,
  type ScreenReadRequest as DriverScreenReadRequest,
  type ScreenshotOutcome,
  type ScreenshotReply,
  type ScreenshotRequest,
  type ShellOutcome,
  type StreamFrameRequest,
  type VaultCapability,
  type VerbOutcome,
} from "@lusor/local/device-driver";
import { JEV_YES } from "@lusor/local/frame-box";
import type { InterruptionPress } from "@lusor/local/interact-core";
import { conclusiveRead } from "@lusor/local/ios-rows";
import { gatedDriver, type ReadEvent, type ReadMode } from "@lusor/local/read-gate";
import { isEnter } from "@lusor/local/send-guard";
import type { PresenceDriver } from "./device-driver-factory.js";

export const PHONE_LOCKED =
  "The phone is locked, so nothing was sent. Call request_human now to ask the user to unlock it, " +
  "then continue the task. No action reaches the phone while it is locked.";

export const SCREENSHOT_EXPOSURE_ERROR =
  "screenshot_secret_exposure: screenshots are briefly unavailable while a secure entry is being requested; use phone_snapshot, then retry.";

export const SYSTEM_UI = "com.android.systemui";

export const LOCK_GATED_VERBS: ReadonlySet<string> = new Set([
  "tap", "swipe", "type", "key", "clear", "set_value", "start_app", "open_app",
  "list_open", "nav_back", "list_scroll_to", "shell",
]);

export const FOREIGN_APP_VERBS: ReadonlySet<string> = new Set([
  "tap", "swipe", "type", "key", "clear", "set_value",
]);

export const SEND_CHECKED_TOOLS: ReadonlySet<string> = new Set([
  "tap", "tap_element", "key", "type",
]);

export const ANDROID_PERMISSION_PROMPT_SURFACES: ReadonlySet<string> = new Set([
  "com.android.permissioncontroller",
  "com.google.android.permissioncontroller",
  "com.android.packageinstaller",
  "com.google.android.packageinstaller",
]);

const SYSTEM_SURFACES: ReadonlySet<string> = new Set([
  "android", "com.android.systemui", ...ANDROID_PERMISSION_PROMPT_SURFACES,
  "com.android.intentresolver", "com.android.gms",
]);

const KNOWN_LAUNCHERS: ReadonlySet<string> = new Set([
  "com.android.launcher", "com.android.launcher3", "com.google.android.apps.nexuslauncher",
  "com.sec.android.app.launcher", "com.miui.home", "com.mi.android.globallauncher", "com.huawei.android.launcher",
  "com.oppo.launcher", "net.oneplus.launcher", "com.motorola.launcher3", "com.nothing.launcher", "com.bbk.launcher2",
  "com.sonyericsson.home", "com.sonymobile.home", "com.asus.launcher", "com.htc.launcher", "com.lge.launcher2",
  "com.zui.launcher", "com.transsion.hilauncher", "com.transsion.XOSLauncher",
  "com.teslacoilsw.launcher", "com.microsoft.launcher", "com.actionlauncher.playstore", "bitpit.launcher",
  "ginlemon.flowerfree", "app.lawnchair.play", "ch.deletescape.lawnchair.plah", "fr.neamar.kiss",
  "de.mm20.launcher2.release",
]);

export type AndroidLockJudgment = "locked" | "unlocked" | "uncertain";
export type StartupLockDecision = "locked" | "unlocked" | "ambiguous";

export const ANDROID_LOCK_CHECK: JevQuestion = {
  type: "choice",
  instructions:
    "Is `screen` showing an Android lock screen or device-unlock credential prompt, or is the phone unlocked?",
  criteria: {
    lock_screen:
      "Android lock screen, lock-screen clock or swipe-to-unlock screen, Always-On Display, PIN pad, pattern grid, password or passcode entry, SIM PIN or PUK prompt, Emergency Call lock screen, or confirm-device-credential prompt",
    unlocked:
      "Unlocked phone screen: normal app, home screen, app switcher, keyboard, unlocked notification shade or Quick Settings panel, volume bar, or ordinary in-app dialog",
  },
};

const LOCK_DETAILS_READ_MS = 3_000;
const LOCK_JEV_CHECK_MS = 10_000;
const LOCK_STREAM_MAX_AGE_MS = 500;
const SEND_TREE_READ_MS = 10_000;
const FOREIGN_REFUSALS_BEFORE_ASK = 3;

export function isAndroidPermissionPromptSurface(id: string): boolean {
  const trimmed = id.trim();
  if (!trimmed) return false;
  if (trimmed.includes("GrantPermissions")) return true;
  const pkg = trimmed.split("/", 1)[0] ?? trimmed;
  return ANDROID_PERMISSION_PROMPT_SURFACES.has(pkg);
}

function nodePermissionPromptSurface(
  node: Pick<StructuredNode, "resource_id" | "visibility_pct"> & { package_name?: string | null },
): string {
  if ((node.visibility_pct ?? 100) <= 0) return "";
  const pkg = typeof node.package_name === "string" ? node.package_name.trim() : "";
  if (pkg && isAndroidPermissionPromptSurface(pkg)) return pkg;
  const resId = typeof node.resource_id === "string" ? node.resource_id.trim() : "";
  if (resId) {
    const colon = resId.indexOf(":");
    if (colon > 0) {
      const prefix = resId.slice(0, colon);
      if (ANDROID_PERMISSION_PROMPT_SURFACES.has(prefix)) return prefix;
    }
  }
  return "";
}

export function androidPermissionPromptSurfaceFromNodes(
  nodes: ReadonlyArray<Pick<StructuredNode, "resource_id" | "visibility_pct"> & { package_name?: string | null }>,
): string {
  for (const n of nodes) {
    const surface = nodePermissionPromptSurface(n);
    if (surface) return surface;
  }
  return "";
}

export function nodesHaveAndroidPermissionPrompt(
  nodes: ReadonlyArray<Pick<StructuredNode, "resource_id" | "visibility_pct"> & { package_name?: string | null }>,
): boolean {
  return androidPermissionPromptSurfaceFromNodes(nodes) !== "";
}

export function nodesHaveSystemUi(
  nodes: ReadonlyArray<Pick<StructuredNode, "resource_id" | "visibility_pct"> & { package_name?: string | null }>,
): boolean {
  for (const n of nodes) {
    if ((n.visibility_pct ?? 100) <= 0) continue;
    if (n.package_name === SYSTEM_UI || (n.resource_id ?? "").startsWith(`${SYSTEM_UI}:`)) {
      return true;
    }
  }
  return false;
}

export function deviceLockStateFromDetails(details: DeviceDetails | null): "unlocked" | "locked" | "uncertain" {
  if (!details || details.status !== "connected" || details.device_info?.screen_lock_events !== true) {
    return "uncertain";
  }
  if (details.screen_lock_state === "locked" || details.locked === true) return "locked";
  if (details.screen_lock_state === "unlocked" && details.locked === false) return "unlocked";
  return "uncertain";
}

export function startupLockDecision(details: DeviceDetails | null): StartupLockDecision {
  if (details?.locked === true || details?.screen_lock_state === "locked") return "locked";
  if (deviceLockStateFromDetails(details) === "unlocked") return "unlocked";
  return "ambiguous";
}

export function parseAndroidLockScreenAnswer(answers: Record<string, JevAnswer>): AndroidLockJudgment {
  const ans = answers.screen;
  if (!ans?.choice) return "uncertain";
  if (ans.choice === "lock_screen") return "locked";
  if (ans.choice !== "unlocked") return "uncertain";
  const unlockedProb = ans.probabilities?.unlocked ?? ans.confidence;
  const lockProb = ans.probabilities?.lock_screen ?? 0;
  if (
    typeof unlockedProb === "number" &&
    Number.isFinite(unlockedProb) &&
    unlockedProb >= JEV_YES &&
    typeof lockProb === "number" &&
    Number.isFinite(lockProb) &&
    lockProb <= 1 - JEV_YES
  ) {
    return "unlocked";
  }
  return "uncertain";
}

/** Stops waiting for `work` when `signal` aborts. The work itself goes on for whoever else shares it. */
async function untilAborted(work: Promise<void>, signal: AbortSignal | undefined): Promise<void> {
  if (!signal) return work;
  signal.throwIfAborted();
  let onAbort = (): void => undefined;
  const aborted = new Promise<never>((_resolve, reject) => { onAbort = () => reject(signal.reason); });
  signal.addEventListener("abort", onAbort, { once: true });
  try {
    await Promise.race([work, aborted]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

export function isLauncher(id: string): boolean {
  return KNOWN_LAUNCHERS.has(id);
}

export function isSystemSurface(id: string): boolean {
  return SYSTEM_SURFACES.has(id) || isLauncher(id);
}

export function leavesApp(verb: string, params: Record<string, unknown>): boolean {
  return verb === "key" && ([3, 4].includes(Number(params.keyCode)) || params.key === "back" || params.key === "home");
}

export function isHomeKey(verb: string, params: Record<string, unknown>): boolean {
  return verb === "home" || (verb === "key" && (Number(params.keyCode) === 3 || params.key === "home"));
}

function parseJsonString(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return value;
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

const isStateObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function findIosStateRecord(value: unknown, depth = 0): Record<string, unknown> | undefined {
  if (depth > 5) return undefined;
  const record = parseJsonString(value);
  if (!isStateObject(record)) return undefined;
  if (typeof record.a11y_tree === "string") return record;
  for (const key of ["capture", "body", "data", "result", "payload", "response"]) {
    if (!(key in record)) continue;
    const found = findIosStateRecord(record[key], depth + 1);
    if (found !== undefined) return found;
  }
  return undefined;
}

function findIosStateTree(value: unknown): string | undefined {
  const record = findIosStateRecord(value);
  return typeof record?.a11y_tree === "string" ? record.a11y_tree : undefined;
}

export interface SendGateRefusal {
  content: Array<{ type: "text"; text: string }>;
  details: { error: true; reason: string };
  isError: true;
}

export type SendGateSkip = "secret" | "prompt_close" | "mechanical" | "navigation";

export interface ToolSendCheckRequest {
  kind: "tool_send_check";
  verb: string;
  params: Record<string, unknown>;
  callId: string;
  signal?: AbortSignal;
}

export interface DispatchActionRequest {
  kind: "dispatch";
  verb: string;
  params: Record<string, unknown>;
  dispatchParams?: Record<string, unknown>;
  settleMaxMs?: number;
  timeoutMs?: number;
  sessionId?: string;
  signal?: AbortSignal;
  sendGateSkip?: SendGateSkip;
  isMutation?: boolean;
  targetedType?: boolean;
  beforeSend?: () => Promise<void>;
}

export interface ShellActionRequest {
  kind: "shell";
  command: string;
  signal?: AbortSignal;
  beforeSend?: () => Promise<void>;
}

export interface ChannelShellActionRequest {
  kind: "channel_shell";
  command: string;
  signal?: AbortSignal;
  beforeSend?: () => Promise<void>;
}

export interface OpenIntentActionRequest {
  kind: "open_intent";
  request: OpenIntentRequest;
  signal?: AbortSignal;
  beforeSend?: () => Promise<void>;
}

export type ScreenActionRequest =
  | ToolSendCheckRequest
  | DispatchActionRequest
  | ShellActionRequest
  | ChannelShellActionRequest
  | OpenIntentActionRequest;

export type GuardedActionResult<T> =
  | { guarded: true; outcome: T }
  | { guarded: false; refused: string; status?: number; sendRefusal?: SendGateRefusal };

export interface CaptureReadRequest {
  kind: "capture";
  request: CaptureRequest;
  signal?: AbortSignal;
}

export interface StreamFrameReadRequest {
  kind: "stream_frame";
  request: StreamFrameRequest;
  signal?: AbortSignal;
}

export interface TakeScreenshotReadRequest {
  kind: "take_screenshot";
  request: ScreenshotRequest;
  signal?: AbortSignal;
}

export interface LatestScreenshotReadRequest {
  kind: "latest_screenshot";
  signal?: AbortSignal;
}

export interface ReadScreenReadRequest {
  kind: "read_screen";
  request: DriverScreenReadRequest;
  signal?: AbortSignal;
}

export interface PageMotionReadRequest {
  kind: "page_motion";
  request: PageMotionRequest;
  signal?: AbortSignal;
}

export interface ForegroundMatchReadRequest {
  kind: "foreground_match";
  expectedAppId: string;
  signal?: AbortSignal;
}

export type ScreenReadRequest =
  | CaptureReadRequest
  | StreamFrameReadRequest
  | TakeScreenshotReadRequest
  | LatestScreenshotReadRequest
  | ReadScreenReadRequest
  | PageMotionReadRequest
  | ForegroundMatchReadRequest;

export type PhonePromptSeen =
  | { name: string; kind?: string; press: InterruptionPress | null }
  | { why: string }
  | null;

export interface ScreenGuardConfig {
  platform: "android" | "ios";
  sessionId: string;
  ownAndroid: boolean;
  deviceShell: boolean;
  targetUserId?: number | null;
  mechanicalRun: boolean;
  byokVision: boolean;
  byokScreen: boolean;
  haltOnInterruption?: boolean;
  readModeFor: (read: { kind: "tree" | "picture"; op: string }, signal?: AbortSignal) => ReadMode | Promise<ReadMode>;
  baseReadMode: () => ReadMode;
  onRead: (read: ReadEvent) => void;
  screenshotsBlocked: () => boolean;
  isCurrentScreenSystemUi: () => boolean;
  currentPermissionPromptSurface?: () => string;
  canJudgeLockScreen?: () => boolean;
  judgeLockScreen?: (shot: JevImage, signal?: AbortSignal) => Promise<AndroidLockJudgment>;
  currentConclusiveIosTree?: () => string | null;
  turnListingTrees?: () => string[];
  foregroundNow: (signal?: AbortSignal) => Promise<string>;
  askForeground: (signal?: AbortSignal) => Promise<ForegroundApp | ForegroundAppUnsupported | null>;
  knownApp: () => string;
  hasTaskApp: (app: string) => boolean;
  maybeAcceptTaskStartApp: (app: string) => void;
  reopenApp: () => string;
  phonePrompt?: (signal?: AbortSignal) => Promise<PhonePromptSeen>;
  dispatchCloseTap?: (x: number, y: number, signal?: AbortSignal) => Promise<{ ok: boolean; error_message?: string }>;
  sendGateActive: () => boolean;
  currentToolCallId: () => string | undefined;
  sendLike: (verb: string, params: Record<string, unknown>, tree: string) => string | null;
  refuseByokSend: () => Promise<string>;
  hostedSendGate: (verb: string, params: Record<string, unknown>, signal?: AbortSignal) => Promise<SendGateRefusal | null>;
  noteDeviceAnswer: () => void;
}

export interface GuardedPhoneDriver {
  guardedScreenAction(req: ToolSendCheckRequest): Promise<SendGateRefusal | null>;
  guardedScreenAction(req: DispatchActionRequest): Promise<GuardedActionResult<VerbOutcome>>;
  guardedScreenAction(req: ShellActionRequest): Promise<GuardedActionResult<ShellOutcome>>;
  guardedScreenAction(req: ChannelShellActionRequest): Promise<GuardedActionResult<ChannelShellOutcome>>;
  guardedScreenAction(req: OpenIntentActionRequest): Promise<GuardedActionResult<OpenIntentOutcome>>;

  guardedScreenRead(req: CaptureReadRequest): Promise<CaptureOutcome>;
  guardedScreenRead(req: StreamFrameReadRequest): Promise<FrameOutcome>;
  guardedScreenRead(req: TakeScreenshotReadRequest): Promise<ScreenshotOutcome>;
  guardedScreenRead(req: LatestScreenshotReadRequest): Promise<FrameOutcome>;
  guardedScreenRead(req: ReadScreenReadRequest): Promise<ScreenReadOutcome>;
  guardedScreenRead(req: PageMotionReadRequest): Promise<PageMotion | { error: string }>;
  guardedScreenRead(req: ForegroundMatchReadRequest): Promise<void>;

  checkAndroidLockScreen(signal?: AbortSignal): Promise<AndroidLockJudgment>;
  clearToolSendApproval(callId: string): void;
  noteIosTreeRead(tree: string): void;
  resetForeignRefusals(): void;
  /** `isSystemSurface`, plus this phone's default home app once it has answered. */
  isSystemSurface(id: string): boolean;

  readonly hasOpenIntent: boolean;
  readonly hasPageMotion: boolean;
  readonly hasPushFile: boolean;
  readonly hasPullFile: boolean;
  readonly hasPresence: boolean;

  presence(signal?: AbortSignal): Promise<number | "connected" | null>;
  foregroundApp(signal?: AbortSignal): Promise<ForegroundApp | ForegroundAppUnsupported | null>;
  deviceDetails(signal?: AbortSignal): Promise<DeviceDetails | null>;
  vaultCapability(signal?: AbortSignal): Promise<VaultCapability | null>;
  clipboard(request: ClipboardRequest, signal?: AbortSignal): Promise<ClipboardOutcome>;
  stopRecording(request: RecordingStopRequest, signal?: AbortSignal): Promise<RecorderOutcome>;
  startRecording(request: RecordingStartRequest, signal?: AbortSignal): Promise<RecorderOutcome>;
  holdSavedFrames(request: SavedFrameHoldRequest, signal?: AbortSignal): Promise<RecorderOutcome>;
  pushFile(request: FilePushRequest, signal?: AbortSignal): Promise<FilePushOutcome>;
  pullFile(request: FilePullRequest, signal?: AbortSignal): Promise<FilePullOutcome>;
}

export function inlineScreenshotImage(reply: ScreenshotReply | null): JevImage | null {
  if (!reply || reply.ok === false || !isStateObject(reply.capture)) return null;
  const cap = reply.capture;
  const mimeType =
    typeof cap.mime_type === "string" && cap.mime_type
      ? cap.mime_type
      : typeof cap.mimeType === "string" && cap.mimeType
        ? cap.mimeType
        : "image/png";
  if (typeof cap.png_base64 === "string" && cap.png_base64.length > 0) {
    return { data: cap.png_base64, mimeType };
  }
  if (typeof cap.data === "string" && cap.data.length > 0) {
    return { data: cap.data, mimeType };
  }
  if (cap.data instanceof Uint8Array && cap.data.length > 0) {
    return { data: Buffer.from(cap.data).toString("base64"), mimeType };
  }
  return null;
}

/**
 * Wraps a raw device driver behind module-internal boundaries so every screen action
 * and read enforces lock, foreign-app, send, and read-mode guards.
 */
export function createGuardedScreenDriver(raw: PresenceDriver, cfg: ScreenGuardConfig): GuardedPhoneDriver {
  const gated = gatedDriver(raw, cfg.readModeFor, cfg.onRead);
  let appUnderSurface = "";
  let foreignRefusals = 0;
  let defaultHome: string | null = null;
  let homeLookup: Promise<void> | undefined;
  /** Without a device shell nothing is asked, and only the known launchers count. */
  const lookUpDefaultHome = (): Promise<void> => homeLookup ??= !cfg.deviceShell ? Promise.resolve() : readDefaultHome(raw, cfg.targetUserId).then((id) => {
    defaultHome = id;
    console.info(`[default-home] ${JSON.stringify({ session_id: cfg.sessionId, home: id })}`);
  });
  const isSurface = (id: string): boolean => isSystemSurface(id) || id === defaultHome;
  const approvedToolCalls = new Set<string>();

  async function captureInternalLockImage(timedSignal: AbortSignal, parentSignal?: AbortSignal): Promise<JevImage | null> {
    try {
      const frame = await raw.streamFrame(
        { sessionId: cfg.sessionId, maxAgeMs: LOCK_STREAM_MAX_AGE_MS, settle: false },
        timedSignal,
      );
      if (frame.answered && frame.reply.data.length > 0) {
        return {
          data: Buffer.from(frame.reply.data).toString("base64"),
          mimeType: frame.reply.mimeType || "image/png",
        };
      }
    } catch (error) {
      if (parentSignal?.aborted) throw error;
      if (timedSignal.aborted) return null;
    }

    if (cfg.screenshotsBlocked() || timedSignal.aborted) return null;
    const startedAt = Date.now();
    try {
      const shot = await raw.takeScreenshot({ sessionId: cfg.sessionId }, timedSignal);
      if (!shot.answered || !shot.reply || shot.reply.ok === false) return null;
      const inline = inlineScreenshotImage(shot.reply);
      if (inline) return inline;
      if (cfg.screenshotsBlocked() || timedSignal.aborted) return null;
      const latest = await raw.latestScreenshot(timedSignal);
      if (!latest.answered || latest.reply.data.length === 0) return null;
      if (latest.reply.takenAtMs === undefined || latest.reply.takenAtMs < startedAt) {
        return null;
      }
      return {
        data: Buffer.from(latest.reply.data).toString("base64"),
        mimeType: latest.reply.mimeType || "image/png",
      };
    } catch (error) {
      if (parentSignal?.aborted) throw error;
      return null;
    }
  }

  async function checkAndroidLockScreenWithChecker(signal?: AbortSignal): Promise<AndroidLockJudgment> {
    signal?.throwIfAborted();
    if (
      !cfg.judgeLockScreen ||
      cfg.screenshotsBlocked() ||
      cfg.baseReadMode() === "tree" ||
      (cfg.canJudgeLockScreen && !cfg.canJudgeLockScreen())
    ) {
      return "uncertain";
    }
    const budget = AbortSignal.timeout(LOCK_JEV_CHECK_MS);
    const timedSignal = signal ? AbortSignal.any([signal, budget]) : budget;
    const shot = await captureInternalLockImage(timedSignal, signal);
    if (!shot || cfg.screenshotsBlocked()) return "uncertain";
    try {
      return await cfg.judgeLockScreen(shot, timedSignal);
    } catch (error) {
      if (signal?.aborted) throw error;
      return "uncertain";
    }
  }

  async function iosInternalTree(purpose: "send_check", signal?: AbortSignal): Promise<string | null> {
    const budget = AbortSignal.timeout(SEND_TREE_READ_MS);
    try {
      const outcome = await raw.dispatch(
        { verb: "get_ui_state", params: { purpose }, sessionId: cfg.sessionId || undefined },
        signal ? AbortSignal.any([signal, budget]) : budget,
      );
      if (!outcome.answered || outcome.reply.ok !== true) return null;
      cfg.noteDeviceAnswer();
      const tree = findIosStateTree(outcome.reply.capture);
      return tree && conclusiveRead(tree) ? tree : null;
    } catch (error) {
      if (signal?.aborted) throw error;
      return null;
    }
  }

  async function internalSendTree(signal: AbortSignal | undefined): Promise<string | null> {
    if (cfg.platform === "ios") return iosInternalTree("send_check", signal);
    const budget = AbortSignal.timeout(SEND_TREE_READ_MS);
    try {
      const read = await raw.capture(
        { captureType: "sidecar_get_ui_state", sessionId: cfg.sessionId },
        signal ? AbortSignal.any([signal, budget]) : budget,
      );
      return read.answered && !read.reply.error && read.reply.nodes?.length ? formatElements(read.reply.nodes).elements : null;
    } catch (error) {
      if (signal?.aborted) throw error;
      return null;
    }
  }

  async function byokScreenSendGate(verb: string, params: Record<string, unknown>, signal: AbortSignal | undefined): Promise<boolean> {
    if (cfg.sendLike(verb, params, "") !== null) return true;
    if (verb !== "tap" && verb !== "tap_element" && !isEnter(verb, params)) return false;
    const tree = await internalSendTree(signal);
    return !tree?.trim() || cfg.sendLike(verb, params, tree) !== null;
  }

  async function sendGate(verb: string, params: Record<string, unknown>, signal: AbortSignal | undefined): Promise<SendGateRefusal | null> {
    if (cfg.byokScreen) {
      if (!(await byokScreenSendGate(verb, params, signal))) return null;
      return {
        content: [{ type: "text", text: await cfg.refuseByokSend() }],
        details: { error: true, reason: "destination_unconfirmed" },
        isError: true,
      };
    }
    return cfg.hostedSendGate(verb, params, signal);
  }

  async function deviceLockState(signal?: AbortSignal): Promise<"unlocked" | "locked" | "uncertain"> {
    const budget = AbortSignal.timeout(LOCK_DETAILS_READ_MS);
    try {
      const details = await raw.deviceDetails(signal ? AbortSignal.any([signal, budget]) : budget);
      return deviceLockStateFromDetails(details);
    } catch (error) {
      if (signal?.aborted) throw error;
      return "uncertain";
    }
  }

  async function lockScreenRefusal(
    verb: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<{ refusal: string | null; front?: string }> {
    if (!cfg.ownAndroid || leavesApp(verb, params) || !(LOCK_GATED_VERBS.has(verb) || (verb === "list_rows" && params.scroll))) {
      return { refusal: null };
    }
    const systemUiNow = cfg.isCurrentScreenSystemUi();
    const front = cfg.deviceShell ? await cfg.foregroundNow(signal) : undefined;
    if (!systemUiNow && front !== undefined && front !== "" && front !== SYSTEM_UI) {
      return { refusal: null, front };
    }
    const at = performance.now();
    const deviceLock = await deviceLockState(signal);
    if (deviceLock === "locked") {
      console.error(
        `[lock-check] ${JSON.stringify({
          session_id: cfg.sessionId,
          verb,
          front: front ?? null,
          ms: Math.round(performance.now() - at),
          device_lock: deviceLock,
        })}`,
      );
      return { refusal: PHONE_LOCKED, front };
    }
    const systemUi = systemUiNow || front === SYSTEM_UI || cfg.isCurrentScreenSystemUi();
    if (deviceLock === "unlocked" && !systemUi && (!cfg.deviceShell || front !== "")) {
      console.error(
        `[lock-check] ${JSON.stringify({
          session_id: cfg.sessionId,
          verb,
          front: front ?? null,
          system_ui: false,
          ms: Math.round(performance.now() - at),
          device_lock: deviceLock,
        })}`,
      );
      return { refusal: null, front };
    }
    const checker = await checkAndroidLockScreenWithChecker(signal);
    console.error(
      `[lock-check] ${JSON.stringify({
        session_id: cfg.sessionId,
        verb,
        front: front ?? null,
        system_ui: systemUi,
        ms: Math.round(performance.now() - at),
        device_lock: deviceLock,
        checker,
      })}`,
    );
    return { refusal: checker === "unlocked" ? null : PHONE_LOCKED, front };
  }

  function hasExplicitTypeTarget(params: Record<string, unknown> | undefined): boolean {
    if (!params) return false;
    if (params.target !== undefined && params.target !== null && params.target !== "") return true;
    if (typeof params.index === "number" && Number.isFinite(params.index)) return true;
    if (params.bounds !== undefined && params.bounds !== null && params.bounds !== "") return true;
    if (params.rect !== undefined && params.rect !== null && params.rect !== "") return true;
    if (
      typeof params.x === "number" &&
      Number.isFinite(params.x) &&
      typeof params.y === "number" &&
      Number.isFinite(params.y)
    ) {
      return true;
    }
    return false;
  }

  function isTargetedTypeAction(req: DispatchActionRequest): boolean {
    return (
      req.targetedType === true ||
      hasExplicitTypeTarget(req.dispatchParams) ||
      hasExplicitTypeTarget(req.params)
    );
  }

  function permissionPromptTypeRefusal(req: DispatchActionRequest, liveFront?: string): string | null {
    if (cfg.platform !== "android") return null;
    if (req.verb !== "type" && req.verb !== "type_secret") return null;
    if (isTargetedTypeAction(req)) return null;

    const live = liveFront?.trim() ?? "";
    let surface = "";
    if (live) {
      if (!isAndroidPermissionPromptSurface(live)) return null;
      surface = live;
    } else {
      const observed = cfg.currentPermissionPromptSurface?.()?.trim() ?? "";
      if (!observed || !isAndroidPermissionPromptSurface(observed)) return null;
      surface = observed;
    }

    console.error(
      `[permission-prompt] ${JSON.stringify({
        session_id: cfg.sessionId,
        verb: req.verb,
        surface,
        source: live ? "live_foreground" : "observed_screen",
      })}`,
    );
    return (
      `refused bare untargeted typing while an Android permission prompt (${surface}) is showing; nothing was typed. ` +
      "Typing without a target field can accidentally trigger a permission dialog button. " +
      "Handle the prompt explicitly first (tap Allow/Don't allow or press Back), or pass an explicit target field."
    );
  }

  async function foreignAppRefusal(
    verb: string,
    params: Record<string, unknown>,
    signal?: AbortSignal,
    frontAsked?: string,
  ): Promise<{ refusal: string | null; liveFront?: string }> {
    if (cfg.ownAndroid && !cfg.mechanicalRun) void lookUpDefaultHome();
    if (!cfg.ownAndroid || cfg.mechanicalRun || !FOREIGN_APP_VERBS.has(verb) || leavesApp(verb, params)) {
      return { refusal: null, liveFront: frontAsked };
    }
    let liveFront = frontAsked;
    let asked: string;
    if (frontAsked !== undefined) {
      asked = frontAsked;
    } else if (cfg.deviceShell) {
      liveFront = await cfg.foregroundNow(signal);
      asked = liveFront;
    } else {
      const known = cfg.knownApp();
      if (known) {
        asked = known;
      } else {
        liveFront = await cfg.foregroundNow(signal);
        asked = liveFront;
      }
    }
    if (!asked && cfg.deviceShell) {
      console.error(`[foreign-app] ${JSON.stringify({ session_id: cfg.sessionId, verb, front: "", asked: false })}`);
      return {
        refusal: "couldn't confirm which app is showing; nothing was sent. A tap, swipe, typing or key goes only to an app this task opened.",
        liveFront,
      };
    }
    const front = asked || cfg.knownApp();
    if (front && !isSurface(front) && !cfg.hasTaskApp(front)) await untilAborted(lookUpDefaultHome(), signal);
    if (front && !isSurface(front)) appUnderSurface = front;
    const app = front && isSurface(front) ? appUnderSurface : front;
    if (app && !cfg.hasTaskApp(app)) cfg.maybeAcceptTaskStartApp(app);
    if (!app || cfg.hasTaskApp(app)) {
      foreignRefusals = 0;
      return { refusal: null, liveFront };
    }
    const refusals = ++foreignRefusals;
    console.error(`[foreign-app] ${JSON.stringify({ session_id: cfg.sessionId, verb, front, app, asked: asked !== "", refusals })}`);
    const refused = `the phone is showing ${app}, which this task didn't open; nothing was sent. `;
    if (refusals >= FOREIGN_REFUSALS_BEFORE_ASK) {
      return {
        refusal:
          refused +
          `That is ${refusals} refused actions in a row: stop acting and call request_human now, e.g. question ` +
          `"Another app came to the front of your phone. Should I go back and continue?" with options ["Continue", "Stop"].`,
        liveFront,
      };
    }
    const reopen = cfg.reopenApp();
    return {
      refusal:
        refused +
        "Don't act in it or look for another way through it (the shade, recents, the app-switch key): press Home, then " +
        (reopen ? `open ${reopen} again.` : "open the app this task needs."),
      liveFront,
    };
  }

  async function guardedScreenAction(req: ToolSendCheckRequest): Promise<SendGateRefusal | null>;
  async function guardedScreenAction(req: DispatchActionRequest): Promise<GuardedActionResult<VerbOutcome>>;
  async function guardedScreenAction(req: ShellActionRequest): Promise<GuardedActionResult<ShellOutcome>>;
  async function guardedScreenAction(req: ChannelShellActionRequest): Promise<GuardedActionResult<ChannelShellOutcome>>;
  async function guardedScreenAction(req: OpenIntentActionRequest): Promise<GuardedActionResult<OpenIntentOutcome>>;
  async function guardedScreenAction(req: ScreenActionRequest): Promise<unknown> {
    if (req.kind === "tool_send_check") {
      const refusal = await sendGate(req.verb, req.params, req.signal);
      if (refusal) return refusal;
      approvedToolCalls.add(req.callId);
      return null;
    }

    if (req.kind === "shell") {
      const lock = await lockScreenRefusal("shell", {}, req.signal);
      if (lock.refusal) return { guarded: false, refused: lock.refusal } satisfies GuardedActionResult<ShellOutcome>;
      if (req.beforeSend) await req.beforeSend();
      try {
        const outcome = await raw.shell(req.command, req.signal);
        return { guarded: true, outcome } satisfies GuardedActionResult<ShellOutcome>;
      } catch (err) {
        return {
          guarded: true,
          outcome: { answered: false, status: 0, error: err instanceof Error ? err.message : String(err) },
        } satisfies GuardedActionResult<ShellOutcome>;
      }
    }

    if (req.kind === "channel_shell") {
      const lock = await lockScreenRefusal("shell", {}, req.signal);
      if (lock.refusal) return { guarded: false, refused: lock.refusal } satisfies GuardedActionResult<ChannelShellOutcome>;
      if (req.beforeSend) await req.beforeSend();
      try {
        const outcome = await raw.channelShell(req.command, req.signal);
        return { guarded: true, outcome } satisfies GuardedActionResult<ChannelShellOutcome>;
      } catch (err) {
        if (req.signal?.aborted) throw err;
        return {
          guarded: true,
          outcome: { answered: false, status: 0, error: err instanceof Error ? err.message : String(err) },
        } satisfies GuardedActionResult<ChannelShellOutcome>;
      }
    }

    if (req.kind === "open_intent") {
      if (!raw.openIntent) {
        return {
          guarded: true,
          outcome: { answered: false, status: 501, error: "this phone's driver cannot open an intent", unsupported: true },
        } satisfies GuardedActionResult<OpenIntentOutcome>;
      }
      const lock = await lockScreenRefusal("shell", {}, req.signal);
      if (lock.refusal) return { guarded: false, refused: lock.refusal, status: 409 } satisfies GuardedActionResult<OpenIntentOutcome>;
      if (req.beforeSend) await req.beforeSend();
      try {
        const outcome = await raw.openIntent(req.request, req.signal);
        return { guarded: true, outcome } satisfies GuardedActionResult<OpenIntentOutcome>;
      } catch (err) {
        return {
          guarded: true,
          outcome: { answered: false, status: 503, error: err instanceof Error ? err.message : String(err) },
        } satisfies GuardedActionResult<OpenIntentOutcome>;
      }
    }

    if (req.verb === "screenshot" && cfg.screenshotsBlocked()) {
      return { guarded: false, refused: SCREENSHOT_EXPOSURE_ERROR } satisfies GuardedActionResult<VerbOutcome>;
    }
    const lock = await lockScreenRefusal(req.verb, req.params, req.signal);
    if (lock.refusal) return { guarded: false, refused: lock.refusal } satisfies GuardedActionResult<VerbOutcome>;
    const foreign = await foreignAppRefusal(req.verb, req.params, req.signal, lock.front);
    if (foreign.refusal) return { guarded: false, refused: foreign.refusal } satisfies GuardedActionResult<VerbOutcome>;
    const permissionRefusal = permissionPromptTypeRefusal(req, foreign.liveFront);
    if (permissionRefusal) return { guarded: false, refused: permissionRefusal } satisfies GuardedActionResult<VerbOutcome>;

    const callId = cfg.currentToolCallId();
    if (
      !req.sendGateSkip &&
      req.params.secret !== true &&
      SEND_CHECKED_TOOLS.has(req.verb) &&
      cfg.sendGateActive() &&
      !(callId && approvedToolCalls.has(callId))
    ) {
      const sendRefusal = await sendGate(req.verb, req.params, req.signal);
      if (sendRefusal) {
        return {
          guarded: false,
          refused: sendRefusal.content[0]?.text ?? "destination unconfirmed",
          sendRefusal,
        } satisfies GuardedActionResult<VerbOutcome>;
      }
    }

    if (req.beforeSend) await req.beforeSend();

    const rawSentParams = req.dispatchParams ?? req.params;
    let sentParams = rawSentParams;
    if ("irreversible" in rawSentParams) {
      const { irreversible: _irreversible, ...rest } = rawSentParams;
      sentParams = rest;
    }
    const payload = {
      verb: req.verb,
      params: req.settleMaxMs && req.settleMaxMs > 0 ? { ...sentParams, settle_max_ms: req.settleMaxMs } : sentParams,
      sessionId: req.sessionId,
    };

    if (req.timeoutMs === undefined) {
      const outcome = await gated.dispatch(payload, req.signal);
      if (outcome.answered && outcome.reply.ok === true && isHomeKey(req.verb, req.params)) {
        appUnderSurface = "";
      }
      return { guarded: true, outcome } satisfies GuardedActionResult<VerbOutcome>;
    }

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new Error(`dispatchTypedVerb(${req.verb}) timed out after ${req.timeoutMs}ms`)),
      req.timeoutMs,
    );
    const onParentAbort = () => controller.abort(req.signal?.reason);
    if (req.signal) {
      if (req.signal.aborted) controller.abort(req.signal.reason);
      else req.signal.addEventListener("abort", onParentAbort, { once: true });
    }
    try {
      const outcome = await gated.dispatch(payload, controller.signal);
      if (outcome.answered && outcome.reply.ok === true && isHomeKey(req.verb, req.params)) {
        appUnderSurface = "";
      }
      return { guarded: true, outcome } satisfies GuardedActionResult<VerbOutcome>;
    } finally {
      clearTimeout(timer);
      if (req.signal) req.signal.removeEventListener("abort", onParentAbort);
    }
  }

  async function guardedScreenRead(req: CaptureReadRequest): Promise<CaptureOutcome>;
  async function guardedScreenRead(req: StreamFrameReadRequest): Promise<FrameOutcome>;
  async function guardedScreenRead(req: TakeScreenshotReadRequest): Promise<ScreenshotOutcome>;
  async function guardedScreenRead(req: LatestScreenshotReadRequest): Promise<FrameOutcome>;
  async function guardedScreenRead(req: ReadScreenReadRequest): Promise<ScreenReadOutcome>;
  async function guardedScreenRead(req: PageMotionReadRequest): Promise<PageMotion | { error: string }>;
  async function guardedScreenRead(req: ForegroundMatchReadRequest): Promise<void>;
  async function guardedScreenRead(req: ScreenReadRequest): Promise<unknown> {
    switch (req.kind) {
      case "capture":
        return gated.capture(req.request, req.signal);
      case "stream_frame":
        if (cfg.screenshotsBlocked()) {
          return { answered: false, status: 409, body: SCREENSHOT_EXPOSURE_ERROR } satisfies FrameOutcome;
        }
        return gated.streamFrame(req.request, req.signal);
      case "take_screenshot":
        if (cfg.screenshotsBlocked()) {
          return { answered: false, status: 409, body: SCREENSHOT_EXPOSURE_ERROR } satisfies ScreenshotOutcome;
        }
        return gated.takeScreenshot(req.request, req.signal);
      case "latest_screenshot":
        if (cfg.screenshotsBlocked()) {
          return { answered: false, status: 409, body: SCREENSHOT_EXPOSURE_ERROR } satisfies FrameOutcome;
        }
        return gated.latestScreenshot(req.signal);
      case "read_screen":
        if (cfg.screenshotsBlocked()) {
          return { answered: false, status: 409, body: SCREENSHOT_EXPOSURE_ERROR } satisfies ScreenReadOutcome;
        }
        return gated.readScreen(req.request, req.signal);
      case "page_motion":
        if (!gated.pageMotion) return { error: "this phone's driver does not support page motion tracking" };
        return gated.pageMotion(req.request, req.signal);
      case "foreground_match": {
        const front = foregroundId(
          await cfg.askForeground(req.signal).catch((e: unknown) => {
            if (req.signal?.aborted) throw e;
            return null;
          }),
        );
        if (!front && cfg.platform === "android") {
          throw new Error(`no_app: the phone did not say which app is in front, so ${req.expectedAppId} was not read`);
        }
        if (front && front !== req.expectedAppId) {
          throw new Error(`wrong_app: ${front} is showing, not ${req.expectedAppId}, so nothing was read`);
        }
        return;
      }
    }
  }

  return {
    guardedScreenAction,
    guardedScreenRead,
    checkAndroidLockScreen: checkAndroidLockScreenWithChecker,
    clearToolSendApproval: (callId) => { approvedToolCalls.delete(callId); },
    noteIosTreeRead: () => {},
    resetForeignRefusals: () => { foreignRefusals = 0; },
    isSystemSurface: isSurface,

    get hasOpenIntent() { return typeof raw.openIntent === "function"; },
    get hasPageMotion() { return typeof raw.pageMotion === "function"; },
    get hasPushFile() { return typeof raw.pushFile === "function"; },
    get hasPullFile() { return typeof raw.pullFile === "function"; },
    get hasPresence() { return typeof raw.presence === "function"; },

    presence: (signal) => (raw.presence ? raw.presence(signal) : Promise.resolve(null)),
    foregroundApp: (signal) => raw.foregroundApp(signal),
    deviceDetails: (signal) => raw.deviceDetails(signal),
    vaultCapability: (signal) => raw.vaultCapability(signal),
    clipboard: (request, signal) => raw.clipboard(request, signal),
    stopRecording: (request, signal) => raw.stopRecording(request, signal),
    startRecording: (request, signal) => raw.startRecording(request, signal),
    holdSavedFrames: (request, signal) => raw.holdSavedFrames(request, signal),
    pushFile: (request, signal) =>
      raw.pushFile
        ? raw.pushFile(request, signal)
        : Promise.resolve({ answered: false, status: 501, error: "this phone's driver cannot write files", unsupported: true }),
    pullFile: (request, signal) =>
      raw.pullFile
        ? raw.pullFile(request, signal)
        : Promise.resolve({ answered: false, status: 501, error: "this phone's driver cannot read files", unsupported: true }),
  };
}
