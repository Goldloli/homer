import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let scheduler;
let hidden;

const component = (uid) => ({ $: { uid } });

const setHidden = (value) => {
  hidden = value;
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(async () => {
  hidden = false;
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
  vi.useFakeTimers({
    toFake: [
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
      "Date",
    ],
  });
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "groupCollapsed").mockImplementation(() => {});
  vi.spyOn(console, "groupEnd").mockImplementation(() => {});
  vi.resetModules();
  scheduler = (await import("@/utils/updateScheduler.js")).default;
});

afterEach(() => {
  scheduler.registeredComponents.clear();
  scheduler.stopGlobalTimer();
  vi.useRealTimers();
  delete document.hidden;
});

describe("updateScheduler", () => {
  it("waits a full interval before the first update", () => {
    const update = vi.fn();
    scheduler.register(component(1), 3000, update);

    vi.advanceTimersByTime(2000);
    expect(update).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(3000);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("does not update a late component early", () => {
    scheduler.register(component(1), 1000, vi.fn());
    vi.advanceTimersByTime(5000);

    const update = vi.fn();
    scheduler.register(component(2), 3000, update);

    vi.advanceTimersByTime(2000);
    expect(update).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("calls the update on its component", () => {
    const card = component(1);
    const update = vi.fn();
    scheduler.register(card, 1000, update);

    vi.advanceTimersByTime(1000);
    expect(update.mock.contexts[0]).toBe(card);
  });

  it("does not start while the tab is hidden", () => {
    setHidden(true);
    const update = vi.fn();
    scheduler.register(component(1), 2000, update);

    vi.advanceTimersByTime(5000);
    expect(update).not.toHaveBeenCalled();

    setHidden(false);
    expect(update).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    expect(update).toHaveBeenCalledTimes(2);
  });

  it("pauses while the tab is hidden", () => {
    const update = vi.fn();
    scheduler.register(component(1), 1000, update);
    vi.advanceTimersByTime(1000);

    setHidden(true);
    vi.advanceTimersByTime(5000);
    expect(update).toHaveBeenCalledTimes(1);

    setHidden(false);
    expect(update).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalledTimes(3);
  });

  it("on return, updates what is due and keeps the schedule of the rest", () => {
    const due = vi.fn();
    const later = vi.fn();
    scheduler.register(component(1), 10000, due);
    scheduler.register(component(2), 30000, later);
    vi.advanceTimersByTime(5000);

    setHidden(true);
    vi.advanceTimersByTime(15000);
    setHidden(false);
    expect(due).toHaveBeenCalledTimes(1);
    expect(later).not.toHaveBeenCalled();

    vi.advanceTimersByTime(9000);
    expect(later).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(later).toHaveBeenCalledTimes(1);
  });

  it("updates nothing extra when the tab is only hidden briefly", () => {
    const update = vi.fn();
    scheduler.register(component(1), 3000, update);
    vi.advanceTimersByTime(1000);

    setHidden(true);
    vi.advanceTimersByTime(500);
    setHidden(false);
    expect(update).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2000);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it("checks connectivity on return without forcing or duplicating cards", () => {
    const card = vi.fn();
    const connectivity = vi.fn();
    scheduler.register(component(1), 30000, card);
    scheduler.register(component(2), 30000, connectivity, true);

    setHidden(true);
    vi.advanceTimersByTime(500);
    setHidden(false);
    expect(card).not.toHaveBeenCalled();
    expect(connectivity).toHaveBeenCalledTimes(1);

    setHidden(true);
    vi.advanceTimersByTime(30000);
    setHidden(false);
    expect(card).toHaveBeenCalledTimes(1);
    expect(connectivity).toHaveBeenCalledTimes(2);
  });

  it("supports visibility-only connectivity checks", () => {
    const update = vi.fn();
    scheduler.register(component(1), 0, update, true);
    expect(scheduler.globalTimer).toBe(null);

    vi.advanceTimersByTime(5000);
    expect(update).not.toHaveBeenCalled();
    setHidden(true);
    setHidden(false);
    expect(update).toHaveBeenCalledTimes(1);
    expect(scheduler.globalTimer).toBe(null);
  });

  it("stops the timer when the last component leaves", () => {
    const first = component(1);
    const second = component(2);
    scheduler.register(first, 1000, vi.fn());
    scheduler.register(second, 1000, vi.fn());

    scheduler.unregister(first);
    expect(scheduler.globalTimer).not.toBe(null);

    scheduler.unregister(second);
    expect(scheduler.globalTimer).toBe(null);
  });

  it("names what it registers and unregisters", () => {
    const named = (uid, type, name) => ({
      ...component(uid),
      $options: { name: type },
      item: name && { name },
    });
    const checker = named(3, "ConnectivityChecker");
    scheduler.register(named(1, "Ping", "Router"), 30000, vi.fn());
    scheduler.register(named(2, "Ping", "Ping"), 30000, vi.fn());
    scheduler.register(checker, 60000, vi.fn());
    vi.advanceTimersByTime(500);
    scheduler.register(component(4), 5000, vi.fn());
    scheduler.unregister(checker);
    vi.advanceTimersByTime(500);
    expect(console.groupCollapsed).not.toHaveBeenCalled();

    vi.advanceTimersByTime(500);
    expect(console.groupCollapsed).toHaveBeenCalledWith(
      "UpdateScheduler: 5 changes",
    );
    expect(console.log.mock.calls.flat()).toEqual([
      "UpdateScheduler: Global timer started",
      'Registered Ping "Router" with 30s interval',
      "Registered Ping with 30s interval",
      "Registered ConnectivityChecker with 60s interval",
      "Registered component with 5s interval",
      "Unregistered ConnectivityChecker",
    ]);
    expect(console.groupEnd).toHaveBeenCalledTimes(1);
  });

  it("logs a lone change on one line, and the timer straight away", () => {
    scheduler.register(component(1), 1000, vi.fn());
    expect(console.log.mock.calls).toEqual([
      ["UpdateScheduler: Global timer started"],
    ]);

    vi.advanceTimersByTime(1000);
    setHidden(true);
    expect(console.log.mock.calls).toEqual([
      ["UpdateScheduler: Global timer started"],
      ["UpdateScheduler: Registered component with 1s interval"],
      ["UpdateScheduler: Global timer stopped"],
    ]);
    expect(console.groupCollapsed).not.toHaveBeenCalled();
  });

  it("raises an interval below one second to one second", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const update = vi.fn();
    scheduler.register(component(1), 200, update);

    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalledTimes(1);
    expect(console.warn).toHaveBeenCalled();
  });

  it("keeps updating the others when one update throws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const update = vi.fn();
    scheduler.register(component(1), 1000, () => {
      throw new Error("boom");
    });
    scheduler.register(component(2), 1000, update);

    vi.advanceTimersByTime(1000);
    expect(update).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalled();
  });

  it("rejects an invalid registration", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});

    scheduler.register(null, 1000, vi.fn());
    scheduler.register(component(1), 0, vi.fn());
    scheduler.register(component(1), 1000, undefined);

    expect(scheduler.registeredComponents.size).toBe(0);
    expect(scheduler.globalTimer).toBe(null);
  });
});
