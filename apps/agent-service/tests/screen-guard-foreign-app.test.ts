import { describe, expect, spyOn, test } from "bun:test";
import type { ExtensionAPI, ToolDefinition } from "@earendil-works/pi-coding-agent";
import type { StructuredNode } from "@lusor/format";
import type { DeviceDetails, VerbOutcome } from "@lusor/local/device-driver";
import type { PresenceDriver } from "../src/device-driver-factory.js";
import { createMobileUseExtension } from "../src/extensions/mobile-use/session.js";
import { createGuardedScreenDriver, type ScreenGuardConfig } from "../src/screen-guard.js";

const UNLOCKED_DETAILS: DeviceDetails = {
  status: "connected",
  locked: false,
  screen_lock_state: "unlocked",
  device_info: { screen_lock_events: true },
};

const SAMPLE_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

interface HarnessOptions {
  deviceShell: boolean;
  knownApp: string;
  foregroundNow: string;
  taskApps?: ReadonlyArray<string>;
  channelShell?: PresenceDriver["channelShell"];
  ownAndroid?: boolean;
  mechanicalRun?: boolean;
}

function makeRawDriver(): PresenceDriver {
  return {
    async dispatch(): Promise<VerbOutcome> {
      return { answered: true, reply: { ok: true } };
    },
    async capture() {
      return { answered: true, reply: { nodes: [] } };
    },
    async shell() {
      return { answered: true, reply: { status: "ok" } };
    },
    async takeScreenshot() {
      return { answered: false, status: 503, body: "unavailable" };
    },
    async latestScreenshot() {
      return { answered: false, status: 404, body: "none" };
    },
    async streamFrame() {
      return {
        answered: true,
        reply: { data: SAMPLE_PNG, mimeType: "image/png", takenAtMs: Date.now() },
      };
    },
    async deviceDetails() {
      return UNLOCKED_DETAILS;
    },
    async vaultCapability() {
      return null;
    },
    async foregroundApp() {
      return null;
    },
    async channelShell() {
      return { answered: true, reply: { success: true, output: "" } };
    },
    async clipboard() {
      return { answered: true, reply: { ok: true } };
    },
    async stopRecording() {
      return { ok: true, status: 200, reply: null };
    },
    async startRecording() {
      return { ok: true, status: 200, reply: null };
    },
    async holdSavedFrames() {
      return { ok: true, status: 200, reply: null };
    },
    async readScreen() {
      return { answered: false, status: 501, body: "unused" };
    },
  };
}

function makeForeignAppHarness(opts: HarnessOptions) {
  let dispatchCalls = 0;
  let foregroundNowCalls = 0;
  let front = opts.foregroundNow;
  const shellCommands: string[] = [];
  const taskApps = new Set(opts.taskApps ?? ["com.example.task"]);

  const raw: PresenceDriver = {
    ...makeRawDriver(),
    async dispatch(): Promise<VerbOutcome> {
      dispatchCalls++;
      return { answered: true, reply: { ok: true } };
    },
    async foregroundApp() {
      return opts.foregroundNow ? { bundleId: opts.foregroundNow, name: opts.foregroundNow } : null;
    },
    async channelShell(command, signal) {
      shellCommands.push(command);
      return opts.channelShell?.(command, signal) ?? { answered: true, reply: { success: true, output: "" } };
    },
  };

  const cfg: ScreenGuardConfig = {
    platform: "android",
    sessionId: "sess-foreign-app-test",
    ownAndroid: opts.ownAndroid ?? true,
    deviceShell: opts.deviceShell,
    mechanicalRun: opts.mechanicalRun ?? false,
    byokVision: false,
    byokScreen: false,
    readModeFor: () => "hybrid",
    baseReadMode: () => "hybrid",
    onRead: () => undefined,
    screenshotsBlocked: () => false,
    isCurrentScreenSystemUi: () => false,
    judgeLockScreen: async () => "unlocked",
    foregroundNow: async () => {
      foregroundNowCalls++;
      return front;
    },
    askForeground: async () => (opts.foregroundNow ? { bundleId: opts.foregroundNow, name: opts.foregroundNow } : null),
    knownApp: () => opts.knownApp,
    hasTaskApp: (app) => taskApps.has(app),
    maybeAcceptTaskStartApp: () => undefined,
    reopenApp: () => "com.example.task",
    sendGateActive: () => false,
    currentToolCallId: () => undefined,
    sendLike: () => null,
    refuseByokSend: async () => "",
    hostedSendGate: async () => null,
    noteDeviceAnswer: () => undefined,
  };

  return {
    driver: createGuardedScreenDriver(raw, cfg),
    counts: () => ({ dispatchCalls, foregroundNowCalls }),
    shellCommands,
    show: (app: string) => {
      front = app;
    },
  };
}

