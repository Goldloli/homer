/**
 * This module provides a single-timer solution for managing automatic data updates
 * across all service components in Homer. Instead of each service component creating
 * its own setInterval timer, all components register with this centralized scheduler.
 *
 */

const TICK_INTERVAL_MS = 1000; // 1 second tick resolution
const MIN_INTERVAL_MS = TICK_INTERVAL_MS; // Minimum allowed update interval
const LOG_DELAY_MS = 1000;

class UpdateScheduler {
  constructor() {
    this.registeredComponents = new Map();
    this.globalTimer = null;
    this.tickCount = 0;
    this.logs = [];
    this.logTimer = null;
    this.hiddenAt = null;
  }

  register(component, intervalMs, updateMethod, refreshOnVisible = false) {
    if (!component || !updateMethod || (intervalMs <= 0 && !refreshOnVisible)) {
      console.warn("UpdateScheduler: Invalid registration parameters");
      return;
    }

    if (intervalMs > 0 && intervalMs < MIN_INTERVAL_MS) {
      console.warn(
        `UpdateScheduler: Interval ${intervalMs}ms is below minimum. Adjusting to ${MIN_INTERVAL_MS}ms`,
      );
      intervalMs = MIN_INTERVAL_MS;
    }

    const intervalSeconds = Math.floor(intervalMs / 1000);
    const componentId = this.generateComponentId(component);

    if (!componentId) {
      console.error(`UpdateScheduler: invalid component id`);
      return;
    }

    this.registeredComponents.set(componentId, {
      component,
      interval: intervalSeconds,
      method: updateMethod,
      refreshOnVisible,
      lastUpdate: this.tickCount,
    });

    if (
      intervalSeconds > 0 &&
      (typeof document === "undefined" || !document.hidden)
    ) {
      this.startGlobalTimer();
    } else if (!this.hasScheduledUpdates()) {
      this.stopGlobalTimer();
    }
    this.log(
      `Registered ${this.describe(component)} with ${intervalSeconds}s interval`,
    );
  }

  unregister(component) {
    const componentId = this.generateComponentId(component);
    const removed = this.registeredComponents.delete(componentId);

    if (removed) {
      this.log(`Unregistered ${this.describe(component)}`);
    }

    if (!this.hasScheduledUpdates()) {
      this.stopGlobalTimer();
    }
  }

  hasScheduledUpdates() {
    return [...this.registeredComponents.values()].some(
      (config) => config.interval > 0,
    );
  }

  describe(component) {
    const type = component.$options?.name ?? "component";
    const name = component.item?.name;
    return name && name !== type ? `${type} "${name}"` : type;
  }

  log(line) {
    this.logs.push(line);
    clearTimeout(this.logTimer);
    this.logTimer = setTimeout(() => this.flushLogs(), LOG_DELAY_MS);
  }

  flushLogs() {
    const lines = this.logs.splice(0);
    if (lines.length === 1) {
      console.log(`UpdateScheduler: ${lines[0]}`);
      return;
    }
    console.groupCollapsed(`UpdateScheduler: ${lines.length} changes`);
    lines.forEach((line) => console.log(line));
    console.groupEnd();
  }

  generateComponentId(component) {
    // Use component's unique identifier or Vue instance uid
    return component._uid || component.$.uid;
  }

  startGlobalTimer() {
    if (!this.globalTimer) {
      this.globalTimer = setInterval(() => {
        this.tickCount++;
        this.processUpdates();
      }, TICK_INTERVAL_MS);

      console.log("UpdateScheduler: Global timer started");
    }
  }

  stopGlobalTimer() {
    if (this.globalTimer) {
      clearInterval(this.globalTimer);
      this.globalTimer = null;
      console.log("UpdateScheduler: Global timer stopped");
    }
  }

  pause() {
    this.hiddenAt = Date.now();
    this.stopGlobalTimer();
  }

  resume() {
    if (this.hiddenAt !== null) {
      this.tickCount += Math.floor(
        (Date.now() - this.hiddenAt) / TICK_INTERVAL_MS,
      );
      this.hiddenAt = null;
    }
    if (this.registeredComponents.size > 0) {
      const updated = this.processUpdates();
      for (const [, config] of this.registeredComponents) {
        if (config.refreshOnVisible && !updated.has(config)) {
          this.update(config);
        }
      }
      if (this.hasScheduledUpdates()) {
        this.startGlobalTimer();
      }
    }
  }

  processUpdates() {
    const updated = new Set();
    for (const [, config] of this.registeredComponents) {
      if (
        config.interval > 0 &&
        this.tickCount - config.lastUpdate >= config.interval
      ) {
        updated.add(config);
        this.update(config);
      }
    }
    return updated;
  }

  update(config) {
    try {
      config.method.call(config.component);
      config.lastUpdate = this.tickCount;
    } catch (error) {
      console.error("UpdateScheduler: Error during component update:", error);
    }
  }
}

// Create and export global singleton instance
const updateScheduler = new UpdateScheduler();

// Pause updates when tab is hidden (power saving)
if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      updateScheduler.pause();
    } else {
      updateScheduler.resume();
    }
  });
}

export default updateScheduler;
