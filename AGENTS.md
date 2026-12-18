# AGENTS Instructions

This file provides guidance to AI Agents when working with code in this repository.

## Development Commands

```bash
pnpm install      # Install dependencies (PNPM enforced via packageManager)
pnpm dev          # Start development server on http://localhost:5173
pnpm demo         # Start development server with every smart card on dummy-data (dummy-data/demo.yml)
pnpm build        # Build for production
pnpm preview      # Preview production build
pnpm lint         # Run ESLint with auto-fix
pnpm format       # Format every file with Prettier
pnpm test         # Run all tests: test:unit, then test:e2e
pnpm test:unit    # Run the unit and card tests (Vitest)
pnpm test:e2e     # Build, then check the demo pages in headless Chromium (downloaded on first run)
```

## Architecture Overview

Homer is a static Vue.js 3 PWA dashboard that loads configuration from YAML files. The architecture is service-oriented with dynamic component loading.

### Core Application Structure

- **Entry Point**: `src/main.js` mounts the Vue app
- **Root Component**: `src/App.vue` handles layout, configuration loading, and routing
- **Configuration System**: YAML-based with runtime merging of defaults (`src/assets/defaults.yml`) and user config (`/assets/config.yml`)
- **Service Components**: Specialized integrations in `src/components/services/` that extend a Generic component pattern

### Service Integration Pattern

All service components follow this architecture:

- Render a single `Generic.vue` as the template root and feed it the `subtitle`, `status` and `badges` props, using a slot (`icon`, `subtitle`, `aside`, `badges`) only for richer content. `Generic` owns the card layout and `pnpm lint` checks it; a card that must step outside declares `card-contract: off <groups> -- <reason>` in the file (see `docs/development.md`).
- Badge counts cap at `99+`. One reporting a total rather than things needing attention opts out with `cap: false`, or raises the ceiling with `cap: 500`.
- Use the `service.js` mixin (`src/mixins/service.js`) for common API functionality. It supplies the `item` prop, calls your `fetchData()` once on create, and owns error state through `load()` and `serverError`.
- Cards refresh on the `updateIntervalMs` schedule by default. One with nothing worth re-fetching declares `autoUpdate: false` and is never polled.
- Use a custom `fetch` method provided by the service mixin to seamlessly support proxy configuration, custom headers, and credentials.
- Keep display formatting out of the mixin. `capCount`, `displayCount`, `displayVersion`, `displayPercent`, `displayLatency`, `displayTemperature`, `displayRate`, `displaySize` and `displayDuration` are pure functions in `src/utils/format.js`, importable by anything, including components that are not cards. Anything needing `this` (the item config, the proxy, the lifecycle) belongs on the mixin instead.
- Never render HTML returned by an API with a bare `v-html`: pass it through `sanitizeHtml()` from `src/utils/sanitizeHtml.js` first.
- A setting with a value per theme (`{ light, dark }`) goes through `this.themeVariant(value, name)` from the `src/mixins/theme.js` mixin, which follows the theme `App` provides. `<Logo>` and `Generic` use it for logos, card backgrounds and quick link colours.
- Never call the native `fetch` in a service component unless you have a specific reason not to. See `OpenWeather` (third-party public API) or `Rtorrent` (XML-RPC on a separate host) for use case where the service fetch is not suitable. Such a card declares `card-contract: off fetch -- <reason>` and still wraps its request in `this.load()`.
- Pass the service's own headers (an API key, an `Authorization` header, ...) as the `init.headers` argument of `this.fetch(path, init, json)`. They layer over the user's `proxy.headers` and item `headers` rather than replacing them, so a card must never build its headers from `proxy` or `item.headers` itself. Names are compared case-insensitively, and the card value wins on conflict.

### Auto-Update Configuration

Services support automatic data refreshing using a centralized scheduler system with global and per-service configuration:

#### Global Configuration

`updateIntervalMs: 30000` - Set default interval for all services (30 seconds)

#### Service Configuration