describe("foreignAppRefusal foreground lookup", () => {
  test("local own-Android reuses non-empty knownApp without calling foregroundNow", async () => {
    const allowed = makeForeignAppHarness({
      deviceShell: false,
      knownApp: "com.example.task",
      foregroundNow: "com.other.unused",
    });

    const okResult = await allowed.driver.guardedScreenAction({
      kind: "dispatch",
      verb: "tap",
      params: { x: 100, y: 200 },
    });

    expect(okResult.guarded).toBe(true);
    expect(allowed.counts().foregroundNowCalls).toBe(0);
    expect(allowed.counts().dispatchCalls).toBe(1);

    const refused = makeForeignAppHarness({
      deviceShell: false,
      knownApp: "com.foreign.app",
      foregroundNow: "com.example.task",
    });

    const refusedResult = await refused.driver.guardedScreenAction({
      kind: "dispatch",
      verb: "tap",
      params: { x: 100, y: 200 },
    });

    expect(refusedResult.guarded).toBe(false);
    if (!refusedResult.guarded) {
      expect(refusedResult.refused).toContain("com.foreign.app");
    }
    expect(refused.counts().foregroundNowCalls).toBe(0);
    expect(refused.counts().dispatchCalls).toBe(0);
  });

  test("local own-Android falls back to foregroundNow when knownApp is empty", async () => {
    const allowed = makeForeignAppHarness({
      deviceShell: false,
      knownApp: "",
      foregroundNow: "com.example.task",
    });

    const okResult = await allowed.driver.guardedScreenAction({
      kind: "dispatch",
      verb: "tap",
      params: { x: 100, y: 200 },
    });

    expect(okResult.guarded).toBe(true);
    expect(allowed.counts().foregroundNowCalls).toBe(1);
    expect(allowed.counts().dispatchCalls).toBe(1);

    const refused = makeForeignAppHarness({
      deviceShell: false,
      knownApp: "",
      foregroundNow: "com.foreign.app",
    });

    const refusedResult = await refused.driver.guardedScreenAction({
      kind: "dispatch",
      verb: "tap",
      params: { x: 100, y: 200 },
    });

    expect(refusedResult.guarded).toBe(false);
    if (!refusedResult.guarded) {
      expect(refusedResult.refused).toContain("com.foreign.app");
    }
    expect(refused.counts().foregroundNowCalls).toBe(1);
    expect(refused.counts().dispatchCalls).toBe(0);
  });

  test("deviceShell always calls foregroundNow even when knownApp is non-empty and fails closed when empty", async () => {
    const foreignOverride = makeForeignAppHarness({
      deviceShell: true,
      knownApp: "com.example.task",
      foregroundNow: "com.foreign.app",
    });

    const overrideResult = await foreignOverride.driver.guardedScreenAction({
      kind: "dispatch",
      verb: "tap",
      params: { x: 100, y: 200 },
    });

    expect(overrideResult.guarded).toBe(false);
    if (!overrideResult.guarded) {
      expect(overrideResult.refused).toContain("com.foreign.app");
    }
    expect(foreignOverride.counts().foregroundNowCalls).toBe(1);
    expect(foreignOverride.counts().dispatchCalls).toBe(0);

    const failClosed = makeForeignAppHarness({
      deviceShell: true,
      knownApp: "com.example.task",
      foregroundNow: "",
    });

    const failClosedResult = await failClosed.driver.guardedScreenAction({
      kind: "dispatch",
      verb: "tap",
      params: { x: 100, y: 200 },
    });

    expect(failClosedResult.guarded).toBe(false);
    if (!failClosedResult.guarded) {
      expect(failClosedResult.refused).toContain("couldn't confirm which app is showing");
    }
    expect(failClosed.counts().foregroundNowCalls).toBe(1);
    expect(failClosed.counts().dispatchCalls).toBe(0);
  });
});

const TAP = { kind: "dispatch", verb: "tap", params: { x: 100, y: 200 } } as const;
const HOME_KEY = { kind: "dispatch", verb: "key", params: { key: "home" } } as const;

