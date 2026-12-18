<template>
  <img v-if="url" :src="url" :alt="alt" />
</template>

<script>
import theme from "@/mixins/theme.js";

export default {
  name: "Logo",
  mixins: [theme],
  props: {
    src: {
      type: [String, Object],
      required: true,
    },
    alt: {
      type: String,
      required: true,
    },
  },
  computed: {
    url() {
      return this.themeVariant(this.src, this.alt);
    },
  },
};
</script>
