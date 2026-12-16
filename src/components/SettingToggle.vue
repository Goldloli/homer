<template>
  <a class="navbar-item" @click.prevent="toggleSetting()">
    <span><i :class="['fas', 'fa-fw', value ? icon : secondaryIcon]"></i></span>
    <slot></slot>
  </a>
</template>

<script>
export default {
  name: "SettingToggle",
  props: {
    name: String,
    icon: String,
    iconAlt: String,
    defaultValue: Boolean,
  },
  emits: ["updated"],
  data: function () {
    return {
      secondaryIcon: null,
      value: true,
    };
  },
  watch: {
    defaultValue: function (value) {
      if (!(this.name in localStorage)) {
        this.value = value;
        this.$emit("updated", value);
      }
    },
  },
  created: function () {
    this.secondaryIcon = this.iconAlt || this.icon;

    if (this.name in localStorage) {
      this.value = JSON.parse(localStorage[this.name]);
    } else {
      this.value = this.defaultValue;
    }

    this.$emit("updated", this.value);
  },
  methods: {
    toggleSetting: function () {
      this.value = !this.value;
      if (this.value === this.defaultValue) {
        localStorage.removeItem(this.name);
      } else {
        localStorage[this.name] = this.value;
      }
      this.$emit("updated", this.value);
    },
  },
};
</script>
