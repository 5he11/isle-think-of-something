// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { approvedPrompts, pressureWords } from "../content/prompts";
import { categories, operators } from "../content/operators";
import { defaultSettings, newRound, roundSchema, type Round, type Game } from "../domain/types";
import { ChildGame } from "./ChildGame";
import { addIdea, pickAny } from "./gameplay";

const prompts = approvedPrompts(true);
const game: Game = {
  settings: defaultSettings,
  profile_id: crypto.randomUUID(),
  adventure: null,
  support: {},
  seen: [],
  resume: null,
  prompts,
};
const click = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const type = (value: string, label: string | RegExp = "Idea") =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const done = "I'm done for now";

function setup(options: Partial<Game> = {}, resume?: Round) {
  const saves: Round[] = [];
  const stop = vi.fn(),
    finish = vi.fn(),
    home = vi.fn();
  const { container, unmount } = render(
    <ChildGame
      game={{ ...game, ...options }}
      resume={resume}
      onStop={stop}
      onFinish={finish}
      onSave={(r) => saves.push(roundSchema.parse(r))}
      onHome={home}
      status="Saving…"
    />,
  );
  return { saves, last: () => saves[saves.length - 1], container, unmount, stop, finish, home };
}
function start(genre = "Story", path = "Idea Basket") {
  click(new RegExp("^" + path));
  if (path === "Idea Basket") click(new RegExp("^" + genre + " "));
  click("Draw a topic");
  click("Lots");
}
beforeEach(() => {
  window.scrollTo = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("T01 T02 T18: collection stays separate and saves only confirmed actions", () => {
  const { last, saves, container } = setup();
  start();
  expect(last().stage).toBe("GENERATION");
  const checkpoints = saves.length;
  type("  bird copy microwave noise  ");
  expect(saves.length).toBe(checkpoints);
  click("Need a clue");
  expect(last().raw_ideas).toHaveLength(0);
  expect(JSON.stringify(last())).not.toContain("microwave");
  click("Add idea");
  expect(last().raw_ideas[0].text).toBe("  bird copy microwave noise  ");
  expect(container.textContent).not.toMatch(
    /pick this|surprise me|keep them all|finish without choosing|rank|favourite|reward|flag|unlock|milestone|visits remaining|cosmetic/i,
  );
  click(done);
  expect(last().stage).toBe("SELECTION");
  expect(screen.getByText("Now you can pick any one.")).toBeTruthy();
});
it("T03 T30 T36 T37: verbatim mixed provenance, skips adult and unconfirmed fragments", () => {
  const { last, finish } = setup();
  start();
  type("content", "Who is typing?");
  type("sun");
  click("Record grown-up help");
  type("reminder", "Who is typing?");
  type("check");
  click("Record grown-up help");
  type("scribe", "Who is typing?");
  type("bird copy microwave noise");
  click("Confirm exact words");
  type("typing", "Who is typing?");
  type("and  wings? ");
  click("Add another idea");
  expect(last().input_mode).toBe("mixed");
  expect(last().raw_idea_count).toBe(2);
  expect(last().assistance).toMatchObject({ adult_content_ideas_given: 1, adult_strategy_reminders: 1 });
  expect(last().raw_ideas[2]).toMatchObject({
    text: "bird copy microwave noise",
    provenance: "child",
    input_mode: "parent_scribe_verbatim",
  });
  const r = last();
  for (const p of ["speech_recognition_raw", "game_scaffold", "parent_transcription_correction"] as const)
    addIdea(r, "not confirmed", "on_device_speech", p);
  for (let i = 0; i < 30; i++) expect(pickAny(r.raw_ideas).provenance).toBe("child");
  expect(pickAny(r.raw_ideas.filter((e) => e.provenance !== "child"))).toBeUndefined();
  click(done);
  expect(screen.queryByText("sun")).toBeNull();
  click("Surprise me");
  expect(last().selection.method).toBe("surprise_me_random_child_idea");
  expect([r.raw_ideas[2].idea_id, r.raw_ideas[3].idea_id]).toContain(last().selection.selected_idea_ids[0]);
  click("Finish without stretching");
  expect(finish).toHaveBeenCalledTimes(1);
});
it("T52: pages through at most three, can change or keep all, optional stretch and paper", () => {
  const { last, finish } = setup({ settings: { ...defaultSettings, paper_enabled: true } });
  start("Opinion");
  for (const text of ["apple", "sky", "hello", "flower"]) {
    type(text);
    click(/^Add( another)? idea$/);
  }
  click(done);
  expect(screen.getAllByRole("button", { name: /Pick this/ })).toHaveLength(3);
  click("Show other ideas");
  expect(screen.getAllByRole("button", { name: /Pick this/ })).toHaveLength(1);
  click(/flower Pick this/);
  expect(last().selection.selected_idea_ids).toEqual([last().raw_ideas[3].idea_id]);
  click("Change my choice");
  click("Keep them all");
  expect(last().selection.selected_idea_ids).toHaveLength(4);
  type("lunch", /What example/);
  click("Add and finish");
  expect(last().stretch).toBe("lunch");
  click("Yes, quiet time");
  expect(last().optional_offline_writing.attempted).toBeNull();
  expect(screen.getByText("lunch")).toBeTruthy();
  click("Finish");
  expect(finish).toHaveBeenCalledTimes(1);
});
it("T04 T06 T08 T54: skip without penalty, no timer, rechoose intentionally, pause and stop in a cue", () => {
  const { last, saves, container, stop } = setup();
  click(/Idea Basket/);
  click(/^Story /);
  click(/pets/);
  const first = last().round_id;
  click("Skip");
  expect(last().skips.prompt_skipped).toBe(true);
  expect(last().actions).toEqual(["skip"]);
  expect(container.textContent).not.toMatch(/score|warning|timer|seconds/i);
  click("A different topic");
  click("Other topics");
  expect(saves.length).toBe(2);
  click("Draw a topic");
  expect(last().round_id).not.toBe(first);
  click("Skip question");
  click("Help");
  click("Pause");
  click("Stop");
  expect(stop).toHaveBeenCalledTimes(1);
  expect(last().stage).toBe("STOPPED");
  expect(last().actions).toEqual(["clue_requested", "stop"]);
  expect(last().timing.round_finished_at).toBeNull();
});
it("T31: measured change uses only the ordered operator questions", () => {
  const { last, container } = setup();
  click("Just questions");
  start("Story", "Change Lab");
  click("Skip character");
  for (const [i, op] of operators.story.steps.entries()) {
    click(i === 0 ? "Need a clue" : "Next clue");
    expect(container.textContent).toContain(op.question);
    expect(last().cue_history.at(-1)).toMatchObject({ operator: op.name, requested_by_child: true });
    for (const category of categories) expect(container.textContent).not.toContain(category);
  }
  click("Skip clue");
  expect(last().skips.cue_skips).toEqual(1);
  expect(last().raw_ideas).toEqual([]);
  expect(last().game_supplied_content).toEqual([]);
  click(done);
  click("Finish without choosing");
  expect(last().selection.method).toBe("none");
});
it("T32: observer uses only their own words; category taps and framing stay separate", () => {
  const { last, container } = setup();
  start("Story", "Change Lab");
  type("my  pet", /What do you know/);
  type("Sam", /What could we call/);
  click("An observer");
  click("Use this character");
  expect(container.textContent).toContain("Think about “my  pet”. What might Sam notice?");
  expect(last().perspective_used).toBe("observer");
  expect(last().game_supplied_content[0].counts_as_child_idea).toBe(false);
  click("Next clue");
  click("Next clue");
  click("Kinds of change");
  click("A visitor arrives");
  expect(last().strategy_taps).toEqual(["A visitor arrives"]);
  expect(last().raw_ideas).toEqual([]);
  type("bus");
  click("Add idea");
  click(done);
  click("Finish without choosing");
  expect(last().stage).toBe("CHILD_COMPLETE");
});
it("T50: keyboard enters a description, help and early exit without a pointer", async () => {
  const user = userEvent.setup();
  const { last, stop } = setup();
  const press = async (name: RegExp) => {
    const target = screen.getByRole("button", { name });
    for (let i = 0; i < 40 && document.activeElement !== target; i++) await user.tab();
    expect(document.activeElement).toBe(target);
    await user.keyboard("{Enter}");
  };
  await press(/^Idea Basket/);
  await press(/^Description/);
  await press(/^Draw a topic/);
  await press(/^Some$/);
  await press(/^I need information first/);
  expect(last().actions).toEqual(["information_needed"]);
  await press(/^Stop$/);
  expect(stop).toHaveBeenCalledOnce();
});
it("T55 T61: child copy, labels and fallbacks do not press for rewards or grade the player", () => {
  const { container } = setup();
  const scan = () => {
    const labels = Array.from(container.querySelectorAll("[aria-label]")).map((e) =>
      e.getAttribute("aria-label"),
    );
    expect(pressureWords.test([container.textContent, ...labels].join(" "))).toBe(false);
  };
  scan();
  click(/Story Portal/);
  scan();
  click("Draw a topic");
  scan();
  click("Some");
  scan();
  click("Skip character");
  scan();
  click("Help");
  scan();
  click(done);
  scan();
});
it("T38: explicit timing subtracts pauses and leaves choice missing if never made", () => {
  vi.useFakeTimers();
  const r = newRound(
    { ...game, settings: { ...defaultSettings, timing_enabled: true } },
    prompts[0],
    "idea_basket",
  );
  const { last } = setup({ settings: { ...defaultSettings, timing_enabled: true } }, r);
  click("Lots");
  vi.advanceTimersByTime(2500);
  click("Pause");
  vi.advanceTimersByTime(20_000);
  click("Resume");
  type("boat");
  click("Add idea");
  expect(last().timing.first_idea_latency_ms).toBe(2500);
  click(done);
  vi.advanceTimersByTime(500);
  click("Finish without choosing");
  expect(last().selection.choice_latency_ms).toBeNull();
});

it("T31 T35: New Adventure excludes every seen topic and starts one step down; help still works", () => {
  const reserved = prompts.filter((p) => p.genre === "story" && p.training_or_probe === "transfer_probe");
  const { last, unmount } = setup({
    settings: { ...defaultSettings, transfer_enabled: true, transfer_lower: true },
    seen: reserved.slice(1).map((p) => p.prompt_id),
  });
  click("New Adventure");
  start();
  expect(last().initial_cue_level).toBe(2);
  expect(last().prompt_id).toBe(reserved[0].prompt_id);
  expect(last().transfer_metrics?.attempted).toBeNull();
  expect(last().transfer_metrics?.completed_without_adult_content_help).toBeNull();
  expect(last().cue_history[0].text).toBe("PERSON");
  click("Need a clue");
  expect(last().highest_support_used).toBe(3);
  click("Skip");
  click("A different topic");
  expect(screen.queryByText("Draw a topic")).toBeNull();
  click("Change path");
  start();
  expect(last().training_or_probe).toBe("training");
  unmount();
});
it.each([0, 1, 2, 3] as const)(
  "initial support %i still allows explicit help, with no leaked numeric labels",
  (level) => {
    const { last, container } = setup({ support: { "story:idea_basket": level } });
    start();
    expect(last().cue_history[0]?.cue_level ?? 0).toBe(level);
    expect(last().assistance.child_requested_hint_count).toBe(0);
    expect(container.textContent).not.toMatch(/level \d|master|advanced/i);
    click("Help");
    expect(last().cue_history.at(-1)?.cue_level).toBe(3);
    expect(last().assistance.child_requested_hint_count).toBe(1);
  },
);

function localEngine(available = "available") {
  const start = vi.fn();
  const abort = vi.fn();
  class Engine {
    static available = vi.fn(async () => available);
    lang = "";
    get processLocally() {
      return this.local;
    }
    set processLocally(enabled: boolean) {
      this.local = enabled;
    }
    private local = false;
    start = start;
    abort = abort;
    onresult: ((event: unknown) => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() {
      sessions.push(this);
    }
  }
  const sessions: Engine[] = [];
  vi.stubGlobal("SpeechRecognition", Engine);
  return { Engine, sessions, start, abort };
}
afterEach(() => vi.unstubAllGlobals());
it("no speech route on unsupported platforms", () => {
  setup();
  start();
  expect(screen.queryByText("Speak on this device")).toBeNull();
});
it("no speech session when local language is missing, including if a download is possible", async () => {
  const engine = localEngine("downloadable");
  setup();
  start();
  click("Speak on this device");
  await screen.findByText(/Try typing/);
  expect(engine.start).not.toHaveBeenCalled();
});
it("no keystroke or transcript sent before confirmation, keeps raw and corrected speech distinct", async () => {
  const engine = localEngine();
  const { last } = setup();
  start();
  expect(engine.Engine.available).not.toHaveBeenCalled();
  await userEvent.click(screen.getByText("Speak on this device"));
  const session = engine.sessions[0];
  expect(session.processLocally).toBe(true);
  expect(session.lang).toBe("en-GB");
  expect(engine.start).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText("Help"));
  session.onresult?.({ results: [{ isFinal: true, 0: { transcript: "love bead" } }] });
  await screen.findByText("Confirm spoken words");
  expect(last().raw_ideas).toEqual([]);
  type("lovebird");
  click("Confirm spoken words");
  expect(last().raw_ideas.map((i) => i.provenance)).toEqual([
    "speech_recognition_raw",
    "parent_transcription_correction",
    "child",
  ]);
  expect(last().input_mode).toBe("on_device_speech");
  expect(last().raw_idea_count).toBe(1);
  click(done);
  click("Surprise me");
  expect(last().selection.selected_idea_ids).toEqual([last().raw_ideas[2].idea_id]);
});
it("speech cancellation, Stop and denial do not retain audio or submit text", async () => {
  const engine = localEngine();
  const { last, unmount, stop } = setup();
  start();
  const speak = () => userEvent.click(screen.getByText("Speak on this device"));
  await speak();
  click("Cancel listening");
  expect(engine.abort).toHaveBeenCalledOnce();
  await speak();
  engine.sessions[1].onerror?.();
  await screen.findByText(/Try typing/);
  expect(last().raw_ideas).toEqual([]);
  unmount();
  const next = setup();
  start();
  await speak();
  click("Stop");
  expect(stop).not.toHaveBeenCalled();
  expect(next.stop).toHaveBeenCalledOnce();
  expect(engine.abort).toHaveBeenCalledTimes(3);
  expect(next.last().raw_ideas).toEqual([]);
});

it("T06, T54: paper is optional. Declining and stopping in quiet mode are both immediate", () => {
  const settings = { ...defaultSettings, paper_enabled: true };
  const first = setup({ settings });
  start();
  click(done);
  click("Finish without choosing");
  click("No, thanks");
  expect(first.last().paper_invited).toBe(false);
  expect(first.last().optional_offline_writing.attempted).toBeNull();
  expect(first.finish).toHaveBeenCalledOnce();
  first.unmount();
  const second = setup({ settings });
  start();
  click(done);
  click("Finish without choosing");
  click("Yes, quiet time");
  click("Stop");
  expect(second.stop).toHaveBeenCalledOnce();
  expect(second.finish).not.toHaveBeenCalled();
  expect(second.last().stage).toBe("STOPPED");
});

it("T06: reopens a saved clue, keeping existing IDs and local drafts across breaks", () => {
  const original = setup();
  start();
  type("bird");
  click("Add idea");
  click("Need a clue");
  const previous = original.last();
  original.unmount();
  const resumed = setup({}, previous);
  type("tree");
  click("Pause");
  click("Help");
  click("Resume");
  click("Add another idea");
  expect(resumed.last().round_id).toBe(previous.round_id);
  expect(resumed.last().raw_ideas[0]).toEqual(previous.raw_ideas[0]);
  expect(resumed.last().raw_ideas[1].text).toBe("tree");
  click(done);
  click("Keep them all");
  type("up", /What could happen next/);
  click("Pause");
  click("Resume");
  click("Add and finish");
  expect(resumed.last().stretch).toBe("up");
});

it("T38: timing remains off through breaks, choices and a long idle period", () => {
  vi.useFakeTimers();
  const { last, saves } = setup();
  start();
  type("bird");
  click("Add idea");
  click("Pause");
  vi.advanceTimersByTime(3600_000);
  click("Resume");
  click(done);
  vi.advanceTimersByTime(3600_000);
  click("Surprise me");
  click("Finish without stretching");
  for (const r of saves) {
    expect(r.timing).toMatchObject({
      enabled: false,
      pause_intervals: [],
      round_started_at: null,
      round_finished_at: null,
      first_idea_latency_ms: null,
    });
    expect(r.selection).toMatchObject({
      choice_latency_ms: null,
      choice_latency_valid: null,
      timing_recorded: false,
    });
  }
  expect(last().stage).toBe("CHILD_COMPLETE");
});
