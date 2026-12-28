# AGENTS.md

Use ASCII hyphen-minus (U+002D, `-`) for minus signs in project files. Replace Unicode minus signs (U+2212) with ASCII hyphen-minus when editing.

Assume the current design and data format in code changes and explanations. Omit legacy compatibility, fallbacks, and migration paths unless the user explicitly requests them.

This file provides guidance to coding agents when working with code in this repository.

## Project Overview

**gui** is the React-based web frontend for the home-anthill IoT platform. It provides a dark-themed dashboard for managing homes, rooms, devices, and sensor features. Built with React 19, Mantine 9, Redux Toolkit (RTK Query), and React Router 7. Uses Nx as the monorepo/build tool and Vite as the bundler.

## Build & Development Commands

```bash
npm install         # Install dependencies
npm run start       # Lint + start dev server (Vite on :4200 with /api proxy)
npm run build       # Lint + dev build → dist/home-anthill/, then copies to ../api-server/public/
npm run build:prod  # Production build → dist/home-anthill/ only (no copy step)
npm run lint        # Run ESLint (flat config via nx lint)
npm run test        # Run vitest (watch mode)
npm run test:coverage # Run tests with coverage report (HTML in ./coverage)
npm run deps        # Upgrade Nx to latest

# Run a single test file:
npx vitest run src/path/to/file.test.tsx
# Run tests matching a name pattern:
npx vitest run -t "test name pattern"
```

**Dev server**: Runs on `http://localhost:4200`. The `proxy.config.json` forwards `/api/*` to `http://localhost:8082` (api-server). The dev proxy requires the backend to be running locally.

**Build output**: Both `npm run build` and `npm run build:prod` output to `dist/home-anthill/`. The `build` command then copies this to `../api-server/public/` for serving as static assets; `build:prod` skips the copy.

## Architecture

### Directory Structure

```
src/
├── app/
│   ├── devicedetail/         # Unified device detail page (settings + feature controls)
│   │   └── features/         # Feature sub-components: sensor.tsx, controller.tsx, online.tsx
│   ├── devices/              # Device list page + DeviceCard component
│   │   └── devicecard/
│   ├── homes/                # Homes list page
│   │   └── home/             # HomeAccordion component (accordion per home/room)
│   ├── login/                # Login page
│   ├── postlogin/            # Post-OAuth2 token extraction page
│   ├── profile/              # User profile page
│   ├── app.tsx               # App root — renders <RouterProvider>
│   ├── rootlayout.tsx        # Persistent authenticated layout (navbar + <Outlet>)
│   ├── rootlayout.module.scss
│   └── routes.tsx            # Centralized React Router route definitions
├── auth/                     # AuthContext, AuthLayout, ProtectedLayout, auth-utils (localStorage JWT)
├── hooks/                    # Custom hooks wrapping RTK Query (useHomes, useDevices, useRooms, useAuth, etc.)
├── mocks/                    # MSW handlers (handlers.ts, server.ts)
├── models/                   # TypeScript interfaces (Home, Device, Profile, Auth, Value, Online)
├── services/                 # RTK Query endpoint definitions (homes, devices, rooms, values, profile, online)
├── shared/                   # Shared UI components (navbar, ErrorBoundary, NotFound)
├── styles/                   # Global stylesheets (global.scss, _variables.scss)
├── theme/                    # Mantine theme config (theme.ts)
├── utils/                    # Pure utilities:
│   ├── dateUtils.ts          #   format Unix epoch ms / ISO date strings for display
│   ├── logger.ts             #   logError(message, err) — console.error + toast.error combined
│   └── preloadErrorHandler.ts #  one-time reload recovery for Vite preload/chunk failures
├── assets/                   # Static assets (logo.svg)
├── store.ts                  # Redux store + RTK Query setup
├── test-setup.ts             # Vitest + MSW lifecycle setup
├── test-utils.tsx            # Custom render() with MantineProvider + MemoryRouter
├── test-store.tsx            # makeTestStore() + renderHookWithStore() for RTK Query hook tests
└── test-fixtures.ts          # Mock data (mockHome, mockDevice, mockProfile, mockOnlineNow, etc.)
```

### Route Hierarchy

