import { describe, expect, it, vi } from "vitest";
import { h, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import theme from "@/mixins/theme.js";

const Probe = {
  mixins: [theme],
  props: { value: [String, Object], name: String },
  render() {
    return h("span", this.themeVariant(this.value, this.name));
  },
};

const both = { light: "#ffffff", dark: "#000000" };

function probe(value, dark = false, name = "Probe") {
  return mount(Probe, {
    props: { value, name },
    global: { provide: { isDark: () => dark } },
  }).text();
}

describe("theme mixin", () => {
  it("passes a plain value through", () => {
    expect(probe("red")).toBe("red");
    expect(probe(undefined)).toBe("");
  });

  it("picks the variant for the theme", () => {
    expect(probe(both)).toBe("#ffffff");
    expect(probe(both, true)).toBe("#000000");
  });

  it("uses the light variant when nothing provides the theme", () => {
    expect(mount(Probe, { props: { value: both } }).text()).toBe("#ffffff");
  });

  it("follows the theme that App provides", async () => {
    const dark = ref(false);
    const wrapper = mount(Probe, {
      props: { value: both },
      global: { provide: { isDark: () => dark.value } },
    });
    expect(wrapper.text()).toBe("#ffffff");

    dark.value = true;
    await nextTick();
    expect(wrapper.text()).toBe("#000000");
  });

  it("uses the only variant in both themes, and warns once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(probe({ light: "#fff" }, false, "Light")).toBe("#fff");
    expect(probe({ light: "#fff" }, true, "Light")).toBe("#fff");
    expect(probe({ dark: "#000" }, false, "Dark")).toBe("#000");

    expect(warn.mock.calls).toEqual([
      ['"Light" has no dark variant: using its light one in both themes.'],
      ['"Dark" has no light variant: using its dark one in both themes.'],
    ]);
  });

  it("returns nothing for an object without a variant, and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(probe({ lite: "#fff" }, false, "Typo")).toBe("");
    expect(warn).toHaveBeenCalledWith('"Typo" needs a light or dark variant.');
  });
});
