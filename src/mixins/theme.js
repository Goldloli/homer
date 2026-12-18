const warned = new Set();

function warnOnce(message) {
  if (!warned.has(message)) {
    warned.add(message);
    console.warn(message);
  }
}

export default {
  inject: {
    isDark: {
      default: () => () => false,
    },
  },
  methods: {
    themeVariant(value, name) {
      if (!value || typeof value !== "object") {
        return value;
      }

      const { light, dark } = value;
      if (!light && !dark) {
        warnOnce(`"${name}" needs a light or dark variant.`);
        return undefined;
      }
      if (!light || !dark) {
        const [given, missing] = light ? ["light", "dark"] : ["dark", "light"];
        warnOnce(
          `"${name}" has no ${missing} variant: using its ${given} one in both themes.`,
        );
      }
      return this.isDark() ? dark || light : light || dark;
    },
  },
};