describe("foreignAppRefusal launcher matching", () => {
  test.each(["com.example.launcherupdate", "com.example.smart.home", "com.example.launcher", "com.android.launcher3.fake"])(
    "%s is refused like any other app the task did not open",
    async (app) => {
      const phone = makeForeignAppHarness({ deviceShell: true, knownApp: "", foregroundNow: "com.example.task" });
      expect((await phone.driver.guardedScreenAction(TAP)).guarded).toBe(true);

      phone.show(app);
      const result = await phone.driver.guardedScreenAction(TAP);

      expect(result.guarded).toBe(false);
      if (!result.guarded) expect(result.refused).toContain(app);
      expect(phone.counts().dispatchCalls).toBe(1);
    },
  );

  test.each(["com.google.android.apps.nexuslauncher", "com.miui.home", "app.lawnchair.play", "ginlemon.flowerfree"])(
    "the home screen of %s takes actions after Home",
    async (launcher) => {
      const phone = makeForeignAppHarness({ deviceShell: true, knownApp: "", foregroundNow: "com.example.task" });
      await phone.driver.guardedScreenAction(TAP);
      await phone.driver.guardedScreenAction(HOME_KEY);

      phone.show(launcher);

      expect((await phone.driver.guardedScreenAction(TAP)).guarded).toBe(true);
    },
  );

  test("an unlisted launcher takes actions when it is the phone's default home", async () => {
    const phone = makeForeignAppHarness({
      deviceShell: true, knownApp: "", foregroundNow: "com.example.task",
      channelShell: async () => ({
        answered: true,
        reply: { success: true, output: "priority=0 preferredOrder=0 match=0x108000 specificIndex=-1 isDefault=true\ncom.example.desktop/.Main\n" },
      }),
    });
    await phone.driver.guardedScreenAction(TAP);
    await phone.driver.guardedScreenAction(HOME_KEY);

    phone.show("com.example.desktop");

    expect((await phone.driver.guardedScreenAction(TAP)).guarded).toBe(true);
  });
});

describe("default home lookup", () => {
  const answer = (output: string, success = true) => async () => ({ answered: true as const, reply: { success, output } });
  const UNLISTED = "com.example.desktop";

  async function homeTap(opts: Partial<HarnessOptions>) {
    const phone = makeForeignAppHarness({ deviceShell: true, knownApp: "", foregroundNow: "com.example.task", ...opts });
    await phone.driver.guardedScreenAction(TAP);
    await phone.driver.guardedScreenAction(HOME_KEY);
    phone.show(UNLISTED);
    return { phone, result: await phone.driver.guardedScreenAction(TAP) };
  }

  test("a run of actions asks the phone once", async () => {
    const { phone } = await homeTap({ channelShell: answer(`${UNLISTED}/.Main\n`) });
    for (let i = 0; i < 100; i++) await phone.driver.guardedScreenAction(TAP);
    expect(phone.shellCommands).toEqual([
      "cmd package resolve-activity --brief --user current -a android.intent.action.MAIN -c android.intent.category.HOME",
    ]);
  });

  test.each<[string, NonNullable<HarnessOptions["channelShell"]>]>([
    ["the driver has no such query", async () => ({ answered: false, status: 501, error: "unsupported" })],
    ["the query throws", async () => { throw new Error("no device connection"); }],
    ["the command fails", answer(`${UNLISTED}/.Main\n`, false)],
    ["no activity is found", answer("No activity found\n")],
    ["another app is the default", answer("com.example.other/.Main\n")],
  ])("an unlisted launcher stays refused, with no second query, when %s", async (_why, channelShell) => {
    const { phone, result } = await homeTap({ channelShell });
    expect(result.guarded).toBe(false);
    expect((await phone.driver.guardedScreenAction(TAP)).guarded).toBe(false);
    expect(phone.shellCommands).toHaveLength(1);
  });

  test("a first action on an unlisted default home waits for the answer", async () => {
    const phone = makeForeignAppHarness({
      deviceShell: true, knownApp: "", foregroundNow: UNLISTED,
      channelShell: async () => {
        await Bun.sleep(20);
        return { answered: true, reply: { success: true, output: `${UNLISTED}/.Main\n` } };
      },
    });
    expect((await phone.driver.guardedScreenAction(TAP)).guarded).toBe(true);
  });

  test("a phone that never answers delays one refusal, and no task action", async () => {
    const phone = makeForeignAppHarness({
      deviceShell: true, knownApp: "", foregroundNow: "com.example.task", channelShell: () => new Promise(() => {}),
    });
    const started = performance.now();
    await phone.driver.guardedScreenAction(TAP);
    expect(performance.now() - started).toBeLessThan(1_000);

    phone.show(UNLISTED);
    expect((await phone.driver.guardedScreenAction(TAP)).guarded).toBe(false);
  });

  test("without a device shell the phone is not asked and only the known launchers count", async () => {
    const { phone, result } = await homeTap({ deviceShell: false, channelShell: answer(`${UNLISTED}/.Main\n`) });
    expect(result.guarded).toBe(false);
    expect(phone.shellCommands).toEqual([]);

    const known = makeForeignAppHarness({ deviceShell: false, knownApp: "", foregroundNow: "com.example.task" });
    await known.driver.guardedScreenAction(TAP);
    known.show("com.google.android.apps.nexuslauncher");
    expect((await known.driver.guardedScreenAction(TAP)).guarded).toBe(true);
    expect(known.shellCommands).toEqual([]);
  });

  test("an aborted action stops waiting at once and leaves the lookup to the next one", async () => {
    let reply = (_output: string): void => undefined;
    const phone = makeForeignAppHarness({
      deviceShell: true, knownApp: "", foregroundNow: UNLISTED,
      channelShell: () => new Promise((resolve) => {
        reply = (output) => resolve({ answered: true, reply: { success: true, output } });
      }),
    });
    const turn = new AbortController();
    const started = performance.now();
    const aborted = phone.driver.guardedScreenAction({ ...TAP, signal: turn.signal });
    setTimeout(() => turn.abort(new Error("turn stopped")), 20);
    await expect(aborted).rejects.toThrow("turn stopped");
    expect(performance.now() - started).toBeLessThan(1_000);
    expect(phone.counts().dispatchCalls).toBe(0);

    const next = phone.driver.guardedScreenAction(TAP);
    reply(`${UNLISTED}/.Main\n`);
    expect((await next).guarded).toBe(true);
    expect(phone.shellCommands).toHaveLength(1);
  });

  test("the lookup is logged as information, not as an error", async () => {
    const info = spyOn(console, "info").mockImplementation(() => undefined);
    const error = spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await homeTap({ channelShell: answer(`${UNLISTED}/.Main\n`) });
      const logged = (calls: unknown[][]) => calls.filter(([line]) => String(line).startsWith("[default-home]")).length;
      expect([logged(info.mock.calls), logged(error.mock.calls)]).toEqual([1, 0]);
    } finally {
      info.mockRestore();
      error.mockRestore();
    }
  });

  test.each([{ ownAndroid: false }, { mechanicalRun: true }])("a run the guard does not cover asks nothing: %p", async (opts) => {
    const { phone } = await homeTap(opts);
    expect(phone.shellCommands).toEqual([]);
  });
});

