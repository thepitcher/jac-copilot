# MAI Copilot - Project State

**Last Updated:** 2026-01-10
**Project:** MAI Copilot (rebranded from Kilocode)
**Repository:** https://github.com/MAI-Org/mai-copilot

## Project Overview

MAI Copilot is an AI coding assistant VSCode extension that helps developers plan, build, and fix code. This is a rebranded fork of Kilocode, customized for MAI organization.

### Key Features

- AI-Powered Code Generation
- Code Understanding and Explanations
- Automatic Error Fixing
- Code Planning and Architecture
- Terminal Integration
- AI-Powered Autocomplete

## Recent Changes (Latest Session)

### Debugging Infrastructure for Air-Gapped LLM Connections

**Issue:** In air-gapped environments with local LLM servers, requests were timing out with no visibility into what was happening. Need comprehensive debug logging.

**Solution:** Added detailed debug logging throughout the HTTP request flow to help diagnose connection issues.

**Files Modified:**

1. **`src/api/providers/kilocode/fetchWithTimeout.ts`**
    - Added `sanitizeHeaders()` function to redact sensitive data (API keys)
    - Added `getProxyEnv()` function to show proxy environment variables
    - Added logging when EnvHttpProxyAgent is created (shows proxy settings)
    - Added logging before each HTTP request (URL, method, headers, body info)
    - Added logging after successful response (status, duration, headers)
    - Added error logging with full error details (name, code, message, stack trace)

2. **`src/api/providers/base-openai-compatible-provider.ts`**
    - Added logging when OpenAI client is initialized (base URL, timeout, API key prefix)
    - Added logging when chat completion stream is created (model, tokens, message count)
    - Added logging when stream is obtained successfully
    - Added logging when first chunk is received
    - Added logging when stream completes (total chunk count)
    - Added comprehensive error logging with try-catch wrapper

3. **`DEBUG-LLM-CONNECTION.md`** (new file)
    - Complete debugging guide for air-gapped environments
    - Instructions on viewing logs (Developer Tools, Output Panel)
    - What to look for in logs (initialization, requests, responses, errors)
    - Common issues and solutions:
        - DNS resolution failures
        - Proxy configuration problems
        - Timeout issues
        - TLS/SSL errors
        - Connection refused errors
    - Debugging checklist
    - Troubleshooting steps

**Debug Log Format:**

- All logs prefixed with `[JAC-DEBUG]` for easy filtering
- Sensitive data (API keys, authorization headers) automatically redacted as `[REDACTED]`
- Structured objects for easy reading
- Request/response timing included
- Full error stack traces (first 5 lines)

**Usage:**

1. Install the debug VSIX build
2. Open VS Code Developer Tools (Ctrl+Shift+I)
3. Filter console by `JAC-DEBUG`
4. Send a message to see the full request flow
5. Check for errors, timeouts, or proxy issues

**Common Issues Detected:**

- `HeadersTimeoutError` → DNS resolution or network routing issue
- `ECONNREFUSED` → Server not running or wrong port
- Proxy environment variables routing through non-existent proxy
- Base URL misconfiguration

**Files Modified (Round 2 - Added More Logging):**

4. **`src/api/index.ts`**
    - Added logging to `buildApiHandler()` function to see which provider is being created
    - Shows: apiProvider name, hasApiKey, baseURL, modelId

5. **`src/api/providers/openai.ts`** (OpenAiHandler class - used for "OpenAI Compatible")
    - Added logging in constructor (initialization)
    - Added logging in `createMessage()` method (when message is sent)
    - Added logging before/after `client.chat.completions.create()` call
    - Shows: baseURL, API key status, timeout, Azure settings, request details

**Files Modified (Round 3 - Added TLS and Response Logging):**

6. **`src/api/providers/kilocode/fetchWithTimeout.ts`**
    - Added TLS verification status to request log
    - Shows: `tlsVerificationDisabled` (boolean) and `tlsSettings` (SECURE/INSECURE)
    - Clearly indicates if SSL certificate verification is disabled

