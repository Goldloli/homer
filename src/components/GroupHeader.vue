<template>
  <h2 :class="group.class">
    <i v-if="group.icon" :class="['fa-fw', group.icon]"></i>
    <div v-else-if="group.logo" class="group-logo">
      <figure class="image is-48x48">
        <Logo :src="group.logo" :alt="`${group.name} logo`" />
      </figure>
    </div>
    {{ group.name }}
  </h2>
</template>

<script>
import Logo from "./Logo.vue";

export default {
  name: "GroupHeader",
  components: {
    Logo,
  },
  props: {
    group: {
      type: Object,
      required: true,
    },
  },
};
</script>