describe("apps a session records as opened by its own tap", () => {
  async function appsRecordedAfterTapOpens(opened: string, deviceShell: boolean): Promise<string[]> {
    let front = "com.google.android.apps.nexuslauncher";
    const recorded: string[] = [];
    const tools = new Map<string, ToolDefinition>();
    const pi = {
      on: () => undefined,
      registerTool: (def: ToolDefinition) => { tools.set(def.name, def); },
      appendEntry: (_type: string, data?: { app?: string }) => { if (data?.app) recorded.push(data.app); },
      getActiveTools: () => [...tools.keys()],
      setActiveTools: () => undefined,
    } as unknown as ExtensionAPI;
    const node = {
      stable_id: "node", class_name: "android.widget.Button", resource_id: null, text: "Open", content_desc: null, depth: 0,
      visibility_pct: 100, bounds: { left: 0, top: 0, right: 200, bottom: 200 }, flags: { clickable: true },
    } as unknown as StructuredNode;
    const raw: PresenceDriver = {
      ...makeRawDriver(),
      async dispatch({ verb }) {
        if (verb === "tap") front = opened;
        return { answered: true, reply: { ok: true } };
      },
      async capture() {
        return { answered: true, reply: { nodes: [node], package_name: front, screen_dimensions: "1080x2400" } };
      },
      async foregroundApp() {
        return { bundleId: front, name: front };
      },
      async channelShell() {
        return { answered: true, reply: { success: true, output: "com.example.desktop/.Main\n" } };
      },
    };
    await createMobileUseExtension(
      {
        MOBILE_USE_PLATFORM: "android", MOBILE_USE_OWN_ANDROID: "1", MOBILE_USE_DEVICE_SHELL: deviceShell ? "1" : "0",
        MOBILE_USE_DEVICE_ID: "dev-launcher", MOBILE_USE_SESSION_ID: "sess-launcher", MOBILE_USE_READ_MODE: "tree",
        MOBILE_USE_ADB_POST_DELAY_MS: "0", MOBILE_USE_TASK: "Open it",
      },
      { deviceDriver: raw },
    )(pi);
    const progress = { cursor: { next: "open it" }, list: [] };
    const run = (tool: string, params: object) =>
      tools.get(tool)!.execute(tool, { ...params, progress }, undefined, undefined, {} as never);
    await run("phone_snapshot", {});
    await run("phone_tap", { selector: { x: 100, y: 100 } });
    await run("phone_snapshot", {});
    expect(front).toBe(opened);
    return recorded;
  }

  test.each([true, false])("an app whose id only looks like a launcher is recorded (deviceShell %p)", async (deviceShell) => {
    expect(await appsRecordedAfterTapOpens("com.example.smart.home", deviceShell)).toEqual(["com.example.smart.home"]);
  });

  test("the phone's default home is not recorded as an opened app", async () => {
    expect(await appsRecordedAfterTapOpens("com.example.desktop", true)).toEqual([]);
  });
});
