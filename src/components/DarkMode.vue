<template>
  <a aria-label="Toggle dark mode" class="navbar-item" @click="toggleTheme()">
    <i
      :class="`${faClasses[mode]}`"
      class="fa-fw"
      :title="`${titles[mode]}`"
    ></i>
  </a>
</template>

<script>
export default {
  name: "Darkmode",
  props: {
    defaultValue: String,
  },
  emits: ["updated"],
  data: function () {
    return {
      isDark: null,
      faClasses: null,
      titles: null,
      mode: null,
    };
  },
  watch: {
    defaultValue: function () {
      if (!("overrideDark" in localStorage)) {
        this.mode = this.defaultMode();
        this.isDark = this.getIsDark();
        this.$emit("updated", this.isDark);
      }
    },
  },
  created: function () {
    this.faClasses = ["fas fa-adjust", "fas fa-circle", "far fa-circle"];
    this.titles = ["Auto-switch", "Light theme", "Dark theme"];
    this.mode = 0;
    if ("overrideDark" in localStorage) {
      // Light theme is 1 and Dark theme is 2
      this.mode = JSON.parse(localStorage.overrideDark) ? 2 : 1;
    } else {
      this.mode = this.defaultMode();
    }
    this.isDark = this.getIsDark();
    this.$emit("updated", this.isDark);
    this.watchIsDark();
  },
  methods: {
    defaultMode: function () {
      switch (this.defaultValue) {
        case "light":
          return 1;
        case "dark":
          return 2;
        default:
          return 0;
      }
    },
    toggleTheme: function () {
      this.mode = (this.mode + 1) % 3;
      if (this.mode === 0 || this.mode === this.defaultMode()) {
        localStorage.removeItem("overrideDark");
      } else {
        localStorage.overrideDark = this.mode === 2;
      }

      this.isDark = this.getIsDark();
      this.$emit("updated", this.isDark);
    },

    getIsDark: function () {
      const values = [
        matchMedia("(prefers-color-scheme: dark)").matches,
        false,
        true,
      ];
      return values[this.mode];
    },

    watchIsDark: function () {
      matchMedia("(prefers-color-scheme: dark)").addEventListener(
        "change",
        () => {
          this.isDark = this.getIsDark();
          this.$emit("updated", this.isDark);
        },
      );
    },
  },
};
</script>