7. **`src/api/providers/openai.ts`** (Response message logging)
    - Added logging for streaming responses (first 3 chunks)
    - Added logging for stream completion summary
    - Added logging for non-streaming responses
    - Shows: chunk content, content length, total chunks, preview of response

**Files Modified (Round 4 - Fixed TLS Logging for OpenAiHandler):**

8. **`src/api/providers/openai.ts`** (Fixed to use fetchWithTimeout)
    - **Issue:** OpenAiHandler was creating OpenAI client directly without using fetchWithTimeout
    - **Fix:** Modified all three client creation paths (standard, Azure, Azure AI Inference) to use fetchWithTimeout
    - Added imports for `fetchWithTimeout`, `Package`, and `vscode`
    - Now reads `apiDisableTlsVerification` setting
    - Passes `disableTlsVerification` to fetchWithTimeout
    - Added `usingCustomFetch` to initialization log
    - **Result:** TLS verification status will now appear in logs when using "OpenAI Compatible" provider

**Build Output:**

- **VSIX File:** `bin/kilo-code-4.143.2.vsix`
- **Size:** 36.9 MB
- **File Count:** 1888 files
- **Debug Logs:** All `[JAC-DEBUG]` logs verified in compiled bundle
- **New Features:** TLS status logging, Response message logging

### Logo and Branding Updates

#### 1. Welcome Screen Logo Replacement

**Issue:** After initial rebranding, the welcome/authentication screen in the sidebar still showed the Kilocode logo despite the text saying "Welcome to MAI Copilot!"

**Solution:** Replaced the hardcoded SVG Logo component with dynamic image loading

**Files Modified:**

1. **`webview-ui/src/components/kilocode/common/Logo.tsx`**
    - Changed from hardcoded SVG paths to dynamic image-based logo
    - Uses CSS masking technique with `var(--vscode-foreground)` for theme adaptation
    - Loads `logo-outline-black.png` from `ICONS_BASE_URI`

2. **`src/core/webview/ClineProvider.ts`** (2 locations)
    - Added `window.ICONS_BASE_URI = "${iconsUri}"` to both HTML templates
    - Line ~1238 (development template)
    - Line ~1321 (production template)

#### Technical Approach

- Uses image masking technique (similar to RooHero component)
- Dynamically loads MAI logo from assets
- Adapts to VSCode theme colors automatically

### Build Output

- **VSIX File:** `bin/kilo-code-4.143.2.vsix`
- **Size:** 37.43 MB
- **File Count:** 1890 files (663 in webview-ui)

## Project Structure

```
mai-copilot/
├── src/                          # Extension backend code
│   ├── core/                     # Core functionality
│   │   └── webview/              # Webview provider
│   │       └── ClineProvider.ts  # Main webview HTML provider
│   ├── api/                      # API integrations
│   │   └── providers/            # LLM provider implementations
│   └── assets/                   # Extension assets
│       └── images/               # Logo and image files
├── webview-ui/                   # React-based webview UI
│   └── src/
│       └── components/
│           └── kilocode/
│               └── common/
│                   ├── Logo.tsx          # Logo component
│                   └── KiloCodeAuth.tsx  # Welcome/auth screen
├── apps/
│   └── kilocode-docs/           # Documentation site (Docusaurus)
├── packages/
│   └── types/                   # Shared TypeScript types
│       └── src/
│           └── global-settings.ts
└── bin/                         # Build output
    └── kilo-code-4.143.2.vsix   # Packaged extension
```

## Build Instructions

### Prerequisites

- Node.js (v18+)
- pnpm (package manager)

### Building the Extension

```bash
# From the src/ directory
cd src
pnpm install
pnpm vsix
```

**Important:** Do NOT run `pnpm build` from the root directory as it includes JetBrains Java dependencies which may fail.

### Installing from VSIX

1. Uninstall current MAI Copilot extension (if installed)
2. Reload VSCode to fully remove the extension
3. In VSCode:
    - Open Extensions view (Ctrl+Shift+X)
    - Click "..." menu → "Install from VSIX..."
    - Select `bin/kilo-code-4.143.2.vsix`
4. Reload VSCode again
5. Verify the MAI logo appears in the welcome screen