Routes are defined centrally in `src/app/routes.tsx` and rendered via `<RouterProvider>` in `app.tsx`.

```
AuthLayout (AuthProvider)
├── /login       → Login
├── /postlogin   → PostLogin
└── /            → ProtectedLayout → RootLayout (navbar shell)
    ├── / (index) → Devices
    ├── /devices  → Devices
    ├── /devices/:id → DeviceDetail   # unified: settings + feature controls
    ├── /homes    → Homes
    └── /profile  → Profile
```

**Key routing facts:**
- No `/main` prefix — protected routes are children of `/`
- `RootLayout` (`src/app/rootlayout.tsx`) is the persistent shell (navbar + Sonner Toaster + `<Outlet>`)
- Page routes use React Router `lazy` route modules with dynamic `import()` in `src/app/routes.tsx` so Vite can code-split pages and keep the initial bundle below the large-chunk warning threshold.
- The root route defines `errorElement: <RouteErrorBoundary />` so route-loader and lazy-import failures render the shared reload fallback instead of a blank page.
- Device settings and feature controls are merged into a single `DeviceDetail` page at `/devices/:id`; there is no separate features route
- Homes CRUD (add/edit/delete) and room management happen via modals inside the Homes page — no separate edit route

### State Management / API Pattern

All API calls use **RTK Query** via a single base API (`src/services/common.ts` → `commonApi`) with `injectEndpoints`. Each domain (`homes`, `devices`, `rooms`, `values`, `profile`, `online`) extends it in its own `services/*.ts` file.

**Key RTK Query details:**
- Base query adds the JWT `Authorization: Bearer <token>` header and implements automatic token refresh on 401
- On **401**: calls `POST /api/oauth/refresh` (browser sends the `refresh_token` HttpOnly cookie automatically), stores the new access token from the JSON response `{ token }`, then retries the original request. Concurrent 401s share a single in-flight refresh via a module-level serialized promise (`refreshPromise`). Call `_resetRefreshPromise()` (exported from `common.ts`) in test teardown to prevent cross-test leakage.
- On **403** or refresh failure: removes the access token from `localStorage` and redirects to `/`
- Cache TTL is 60 seconds (`keepUnusedDataFor: 60`)
- Tag-based cache invalidation: mutations specify `invalidatesTags` to refetch related data
- `transformResponse` hooks reshape API responses (e.g., `devices.ts` organizes devices by home and room)
- Per-item tagging is used in `devices.ts` and `values.ts`; `online.ts` uses per-device `{ type: 'Online', id }` tags

**Custom hooks in `src/hooks/`** combine multiple RTK Query hooks and expose a domain-specific interface (e.g., `useHomes` exposes `homes`, `addHome`, `deleteHome`, `updateHome`).

### Auth Flow

1. GitHub OAuth2 → redirect to `/postlogin` with access token in **URL fragment** (`#token=<jwt>`) → parsed via `new URLSearchParams(location.hash.slice(1)).get('token')` → stored in `localStorage` via `auth-utils.tsx`. The `refresh_token` HttpOnly cookie is set by the server and managed automatically by the browser.
2. `AuthProvider` (wraps entire app via `AuthLayout`) provides `login`/`logout`/`isLogged` via `AuthContext`
3. `ProtectedLayout` wraps authenticated routes — redirects to `/login` if `localStorage` has no token
4. When the access token expires the RTK Query base query transparently calls `POST /api/oauth/refresh`, stores the new token, and retries — no user interaction required. If refresh also fails the user is logged out.
5. Profile logout calls `POST /api/oauth/logout` with `credentials: 'include'` to clear the server-side refresh cookie, then clears the local access token and navigates to `/login`. On failure, the profile screen shows a retry message and retains credentials; local cleanup and navigation happen only after successful server logout.
6. `PostLogin` uses a `useRef<boolean>` guard to ensure the token extraction + `login()` call runs exactly once, even under React StrictMode double-invocation.

## Tech Stack & Code Style

