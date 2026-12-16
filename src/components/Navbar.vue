<template>
  <div v-cloak class="container-fluid">
    <nav class="navbar" role="navigation" aria-label="main navigation">
      <div class="container">
        <div v-if="hasLinks" class="navbar-brand is-hidden-desktop">
          <a
            role="button"
            aria-label="menu"
            :aria-expanded="showMenu"
            class="navbar-item"
            @click="$emit('navbar-toggle')"
          >
            <i
              :class="[
                'fas',
                'fa-fw',
                showMenu ? 'fa-angle-up' : 'fa-ellipsis-vertical',
              ]"
            ></i>
          </a>
        </div>
        <div class="navbar-menu" :class="{ 'is-active': showMenu }">
          <div class="navbar-start">
            <a
              v-for="(link, key) in links"
              :key="key"
              class="navbar-item"
              rel="noreferrer"
              :href="link.url"
              :target="link.target"
            >
              <i v-if="link.icon" :class="['fa-fw', link.icon]"></i>
              {{ link.name }}
            </a>
          </div>
          <div class="navbar-end">
            <slot></slot>
          </div>
        </div>
      </div>
    </nav>
  </div>
</template>

<script>
export default {
  name: "Navbar",
  props: {
    open: {
      type: Boolean,
      default: false,
    },
    links: [Array, Boolean],
  },
  emits: ["navbar-toggle"],
  computed: {
    hasLinks: function () {
      return Boolean(this.links?.length);
    },
    showMenu: function () {
      return this.open && this.hasLinks && this.isSmallScreen();
    },
  },
  methods: {
    isSmallScreen: function () {
      return window.matchMedia("screen and (max-width: 1023px)").matches;
    },
  },
};
</script>

<style lang="scss" scoped>
@media (min-width: 1024px) {
  .navbar-start i.fa-fw {
    width: 0.8em;
  }
}
</style>