## Git Status (Modified Files)

### Core Extension Files

- `.changeset/config.json`
- `README.md`
- `src/package.json`
- `src/core/webview/ClineProvider.ts`
- `src/api/providers/*/` (multiple provider files)
- `packages/types/src/global-settings.ts`

### Documentation

- `apps/kilocode-docs/**/*.md` (extensive documentation updates)
- Multiple i18n locale files

### Webview UI

- `webview-ui/src/components/**/*.tsx`
- `webview-ui/src/i18n/locales/**/*.json` (all language files)

### New Files

- `.claude/` (Claude Code workspace config)
- `.npmrc` (npm configuration)

## Configuration

### VSCode Extension Settings

The extension exposes settings under the `kilo-code.*` namespace in VSCode settings.

### API Providers Supported

- Anthropic (Claude)
- OpenAI
- Google Gemini
- AWS Bedrock
- Local models (Ollama, LM Studio)
- Multiple other providers (see `src/api/providers/`)

## Known Pending Work

### Active Plan: TLS/HTTP Verification Bypass

There's an active plan file at: `C:\Users\adri\.claude-adri\plans\snazzy-petting-snowflake.md`

**Purpose:** Add configuration option to disable TLS/SSL certificate verification for LLM API connections

**Use Cases:**

- Development/testing with self-signed certificates
- Corporate environments with SSL inspection proxies
- Testing with local LLM servers without proper certificates

**Status:** Plan created, not yet implemented

## Documentation

- **Main Site:** https://maicopilot.ai
- **GitHub:** https://github.com/MAI-Org/mai-copilot
- **Local Docs:** `apps/kilocode-docs/` (Docusaurus site)

## Recent Commits

```
01e64df45e Merge pull request #4867 from Kilo-Org/session/agent_...
a87a02d041 Add Verifying a Skill is Activated section to Skills documentation
a03baa4698 Merge pull request #4862 from Kilo-Org/catrielmuller/open-action-on-editor-actions
c65b798d99 Update Speech-to-Text to allow picking an input device (#4863)
2a66afb98b fix(cli): allow slash commands during followup prompts (#4827)
```

## Key Technical Patterns

### Webview Architecture

- React-based UI with TypeScript
- Content Security Policy (CSP) compliant
- Global variables passed via window object (`ICONS_BASE_URI`, `IMAGES_BASE_URI`, etc.)
- CSS masking for dynamic logo coloring

### State Management

- Zod schemas for settings validation
- VSCode workspace configuration API
- Secrets storage for API keys

### Internationalization (i18n)

- Multiple locale files (ar, ca, cs, de, es, fr, hi, id, it, ja, ko, nl, pl, pt-BR, ru, th, tr, uk, vi, zh-CN, zh-TW)
- Separate translation files for different components

## Next Steps

1. **Test the new VSIX build**
    - Verify MAI logo appears in welcome screen
    - Check for any remaining Kilocode branding

2. **Consider implementing TLS bypass feature** (see plan file)
    - Add configuration setting
    - Update HTTP client implementation
    - Add security warnings

3. **Continue rebranding efforts**
    - Search for any remaining "Kilocode" references
    - Update documentation as needed
    - Update package names if required

## Notes

- The extension still uses "kilo-code" as the internal package name in many places
- Some file paths and components still reference "kilocode" (e.g., `webview-ui/src/components/kilocode/`)
- This is acceptable as long as user-facing branding is correct
- Full rename would require extensive refactoring and may break existing configurations

## Troubleshooting

### Extension Not Updating After Install

1. Fully uninstall the extension
2. Reload VSCode (Ctrl+Shift+P → "Reload Window")
3. Install new VSIX
4. Reload VSCode again

### Old Logo Still Showing

- Clear VSCode cache
- Check browser cache in webview (F12 developer tools)
- Verify VSIX was built after logo changes

### Build Issues

- Always run `pnpm vsix` from `src/` directory
- Don't use `pnpm build` from root (JetBrains dependencies)
- Ensure all dependencies are installed: `pnpm install`

---

_This document is maintained by Claude Code to track project state across sessions._
