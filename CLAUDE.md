# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
# Initial setup (installs deps, generates Prisma client, runs migrations)
npm run setup

# Development server (uses Turbopack)
npm run dev

# Build for production
npm run build

# Lint
npm run lint

# Run all tests
npm test

# Run a single test file
npx vitest run src/components/chat/__tests__/ChatInterface.test.tsx

# Reset database
npm run db:reset

# Regenerate Prisma client after schema changes
npx prisma generate && npx prisma migrate dev
```

## Environment

Create a `.env` file with:
- `ANTHROPIC_API_KEY` — if omitted, a `MockLanguageModel` is used instead of Claude (useful for development without API costs)
- `JWT_SECRET` — defaults to `development-secret-key` if not set

## Architecture

### High-Level Flow

The app is a Next.js 15 (App Router) application where users chat with Claude to generate React components that render live in a sandboxed iframe.

1. **User sends a message** → `ChatProvider` (chat-context) calls `/api/chat` via Vercel AI SDK's `useChat`
2. **API route** (`src/app/api/chat/route.ts`) reconstructs a `VirtualFileSystem` from serialized state, streams Claude's response using two tools: `str_replace_editor` and `file_manager`
3. **Tool calls stream back** → `ChatProvider`'s `onToolCall` handler dispatches to `FileSystemContext.handleToolCall`, which mutates the in-memory VFS and triggers a re-render
4. **PreviewFrame** re-renders on each VFS change, transpiling JSX via Babel standalone and injecting blob URLs into an `<importmap>` inside an iframe's `srcdoc`

### Virtual File System (VFS)

`src/lib/file-system.ts` — `VirtualFileSystem` class holds all generated code in memory (no disk I/O). Serializes to `Record<string, FileNode>` for transport to the API and for persistence in the database (`Project.data` column as JSON string).

Two AI tools operate on the VFS:
- `str_replace_editor` — create/view/str_replace/insert operations (like Claude's text editor tool)
- `file_manager` — rename/delete operations

### Preview Pipeline

`src/lib/transform/jsx-transformer.ts`:
1. `transformJSX()` — transpiles each `.jsx/.tsx/.js/.ts` file with Babel standalone
2. `createImportMap()` — wraps each transpiled file in a blob URL, builds an ES import map; resolves third-party packages to `https://esm.sh/<pkg>`, creates placeholder stubs for missing local imports
3. `createPreviewHTML()` — generates a full HTML page with the import map, Tailwind CDN, and a React ErrorBoundary that dynamically imports the entry point (prefers `/App.jsx`)

### State Management

Two React contexts wrap the main UI:
- `FileSystemProvider` (`src/lib/contexts/file-system-context.tsx`) — owns the `VirtualFileSystem` instance, exposes CRUD operations + `handleToolCall`, and manages `selectedFile` state
- `ChatProvider` (`src/lib/contexts/chat-context.tsx`) — wraps Vercel AI SDK's `useChat`, passes serialized VFS on every request, wires `onToolCall` to `FileSystemContext.handleToolCall`

Both contexts are initialized in `MainContent` (`src/app/main-content.tsx`) which is the top-level client component.

### Authentication & Persistence

- JWT sessions via `jose`, stored in an httpOnly cookie (`auth-token`), 7-day expiry
- Auth logic in `src/lib/auth.ts` (server-only)
- `src/middleware.ts` protects `/api/projects` and `/api/filesystem` routes
- Anonymous users can work freely; their VFS state is tracked in `localStorage` via `src/lib/anon-work-tracker.ts`
- Authenticated users get projects persisted in SQLite via Prisma (`Project.messages` and `Project.data` are JSON strings)
- Prisma client is generated to `src/generated/prisma/` (not the default location)

### AI Model

`src/lib/provider.ts` — `getLanguageModel()` returns either a real `anthropic()` model (`claude-haiku-4-5`) or a `MockLanguageModel` when `ANTHROPIC_API_KEY` is absent. The mock simulates multi-step tool calls to generate a hardcoded component.

### UI Layout

`MainContent` renders a two-panel resizable layout:
- **Left**: `ChatInterface` (message list + input)
- **Right**: `PreviewFrame` (live preview) or split `FileTree` + `CodeEditor` (Monaco), toggled via tabs

UI components in `src/components/ui/` are shadcn/ui components (Radix + Tailwind).

### Testing

Tests use Vitest + jsdom + Testing Library. Test files are colocated under `__tests__/` directories next to the components they test.