- **Service-specific interval**: `updateIntervalMs: 10000` - Override global default
- **Disable per service**: `updateIntervalMs: false` (or `0`) - Disable for specific service
- **Use global default**: Omit `updateIntervalMs` to use global setting

The mixin still accepts `checkInterval`, `downloadInterval`, `rateInterval`, `torrentInterval` and `updateInterval`, logging a deprecation warning for each.

### Configuration & Routing

- **Multi-page Support**: Hash-based routing without Vue Router
- **Dynamic Config Loading**: External URLs supported via `externalConfig`
- **Theme System**: CSS layers architecture with three built-in themes in `src/assets/themes/`
- **Asset Management**: Static files served from `/assets/` with runtime configuration merging

### Build System Details

- **Vite 8**: Modern build tool with Vue plugin
- **PWA**: Auto-updating service worker via `vite-plugin-pwa`
- **SCSS**: Bulma framework with modular component styling
- **Docker**: Multi-stage build (Node.js → Alpine + Lighttpd)

### Mock Data Creation Pattern

When creating mock data for service components testing:

**Structure**: `dummy-data/[component-name]/[api-path]/[endpoint]`

**Steps**:

1. **Analyze component**: Read the Vue component file to identify API calls (look for `this.fetch()` calls)
2. **Check existing mock**: If mock directory exists, read existing files to check for missing fields
3. **Create/update structure**: `mkdir -p dummy-data/[lowercase-component-name]/` and mirror API endpoint paths
4. **Create/update JSON files**: Write realistic mock responses matching the expected data structure
5. **Verify fields**: Ensure all fields used in the component's computed properties and templates are included
6. **Update existing mocks**: If mock files exist but are missing fields, add the missing fields without removing existing data
7. **Add the card to the demo**: Add an entry to `dummy-data/demo.yml` and check it with `pnpm demo` and `pnpm test`

**Key Points**:

- Component directory name should be lowercase version of component name (e.g., `AdGuardHome.vue` → `adguardhome/`)
- Directory structure mirrors API endpoints exactly
- Files contain JSON responses (no file extension needed)
- An endpoint ending in `/`, or a path other mocks nest under, is a directory holding an `index.html` (e.g. `linkding/api/bookmarks/index.html`)
- An XML-RPC call is served from `<path>/<methodName>` (e.g. `rtorrent/RPC2/download_list`)
- `pnpm dev` and `pnpm demo` serve `dummy-data/` at `/dummy-data/`, on the same origin as the app
- Each component gets isolated directory to prevent API path conflicts
- When updating existing mocks, preserve existing data and only add missing fields required by the component
- Always read existing mock files first to understand current structure before making changes
- New cards go in `dummy-data/demo.yml` only: `public/assets/config-demo.yml.dist` is the public demo, a hand-picked showcase

**Example**: For `AdGuardHome.vue`:

- API calls: `/control/status`, `/control/stats`
- Mock files: `dummy-data/adguardhome/control/status`, `dummy-data/adguardhome/control/stats`

### Development Notes

- Use `pnpm demo` to see every smart card on dummy data
- Tests live in `tests/`, at the path of the file they cover (`src/utils/format.js` → `tests/utils/format.test.js`); `tests/setup.js` unmounts mounted components after each test, and `tests/components/services/cards.test.js` loads every card in `dummy-data/demo.yml` on its sample
- `tests/e2e/` checks the demo pages in a real browser, one file per page (`demo`, `features`, `minimal`) plus `connectivity` and `service-worker`, sharing `helpers.js`; an option added to a demo page gets a check in that page's file
- CI checks every pull request with ESLint (no warnings allowed), `prettier --check .` and `pnpm test`
- actionlint and zizmor audit the workflows
- CodeQL scans the code weekly and on every pull request
- Configuration changes require restart in development mode
- New service components should follow the Generic component slot pattern
- Themes use CSS custom properties for dynamic color switching
- The app has no backend dependencies and generates static files only
