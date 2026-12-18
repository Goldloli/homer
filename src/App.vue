<template>
  <div
    v-if="config"
    id="app"
    :class="[
      `theme-${config.theme}`,
      `page-${currentPage}`,
      `fa-width-${config.defaults.iconWidth}`,
      isDark ? 'dark' : 'light',
      !config.footer ? 'no-footer' : '',
    ]"
  >
    <DynamicTheme v-if="config.colors" :themes="config.colors" />
    <div id="bighead">
      <section v-if="config.header" class="first-line">
        <div v-cloak class="container">
          <div class="logo">
            <a v-if="config.logo" href="#">
              <Logo :src="config.logo" alt="dashboard logo" />
            </a>
            <i v-if="config.icon" :class="config.icon"></i>
          </div>
          <div class="dashboard-title">
            <span class="headline">{{ config.subtitle }}</span>
            <h1>{{ config.title }}</h1>
          </div>
        </div>
      </section>

      <Navbar
        v-show="showNavbar"
        :open="showMenu"
        :links="config.links"
        @navbar-toggle="showMenu = !showMenu"
      >
        <DarkMode
          :default-value="config.defaults.colorTheme"
          @updated="isDark = $event"
        />

        <SettingToggle
          name="vlayout"
          icon="fa-list"
          icon-alt="fa-columns"
          :default-value="config.defaults.layout == 'columns'"
          @updated="vlayout = $event"
        />

        <SearchInput
          v-if="showNavbar"
          class="navbar-item"
          :hotkey="searchHotkey()"
          @input="filterServices($event)"
          @search-open="navigateToFirstService"
          @search-cancel="filterServices()"
        />
      </Navbar>
    </div>
    <section id="main-section" class="section">
      <div v-cloak class="container">
        <ConnectivityChecker
          v-if="connectivityCheck"
          ref="checker"
          :update-interval-ms="config.connectivityCheck.updateIntervalMs"
          @network-status-update="onNetworkStatus"
        />

        <GetStarted v-if="configurationNeeded" />

        <div :key="dashboardKey">
          <!-- Optional messages -->
          <Message :item="config.message" />

          <!-- Unified layout -->
          <div
            :class="[
              'columns',
              'is-multiline',
              { 'layout-vertical': vlayout && !filter },
            ]"
          >
            <ServiceGroup
              v-for="(group, groupIndex) in services"
              :key="`${currentPage}-${groupIndex}`"
              :group="group"
              :is-vertical="vlayout && !filter"
              :proxy="config.proxy"
              :columns="config.columns"
              :group-index="groupIndex"
            />
          </div>
        </div>
      </div>
    </section>

    <footer class="footer">
      <div class="container">
        <div
          v-if="config.footer"
          class="content has-text-centered"
          v-html="config.footer"
        ></div>
      </div>
    </footer>
  </div>
</template>

<script>
import { parse } from "yaml";
import merge from "lodash.merge";
import fetchOptions from "@/utils/fetchOptions.js";

import Navbar from "./components/Navbar.vue";
import GetStarted from "./components/GetStarted.vue";
import ConnectivityChecker from "./components/ConnectivityChecker.vue";
import ServiceGroup from "./components/ServiceGroup.vue";
import Message from "./components/Message.vue";
import SearchInput from "./components/SearchInput.vue";
import SettingToggle from "./components/SettingToggle.vue";
import DarkMode from "./components/DarkMode.vue";
import DynamicTheme from "./components/DynamicTheme.vue";
import Logo from "./components/Logo.vue";

import defaultConfig from "./assets/defaults.yml?raw";

