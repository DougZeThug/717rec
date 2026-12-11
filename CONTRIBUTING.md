# Contributing Guide

This guide documents the conventions and patterns used in this codebase to ensure consistency across contributions.

## Definition of Done

Before marking any feature or bugfix as complete, ensure it meets the criteria in [Definition of Done](./src/docs/DEFINITION_OF_DONE.md).

**Quick checklist:**

- [ ] No TypeScript errors (`npm run typecheck`) and the build works (`npm run build`)
- [ ] Tests pass (`npm run test`)
- [ ] Loading/empty/error states handled
- [ ] Accessible via keyboard
- [ ] Follows pattern documentation

## Dependency Update Rules

To prevent dependency drift between `package.json` and `package-lock.json`:

- CI uses `npm ci` (not `npm install`) to install dependencies from the lockfile.
- Pull requests should not be merged when the **Dependency Install Check / npm ci** status check is failing.
- If you change `package.json`, update and commit `package-lock.json` in the same PR.

### Repository setup (maintainers)

In GitHub branch protection for `main`/`master`, add this required status check:

- `Dependency Install Check / npm ci`

This guarantees PRs cannot merge if `npm ci` fails.

## Coverage workflow expectations

- **PR gates** run `npm run test:coverage:deepsource` in the `deepsource-coverage` CI job: it enforces the Vitest thresholds in `vitest.config.ts` and uploads the LCOV artifact to DeepSource (15-minute hard timeout, output at `coverage/deepsource/lcov.info`).
- **Full-scope coverage** (`npm run test:coverage`) measures all of `src/` and is meant for local analysis and doc-baseline refreshes, not every PR gate. It emits text + JSON summary only; for the HTML report use `npm run test:coverage:full`.
- The PR checklist and honest coverage baseline live in [TESTING.md](./TESTING.md).

## Project Structure

```
src/
  components/     # React components organized by feature
  hooks/          # Custom React hooks organized by feature
  services/       # Business logic and API abstraction
  utils/          # Pure utility functions
  types/          # TypeScript type definitions
  contexts/       # React contexts
  pages/          # Route-level page components
  styles/         # CSS and design system
  config/         # App configuration
  constants/      # Constant values
  docs/           # Internal documentation
  integrations/   # Third-party integrations (Supabase, etc.)
  lib/            # Shared library code
```

## Naming Conventions

### Folders

| Type            | Convention                   | Example                               |
| --------------- | ---------------------------- | ------------------------------------- |
| Feature folders | kebab-case, plural           | `components/teams/`, `hooks/matches/` |
| Utility folders | kebab-case                   | `utils/power-score/`                  |
| Hook folders    | kebab-case (no "use" prefix) | `hooks/auto-schedule/`                |

### Files

| Type       | Convention                       | Example                                           |
| ---------- | -------------------------------- | ------------------------------------------------- |
| Components | PascalCase                       | `TeamCard.tsx`, `MessageBoard.tsx`                |
| Hooks      | camelCase with `use` prefix      | `useTeams.ts`, `useToast.ts`                      |
| Utils      | camelCase                        | `dateUtils.ts`, `validation.ts`                   |
| Types      | camelCase                        | `match.ts`, `team.ts`                             |
| Services   | PascalCase with `Service` suffix | `TeamSeasonStatsService.ts`, `RankingsService.ts` |
| Constants  | camelCase for files              | `divisionColors.ts`                               |

### Constants Values

Use `SCREAMING_SNAKE_CASE` for constant values:

```typescript
// ✅ Good
export const MAX_TEAM_SIZE = 4;
export const DEFAULT_ROUND_NUMBER = 1;

// ❌ Avoid
export const maxTeamSize = 4;
```

## Feature Organization

When adding a new feature (e.g., "notifications"):

> Example names only. Here and in "Barrel Exports" below,
> "notifications" and its file names stand in for your own feature. The real
> notifications code does not match these file names one for one.

1. **Components**: `src/components/notifications/`
   - Create feature-specific components
   - Add `index.ts` barrel export

2. **Hooks**: `src/hooks/notifications/`
   - Create feature-specific hooks
   - Add `index.ts` barrel export

3. **Types**: `src/types/notifications.ts`
   - Define TypeScript interfaces and types

4. **Utils** (if needed): `src/utils/notifications/`
   - Pure utility functions for the feature

5. **Services** (if needed): `src/services/notifications/`
   - Business logic and API calls

### Example Structure

```
src/
  components/
    notifications/
      NotificationCard.tsx
      NotificationList.tsx
      NotificationBadge.tsx
      index.ts
  hooks/
    notifications/
      useNotifications.ts
      useNotificationMutations.ts
      index.ts
  types/
    notifications.ts
  services/
    notifications/
      NotificationService.ts
      index.ts
```

## Barrel Exports

Each feature folder should have an `index.ts` that exports public interfaces:

```typescript
// components/notifications/index.ts
export { NotificationCard } from './NotificationCard';
export { NotificationList } from './NotificationList';
export { NotificationBadge } from './NotificationBadge';
```

### Guidelines

