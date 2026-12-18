import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import Logo from "@/components/Logo.vue";

const logo = { light: "light.png", dark: "dark.png" };

describe("Logo", () => {
  it("shows a plain logo", () => {
    const wrapper = mount(Logo, { props: { src: "logo.png", alt: "A logo" } });

    expect(wrapper.attributes()).toMatchObject({
      src: "logo.png",
      alt: "A logo",
    });
  });

  it("follows the theme", async () => {
    const dark = ref(false);
    const wrapper = mount(Logo, {
      props: { src: logo, alt: "A logo" },
      global: { provide: { isDark: () => dark.value } },
    });
    expect(wrapper.attributes("src")).toBe("light.png");

    dark.value = true;
    await nextTick();
    expect(wrapper.attributes("src")).toBe("dark.png");
  });

  it("shows the light logo when nothing provides the theme", () => {
    const wrapper = mount(Logo, { props: { src: logo, alt: "A logo" } });

    expect(wrapper.attributes("src")).toBe("light.png");
  });

  it("renders nothing for an object without a variant", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const wrapper = mount(Logo, { props: { src: {}, alt: "A logo" } });

    expect(wrapper.find("img").exists()).toBe(false);
  });
});