export default {
  name: "App",
  components: {
    Navbar,
    GetStarted,
    ConnectivityChecker,
    ServiceGroup,
    Message,
    SearchInput,
    SettingToggle,
    DarkMode,
    DynamicTheme,
    Logo,
  },
  provide() {
    return {
      config: () => this.config,
      isDark: () => this.isDark,
    };
  },
  data: function () {
    return {
      loaded: false,
      currentPage: null,
      builds: 0,
      failed: false,
      dashboardKey: 0,
      configNotFound: false,
      config: null,
      services: null,
      offline: false,
      filter: "",
      vlayout: true,
      isDark: null,
      showMenu: false,
    };
  },
  computed: {
    configurationNeeded: function () {
      return (this.loaded && !this.services) || this.configNotFound;
    },
    showNavbar: function () {
      return this.config.navbar ?? Boolean(this.config.links);
    },
    connectivityCheck: function () {
      return (
        this.config.connectivityCheck?.enabled ??
        Boolean(this.config.connectivityCheck)
      );
    },
  },
  created: async function () {
    this.buildDashboard();
    window.onhashchange = this.buildDashboard;
    this.loaded = true;
    console.info(`Homer v${__APP_VERSION__}`);
  },
  beforeUnmount() {
    window.onhashchange = null;
  },
  methods: {
    searchHotkey() {
      if (this.config.hotkey && this.config.hotkey.search) {
        return this.config.hotkey.search;
      }
    },
    onNetworkStatus: function (offline) {
      const reconnected = this.offline && !offline;
      this.offline = offline;
      if (reconnected && this.failed) {
        this.buildDashboard();
      } else if (reconnected) {
        this.dashboardKey++;
      }
    },
    buildDashboard: async function () {
      this.showMenu = false;
      const build = ++this.builds;
      const page = window.location.hash.substring(1) || "default";
      const defaults = parse(defaultConfig);
      let config;
      let configNotFound = false;
      let failed = false;
      try {
        const configs = [await this.getConfig()];
        if (page !== "default") {
          configs.push(await this.getConfig(`assets/${page}.yml`));
        }
        configNotFound = configs.includes(null);
        config = Object.assign({}, ...configs, {
          defaults: Object.assign({}, ...configs.map((c) => c?.defaults)),
        });
      } catch (error) {
        console.log(error);
        failed = true;
        config = this.handleErrors("⚠️ Error loading configuration", error);
      }
      if (build !== this.builds) {
        return;
      }
      this.configNotFound = configNotFound;
      this.failed = failed;
      if (failed) {
        this.$refs.checker?.checkOffline();
      }
      this.currentPage = page;
      this.config = merge(defaults, config);
      this.services = this.config.services;

      document.title =
        this.config.documentTitle ||
        [this.config.title, this.config.subtitle].filter(Boolean).join(" | ");

      if (this.config.stylesheet) {
        let stylesheet = "";
        let addtionnal_styles = this.config.stylesheet;
        if (!Array.isArray(this.config.stylesheet)) {
          addtionnal_styles = [addtionnal_styles];
        }
        for (const file of addtionnal_styles) {
          stylesheet += `@import "${file}";`;
        }
        this.createStylesheet(stylesheet);
      }
    },
    getConfig: function (source = "assets/config.yml", chain = []) {
      const { url, ...item } =
        typeof source === "string" ? { url: source } : source;
      const address = new URL(url, window.location.href).href;
      if (chain.includes(address)) {
        throw Error(`externalConfig loops back to ${url}`);
      }
      const options = fetchOptions({ item, init: { cache: "no-cache" } });
      const request = fetch(url, options).catch((error) => {
        throw Error(`Couldn't reach ${url}`, { cause: error });
      });

      return request.then((response) => {
        if (!chain.length && (response.status == 404 || response.redirected)) {
          return null;
        }

        if (!response.ok) {
          throw Error(`HTTP ${response.status} for ${url}`);
        }

        const that = this;
        return response
          .text()
          .then((body) => {
            if (chain.length && /^\s*<[!a-z]/i.test(body)) {
              throw Error(
                `externalConfig ${url} returned a web page, likely a login page`,
              );
            }
            return parse(body, { merge: true, maxAliasCount: 1000 });
          })
          .then(function (config) {
            if (
              chain.length &&
              (typeof config !== "object" || Array.isArray(config))
            ) {
              throw Error(
                `externalConfig ${url} didn't return a configuration`,
              );
            }
            if (config?.externalConfig) {
              return that.getConfig(config.externalConfig, [...chain, address]);
            }
            return config ?? {};
          });
      });
    },
    matchesFilter: function (item) {
      const needle = this.filter?.toLowerCase();
      return (
        item.name.toLowerCase().includes(needle) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(needle)) ||
        (item.tag && item.tag.toLowerCase().includes(needle)) ||
        (item.keywords && item.keywords.toLowerCase().includes(needle))
      );
    },
    navigateToFirstService: function (target) {
      try {
        const service = this.services[0].items[0];
        window.open(service.url, target || service.target || "_self");
      } catch {
        console.warn("fail to open service");
      }
    },
    filterServices: function (filter) {
      this.filter = filter;

      if (!filter) {
        this.services = this.config.services;
        return;
      }

      const searchResultItems = [];
      for (const group of this.config.services) {
        if (group.items !== null) {
          for (const item of group.items) {
            if (this.matchesFilter(item)) {
              searchResultItems.push(item);
            }
          }
        }
      }

      this.services = [
        {
          name: filter,
          icon: "fas fa-search",
          items: searchResultItems,
        },
      ];
    },
    handleErrors: function (title, content) {
      return {
        message: {
          title: title,
          style: "is-danger",
          content: content,
        },
      };
    },
    createStylesheet: function (css) {
      let style = document.createElement("style");
      style.appendChild(document.createTextNode(css));
      document.head.appendChild(style);
    },
  },
};
</script>