- Use **named exports** (avoid default exports for barrel files)
- Only export public components/hooks
- Keep internal implementation files private (don't export)

### Importing

```typescript
// ✅ Good - import from barrel
import { NotificationCard, NotificationList } from '@/components/notifications';

// ✅ Also acceptable - direct import for specific files
import { NotificationCard } from '@/components/notifications/NotificationCard';

// ❌ Avoid - importing internal implementation details
import { internalHelper } from '@/components/notifications/utils';
```

## Component Guidelines

### File Structure

```typescript
// 1. Imports
import React from 'react';
import { cn } from '@/lib/utils';

// 2. Types/Interfaces
interface MyComponentProps {
  title: string;
  onAction?: () => void;
}

// 3. Component
export const MyComponent: React.FC<MyComponentProps> = ({ title, onAction }) => {
  // hooks first
  const [state, setState] = useState();

  // derived values
  const computedValue = useMemo(() => {}, []);

  // handlers
  const handleClick = () => {};

  // render
  return <div>{title}</div>;
};
```

A local helper — a sub-component, a lookup table, a small `const` function —
goes **above** the component that uses it, not at the bottom of the file.
`npm run lint` enforces this
(`@typescript-eslint/no-use-before-define` in `eslint.config.js`), and it
mirrors DeepSource's JS-0357 so the two agree.

A hoisted `function` declaration is exempt, so a module may still lead with its
entry point and put its helpers below. That is also the way out of mutual
recursion, where neither `const` can be written first — see
`src/hooks/realtime/subscribeWithRetry.ts`. When a forward reference is
genuinely unavoidable, disable the rule on the line and say why, and add a
matching `// skipcq: JS-0357` for DeepSource.

### Styling

- Use Tailwind CSS with semantic tokens from the design system
- **Never use direct colors** - always use CSS variables (`text-foreground`, `bg-background`, etc.)
- All colors must be HSL format in the design system
- `npm run lint` enforces this: a fixed grey written alongside a `dark:` twin is
  an error (the `no-restricted-syntax` rule in `eslint.config.js`). There are
  three themes, and `dark:` does nothing under the winter one, whose class is
  `winter-frozen`. A colour that carries meaning rather than a theme role — a
  medal, a category badge — may disable the rule on the line with a reason.

```typescript
// ✅ Good - using semantic tokens
<div className="bg-background text-foreground border-border">

// ❌ Avoid - direct colors
<div className="bg-white text-black border-gray-200">
```

## Hook Guidelines

### Naming

- Always prefix with `use`: `useTeams`, `useMatchData`
- Be descriptive: `useTeamMutations` not `useTeamMut`

### Structure

```typescript
// useMyFeature.ts
import { useQuery } from '@tanstack/react-query';

export const useMyFeature = (id: string) => {
  return useQuery({
    queryKey: ['my-feature', id],
    queryFn: () => fetchMyFeature(id),
  });
};
```

## Code Style

### TypeScript

- Use explicit return types for public functions
- Prefer interfaces over types for object shapes
- Use `type` for unions, intersections, and aliases

### React

- Prefer functional components with hooks
- Use `React.FC<Props>` for component typing
- Destructure props in function signature

### Lint ratchet

`npm run lint` uses the TypeScript types on app code in `src/`. Test files do
not get these rules. The rules find:

- a promise that nothing waits for and nothing catches (`no-floating-promises`)
- an async function where the code expects a plain callback (`no-misused-promises`)
- a `switch` that does not handle every member of a union
  (`switch-exhaustiveness-check`; in these files it replaces `default-case`)
- a `throw` of a value that is not an `Error` (`only-throw-error`)
- a type cast that changes nothing (`no-unnecessary-type-assertion`)

Lint also stops a ternary inside a ternary (`no-nested-ternary`) and
`console.*` in `src/` (`no-console`). The logging files listed in
`eslint.config.js` may use the console.

Old problems:

- `eslint-suppressions.json` lists the old problems. ESLint does not report them.
  New code must obey every rule.
- `tests/lintSuppressions.test.ts` holds the total for each rule. A total can
  only go down.
- When you fix an old problem, run `npm run lint:prune`. Then lower the total in
  `tests/lintSuppressions.test.ts`. Lint fails until you prune.
- Never run `eslint --suppress-all`. It hides every problem of every rule.
- Do not add a new rule to the suppression file without the Lead's approval.

Strict settings:

- Lint runs with `--max-warnings 0`. One warning fails the run.
- An `eslint-disable` comment that hides nothing is an error. Remove it.

Rules that stay off on purpose:

- `no-unnecessary-condition`: it would tell you to remove real run-time guards.
  Wait until `noUncheckedIndexedAccess` is on.
- `require-await`: its fix changes a rejected promise into a sync throw.
- `prefer-nullish-coalescing`: the scoring code uses `||` or `??` on purpose.
- `strict-boolean-expressions`: it gives too many reports.

## Related Documentation

- [Definition of Done](./src/docs/DEFINITION_OF_DONE.md)
- [Card Patterns](./src/docs/CARD_PATTERNS.md)
- [Form Patterns](./src/docs/FORM_PATTERNS.md)
- [Modal Patterns](./src/docs/MODAL_PATTERNS.md)
- [Folder Conventions](./src/docs/FOLDER_CONVENTIONS.md)
- [Loading States](./src/docs/loading-states.md)
- [Error Handling](./src/docs/error-handling.md)
- [Table Patterns](./src/docs/TABLE_PATTERNS.md)

## Questions?

If you're unsure about a pattern, look for similar existing code in the codebase and follow that pattern, or ask the team.
