import { afterEach, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";
import SearchInput from "@/components/SearchInput.vue";

afterEach(() => window.history.replaceState(null, "", "/"));

const open = async (url) => {
  window.history.replaceState(null, "", url);
  const wrapper = mount(SearchInput, { attachTo: document.body });
  await nextTick();
  return wrapper;
};

const input = (wrapper) => wrapper.find("input").element;

describe("SearchInput", () => {
  it("searches for ?search=term and focuses the search bar", async () => {
    const wrapper = await open("/?search=Git");

    expect(input(wrapper).value).toBe("Git");
    expect(document.activeElement).toBe(input(wrapper));
    expect(wrapper.emitted("input")).toEqual([["git"]]);
  });

  it.each(["/?search", "/?search="])(
    "focuses the search bar for %s without searching",
    async (url) => {
      const wrapper = await open(url);

      expect(input(wrapper).value).toBe("");
      expect(document.activeElement).toBe(input(wrapper));
      expect(wrapper.emitted("input")).toBeUndefined();
    },
  );

  it("leaves the focus alone without ?search", async () => {
    const wrapper = await open("/");

    expect(document.activeElement).not.toBe(input(wrapper));
    expect(wrapper.emitted("input")).toBeUndefined();
  });
});