- React 19, React Router 7, Redux Toolkit 2 (RTK Query)
- **Mantine 9** (`@mantine/core`, `@mantine/hooks`) — primary UI component library; orange primary color, dark theme only
- Tabler Icons (`@tabler/icons-react`) — icon library
- Sonner — toast notifications (rendered in `RootLayout`)
- React Hook Form 7
- Vite (via Nx 22), ESLint 9 (flat config), TypeScript 5.9
- **TypeScript strict mode enabled** — all code must be type-safe
- **Code formatting**: Prettier (single quotes) via ESLint; run `npm run lint` before committing

### Code Style Rules

- **Error reporting**: always use `logError(message, err)` from `src/utils/logger.ts` in catch blocks — it calls both `console.error` and `toast.error`. Use `toast.error` directly only for validation errors that have no associated exception.
- **Online feature rendering**: `src/app/devicedetail/features/online.tsx` must render the card when an online feature exists even if `/api/online/:id` fails or Redis has no state yet. Missing online data maps to neutral `Unknown`, not to a hidden card.
- **CSS module lookups**: never write `className={styles['foo'] ?? ''}`. CSS module keys are always defined when the SCSS file is properly imported; the `?? ''` fallback is dead code.
- **Interactive navigation elements**: use `<button type="button">` (not `<div role="link">`) for clickable elements that trigger `navigate()`. Buttons receive keyboard focus and fire `onClick` on Enter/Space natively.
- **One-shot effects**: when a `useEffect` must run exactly once (e.g., OAuth callback handling), add a `useRef<boolean>(false)` guard rather than using an empty dep array, so StrictMode double-invocation is handled correctly.
- **App update recovery**: keep React error-boundary and React Router error fallback UI centralized in `src/shared/errorboundary/ErrorFallback.tsx`. Asset/chunk load failures should use `isAssetLoadError()` for "Update needed" messaging, and `src/utils/preloadErrorHandler.ts` should remain a one-time per-tab reload guard for Vite `vite:preloadError` events.

## Common Development Patterns

**Adding a new page:**
1. Create `src/app/<pagename>/<pagename>.tsx` and a colocated `.module.scss`
2. Add the route to `src/app/routes.tsx` as a React Router `lazy` route using dynamic `import()` (wrap with `ProtectedLayout` if authenticated)
3. Create a custom hook in `src/hooks/` if the page needs data from multiple endpoints
4. Use native HTML and colocated SCSS for layout. Use Mantine controls with the dark theme from `src/theme/theme.ts`.

**Adding a new API endpoint:**
1. Create a TypeScript interface in `src/models/`
2. Create or extend `src/services/<domain>.ts` using `commonApi.injectEndpoints()`
3. Define queries/mutations with `builder.query()` / `builder.mutation()` and appropriate `invalidatesTags`
4. Export the auto-generated hook; optionally wrap in a custom hook in `src/hooks/`
5. Add a matching MSW handler to `src/mocks/handlers.ts`

**Theme:**
- Mantine theme is configured in `src/theme/theme.ts` (orange primary, custom dark palette, spacing/radius)
- Global styles are in `src/styles/global.scss` (imports Mantine CSS, custom scrollbar)
- No light theme support

### Styling and layout

- Follow the project's Prettier configuration. Use two-space indentation and put each JSX prop on its own line when the opening tag spans multiple lines.
- Keep component styles in a colocated `.module.scss`. Use descriptive kebab-case class names and apply them with `className={styles['class-name']}`.
- Nest SCSS selectors to match the rendered HTML hierarchy. Give portaled content its own wrapper and nest its styles under that wrapper.
- Use pixels (`px`) for fixed spacing and dimensions. Reuse shared colors and borders from `src/styles/_variables.scss`.
- Use native HTML elements and SCSS flexbox or grid for layout. Do not use Mantine layout components such as `Group`, `Stack`, `Flex`, `Grid`, `Box`, or `Container`. Keep gaps, alignment, wrapping, spacing, and sizing in SCSS instead of Mantine layout props or inline styles. Use Mantine for controls such as buttons, inputs, and dialogs.

## Testing

Tests use **Vitest** with **React Testing Library**, **MSW** for HTTP mocking, and **jsdom** environment. Test files coexist with source files: `src/**/*.{test,spec}.{ts,tsx}`.

### Test File Naming

| Pattern | Purpose |
|---------|---------|
| `*.test.tsx` | Component tests — render + assert DOM |
| `*.msw.test.tsx` / `*.msw.test.ts` | RTK Query hook tests backed by MSW; use `renderHookWithStore()` |

