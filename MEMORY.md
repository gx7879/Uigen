# Project Memory

## Architecture Overview

- **Framework**: Next.js 15 (App Router), client-side heavy
- **AI**: Anthropic Claude via Vercel AI SDK, streaming tool calls
- **DB**: SQLite via Prisma (client generated to `src/generated/prisma/`)
- **Auth**: JWT in httpOnly cookie (`auth-token`), 7-day expiry
- **UI**: shadcn/ui (Radix + Tailwind)
- **Testing**: Vitest + jsdom + Testing Library

## Key Files

| File | Role |
|------|------|
| `src/lib/file-system.ts` | VirtualFileSystem class (in-memory, serializes to JSON) |
| `src/lib/transform/jsx-transformer.ts` | Babel transpile → blob URLs → import map → iframe HTML |
| `src/lib/contexts/file-system-context.tsx` | Owns VFS instance, exposes CRUD + handleToolCall |
| `src/lib/contexts/chat-context.tsx` | Wraps useChat, wires onToolCall → FileSystemContext |
| `src/lib/provider.ts` | Returns real Anthropic model or MockLanguageModel |
| `src/lib/auth.ts` | Server-only JWT helpers |
| `src/middleware.ts` | Protects /api/projects and /api/filesystem routes |
| `src/app/api/chat/route.ts` | Reconstructs VFS, streams Claude response with tools |
| `src/app/main-content.tsx` | Top-level client component, two-panel resizable layout |

## AI Tools

Two tools operate on the VFS during streaming:
- `str_replace_editor` — create/view/str_replace/insert
- `file_manager` — rename/delete

## Preview Pipeline

1. Babel transpiles each `.jsx/.tsx/.js/.ts` file
2. Each file wrapped in blob URL → ES import map
3. Third-party packages resolved to `https://esm.sh/<pkg>`
4. Full HTML page with Tailwind CDN + React ErrorBoundary injected into iframe `srcdoc`
5. Entry point: prefers `/App.jsx`

## State Flow

User message → ChatProvider → `/api/chat` (serialized VFS) → Claude streams tool calls → FileSystemContext mutates VFS → PreviewFrame re-renders

## Anonymous vs Authenticated

- Anonymous: VFS state in `localStorage` (`src/lib/anon-work-tracker.ts`)
- Authenticated: projects persisted in SQLite (`Project.messages` + `Project.data` as JSON strings)

## Code Style

- Use comments sparingly. Only comment complex code.

## Dev Notes

- No `ANTHROPIC_API_KEY` → uses `MockLanguageModel` (simulates tool calls with hardcoded component)
- Prisma client path: `src/generated/prisma/` (non-default)
- Reset DB: `npm run db:reset`
- After schema changes: `npx prisma generate && npx prisma migrate dev`
