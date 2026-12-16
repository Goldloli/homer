<template>
  <div
    v-if="offline"
    class="offline-message mb-4"
    role="alert"
    aria-live="polite"
  >
    <i class="fa-solid fa-triangle-exclamation"></i>
    <h1>
      Network unreachable
      <button
        aria-label="Retry connection check"
        class="retry-button"
        @click="checkOffline"
      >
        <i class="fas fa-redo-alt"></i>
      </button>
    </h1>
    <p>
      <a
        href="https://github.com/homer-dashboard/homer/blob/main/docs/configuration.md#connectivity-checks"
        >More information →</a
      >
    </p>
  </div>
</template>

<script>
import updateScheduler from "@/utils/updateScheduler.js";

export default {
  name: "ConnectivityChecker",
  data: function () {
    return {
      offline: false,
      checks: 0,
    };
  },
  watch: {
    offline: {
      immediate: true,
      handler: function (offline) {
        updateScheduler.register(
          this,
          offline ? 10000 : 60000,
          this.checkOffline,
        );
      },
    },
  },
  created: function () {
    const url = new URL(window.location);
    if (/^\d+$/.test(url.searchParams.get("t"))) {
      url.searchParams.delete("t");
      window.history.replaceState({}, document.title, url.href);
    }
    this.checkOffline();

    document.addEventListener(
      "visibilitychange",
      this.handleVisibilityChange,
      false,
    );
    window.addEventListener("online", this.checkOffline, false);
    window.addEventListener("offline", this.checkOffline, false);
  },
  beforeUnmount: function () {
    updateScheduler.unregister(this);
    document.removeEventListener(
      "visibilitychange",
      this.handleVisibilityChange,
    );
    window.removeEventListener("online", this.checkOffline);
    window.removeEventListener("offline", this.checkOffline);
  },
  methods: {
    handleVisibilityChange: function () {
      if (document.visibilityState === "visible") {
        this.checkOffline();
      }
    },
    checkOffline: function () {
      const check = ++this.checks;

      // Global online check
      if (!navigator.onLine) {
        this.offline = true;
        this.$emit("network-status-update", true);
        return;
      }

      // Check if the current URL is reachable
      let that = this;

      const aliveCheckUrl = new URL(window.location);
      aliveCheckUrl.searchParams.set("t", new Date().valueOf());

      const controller = new AbortController();
      setTimeout(() => controller.abort(), 10000);

      return fetch(aliveCheckUrl, {
        method: "HEAD",
        cache: "no-store",
        redirect: "manual",
        signal: controller.signal,
      })
        .then(function (response) {
          if (check !== that.checks) {
            return;
          }
          // opaqueredirect means request has been redirected, to auth provider probably
          if (
            (response.type === "opaqueredirect" && !response.ok) ||
            [401, 403].indexOf(response.status) != -1
          ) {
            window.location.href = aliveCheckUrl;
          }
          that.offline = !response.ok;
        })
        .catch(function () {
          if (check === that.checks) {
            that.offline = true;
          }
        })
        .finally(function () {
          if (check === that.checks) {
            that.$emit("network-status-update", that.offline);
          }
        });
    },
  },
};
</script>