### Test Setup
- `src/test-setup.ts` — Vitest lifecycle (MSW server start/reset/stop), localStorage mock
- `src/test-utils.tsx` — Custom `render()` wrapper that provides `MantineProvider` (dark theme) and `MemoryRouter`; accepts optional `routerProps` for initial route
- `src/test-store.tsx` — `makeTestStore()` creates an isolated Redux store; `renderHookWithStore()` wraps a hook in that store
- `src/test-fixtures.ts` — Mock data: `mockHome`, `mockDevice`, `mockDevice2`, `mockProfile`, `mockOnlineNow`, `mockOnlineOffline`, `mockDeviceWithValues`, `makeFeatureValue(overrides?)` (factory)
- `src/mocks/server.ts` — MSW server instance
- `src/mocks/handlers.ts` — MSW HTTP request handlers for all API endpoints
- `src/shared/errorboundary/error-utils.test.ts` and `src/utils/preloadErrorHandler.test.ts` cover chunk/preload error detection and one-time reload behavior

### Testing Patterns

**Component tests:**
- Import the custom `render` from `src/test-utils.tsx` (not `@testing-library/react`)
- Use `vi.mock()` to mock auth-utils, image imports, or router functions
- Example:
  ```typescript
  import { describe, it, expect, vi } from 'vitest';
  import { render, screen } from '../../test-utils';
  import Login from './login';

  describe('Login', () => {
    it('renders login button', () => {
      render(<Login />);
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });
  });
  ```

**Hook / RTK Query tests (`.msw.test.tsx`):**
- Use `renderHookWithStore()` from `src/test-store.tsx` — each call creates a fresh isolated Redux store
- MSW global handlers respond by default; override per-test with `server.use(http.get(...))` — MSW resets between tests automatically via `afterEach` in `test-setup.ts`
- Example:
  ```typescript
  import { renderHookWithStore } from '../test-store';
  import { useHomes } from './useHomes';

  it('fetches homes', async () => {
    const { result } = renderHookWithStore(() => useHomes());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.homes).toHaveLength(1);
  });
  ```

### Mocking & Fixtures
- Mock data is centralized in `src/test-fixtures.ts`; use `makeFeatureValue(overrides)` to create `FeatureValue` instances with only the fields you need to change
- MSW handlers in `src/mocks/handlers.ts` cover all API endpoints (homes, devices, rooms, values, profile, online, token refresh)
- `mockOnlineOffline` has a `modifiedAt` far in the past and `currentTime` set to `Date.now()`, making `isOffline()` return `true`

## CI/CD

GitHub Actions (`.github/workflows/docker-image.yml`): builds a Docker image and pushes to Docker Hub. Triggers on pushes to `master`, `develop`, `ft**` branches and `v*.*.*` tags.

## Feature compatibility

Both clients support the current PM sensor names (`pm1`, `pm25`, `pm4`, `pm10`, `vocIndex`, `noxIndex`) and MCP9601 `temperatureStatus`. Status code 0 displays Operational. Nonzero codes use fault presentation and notification controls. Keep status meanings and notification eligibility aligned between web and Android. Preserve firmware-provided units, ranges, and controller list values instead of assuming identical AC protocol constants.

Profile token regeneration updates backend credentials; deployed devices still require regenerated `secrets.h` and reflashing. Do not imply that token regeneration updates firmware automatically.

## Redis notification preference contract

Redis DB 3 alarm-settings hashes are the sole source of truth for per-feature
`notificationSilenced`. Do not persist or deserialize a preference from MongoDB
device metadata. Public `GET /api/devices/:id/notification-preferences` returns
an array of `{featureUuid, notificationSilenced}` for all registered features.
Internal `GET /alarms/:deviceUuid/notification-preferences` returns stored Redis
settings; api-server supplies false for absent settings. Writes keep the existing
per-feature PUT routes and require an explicit boolean. Redis errors must remain
errors, never enabled defaults. GUI and Android load preferences in device details
and refresh after writes, including failed writes with an uncertain outcome.
No bulk API, migration, or compatibility fallback is required. Keep device deletion
alarm cleanup and notification-history APIs unchanged.
