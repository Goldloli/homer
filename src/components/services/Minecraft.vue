<template>
  <Generic :item="displayItem" :subtitle="subtitle" :status="status" />
</template>

<script>
import service from "@/mixins/service.js";

const MCSRVSTAT_API = "https://api.mcsrvstat.us/3";

// card-contract: off fetch -- a third-party public API, which rejects the proxy credentials and headers
export default {
  name: "Minecraft",
  mixins: [service],
  data: () => ({
    server: null,
    serverError: null,
  }),
  computed: {
    online() {
      return !this.serverError && this.server?.online === true;
    },
    displayItem() {
      const icon =
        this.item.useServerIcon !== false && this.online && this.server.icon;
      return icon ? { ...this.item, logo: icon } : this.item;
    },
    subtitle() {
      if (!this.online) {
        return null;
      }
      const { software, version, players } = this.server;
      return [
        `${players?.online ?? 0}/${players?.max ?? 0} players`,
        software,
        version,
      ]
        .filter(Boolean)
        .join(" | ");
    },
    status() {
      if (this.serverError !== false) {
        return this.reachabilityStatus();
      }
      return this.online
        ? { state: "online", label: "online" }
        : { state: "offline", label: "offline" };
    },
  },
  methods: {
    fetchData() {
      if (!this.requireConfig("host")) {
        return;
      }
      const api = this.item.endpoint ? this.endpoint : MCSRVSTAT_API;
      return this.load(
        fetch(`${api}/${this.item.host}`)
          .then((response) => {
            if (!response.ok) {
              throw new Error(
                `Failed to fetch resource: (${response.status} error)`,
              );
            }
            return response.json();
          })
          .then((server) => {
            this.server = server;
          }),
      );
    },
  },
};
</script>
