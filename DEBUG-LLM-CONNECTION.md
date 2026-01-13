# Debugging LLM Connection Issues

This guide helps you debug connection issues with your local LLM in air-gapped environments.

## Installation

1. **Uninstall existing MAI Copilot extension**
    - In VS Code: Extensions → MAI Copilot → Uninstall
    - Reload VS Code

2. **Install the debug-enabled VSIX**

    ```
    bin\kilo-code-4.143.2.vsix
    ```

    - Extensions → "..." menu → Install from VSIX
    - Select the VSIX file above
    - Reload VS Code

## Viewing Debug Logs

### Method 1: VS Code Developer Tools (Recommended)

1. **Open Developer Tools**
    - Help → Toggle Developer Tools
    - Or press: `Ctrl+Shift+I` (Windows/Linux) / `Cmd+Option+I` (Mac)

2. **View Console**
    - Click the "Console" tab
    - Filter by typing `JAC-DEBUG` in the filter box

3. **View Network Requests**
    - Click the "Network" tab
    - Try to use MAI Copilot (send a message)
    - Look for requests to your LLM server: `http://jacllm.mycompanyinternaldomain.ae/api`

### Method 2: VS Code Output Panel

1. **Open Output Panel**
    - View → Output
    - Or press: `Ctrl+Shift+U`

2. **Select "Extension Host"**
    - In the dropdown at the top right

## What to Look For

### 1. Provider Initialization

When you start VS Code or reload, you should see:

```
[JAC-DEBUG] OpenAI Compatible: Initializing OpenAI client {
  baseURL: 'http://jacllm.mycompanyinternaldomain.ae/api',
  hasApiKey: true,
  apiKeyPrefix: 'sk-1234567890...',
  timeout: '600000ms',
  disableTlsVerification: false,
  usingCustomFetch: true
}
[JAC-DEBUG] OpenAI Compatible: OpenAI client created successfully
```

**What this tells you:**

- ✅ Extension loaded your configuration
- ✅ API key is present
- ✅ Base URL is correct
- ✅ Timeout is set (600 seconds = 10 minutes)

### 2. Agent Creation

When the HTTP agent is created:

```
[JAC-DEBUG] fetchWithTimeout: Creating EnvHttpProxyAgent {
  timeoutMs: 600000,
  disableTlsVerification: false,
  proxyEnv: {
    HTTP_PROXY: '(not set)',
    HTTPS_PROXY: '(not set)',
    NO_PROXY: '(not set)'
  }
}
```

**What this tells you:**

- ✅ Timeout configured (600000ms = 10 minutes)
- ⚠️ Check proxy environment variables
- ⚠️ If `HTTP_PROXY` is set but shouldn't be, requests may fail

### 3. Request Being Sent

When you send a message to the LLM:

```
[JAC-DEBUG] OpenAI Compatible: Starting createMessage
[JAC-DEBUG] OpenAI Compatible: Creating chat completion stream {
  baseURL: 'http://jacllm.mycompanyinternaldomain.ae/api',
  model: 'gpt-3.5-turbo',
  max_tokens: 4096,
  temperature: 0,
  messageCount: 2,
  hasTools: false,
  systemPromptLength: 1234
}
[JAC-DEBUG] OpenAI Compatible: Stream creation initiated successfully
[JAC-DEBUG] fetchWithTimeout: Sending request {
  url: 'http://jacllm.mycompanyinternaldomain.ae/api/chat/completions',
  method: 'POST',
  headers: {
    'authorization': '[REDACTED]',
    'content-type': 'application/json',
    ...
  },
  hasBody: true,
  bodyType: 'string'
}
```

**What this tells you:**

- ✅ Request is being sent to the correct URL
- ✅ Method is POST
- ✅ Headers include authorization
- ✅ Body is present

### 4. Successful Response

```
[JAC-DEBUG] fetchWithTimeout: Response received {
  url: 'http://jacllm.mycompanyinternaldomain.ae/api/chat/completions',
  status: 200,
  statusText: 'OK',
  duration: '1234ms',
  headers: {
    'content-type': 'text/event-stream',
    ...
  }
}
[JAC-DEBUG] OpenAI Compatible: Stream obtained, starting to read chunks
[JAC-DEBUG] OpenAI Compatible: First chunk received
[JAC-DEBUG] OpenAI Compatible: Stream completed successfully, total chunks: 42
```

**What this tells you:**

- ✅ Server responded successfully
- ✅ Response is streaming (event-stream)
- ✅ Chunks are being received

### 5. Error/Timeout

```
[JAC-DEBUG] fetchWithTimeout: Request failed {
  url: 'http://jacllm.mycompanyinternaldomain.ae/api/chat/completions',
  method: 'POST',
  duration: '600000ms',
  errorName: 'HeadersTimeoutError',
  errorMessage: 'Headers Timeout Error',
  errorCode: 'UND_ERR_HEADERS_TIMEOUT',
  errorCause: undefined,
  stack: '...'
}
```

**What this tells you:**

- ❌ Request timed out waiting for response headers
- ❌ Server might not be reachable
- ❌ DNS resolution might have failed
- ❌ Firewall might be blocking the request

## Common Issues and Solutions

### Issue 1: No Request Being Sent

**Symptoms:**

- No `[JAC-DEBUG] fetchWithTimeout: Sending request` log appears
- Extension seems to hang

**Possible Causes:**

- Extension initialization failed
- VS Code extension host has no network access

**Solutions:**

1. Check Windows Firewall settings for `Code.exe`
2. Try restarting VS Code
3. Check for errors in the Console tab

### Issue 2: HeadersTimeoutError

**Symptoms:**

```
errorName: 'HeadersTimeoutError'
errorCode: 'UND_ERR_HEADERS_TIMEOUT'
```

**Possible Causes:**

- DNS resolution fails (cannot resolve `jacllm.mycompanyinternaldomain.ae`)
- Network routing issue
- Wrong proxy configuration
- Server not responding

**Solutions:**

#### A. Check DNS Resolution

Run in PowerShell:

```powershell
nslookup jacllm.mycompanyinternaldomain.ae
```

If it fails:

1. Add to `C:\Windows\System32\drivers\etc\hosts`:
    ```
    [IP_ADDRESS]  jacllm.mycompanyinternaldomain.ae
    ```
2. Or use IP address directly in settings:
    - Change base URL to `http://[IP_ADDRESS]/api`

#### B. Check Proxy Environment Variables

Look at the `proxyEnv` in the logs. If `HTTP_PROXY` or `HTTPS_PROXY` is set:

**Option 1: Add NO_PROXY (Windows):**

```powershell
# Temporary (current session only)
$env:NO_PROXY = "*.ae,jacllm.mycompanyinternaldomain.ae,localhost,127.0.0.1"

# Then restart VS Code
```

**Option 2: Permanent NO_PROXY:**

1. Windows Search → "Environment Variables"
2. Under "User variables" → New
    - Name: `NO_PROXY`
    - Value: `*.ae,jacllm.mycompanyinternaldomain.ae,localhost,127.0.0.1`
3. Click OK
4. **Fully restart VS Code** (close all windows)

**Option 3: Clear all proxy variables (if not needed):**

```powershell
Remove-Item Env:HTTP_PROXY -ErrorAction SilentlyContinue
Remove-Item Env:HTTPS_PROXY -ErrorAction SilentlyContinue
Remove-Item Env:http_proxy -ErrorAction SilentlyContinue
Remove-Item Env:https_proxy -ErrorAction SilentlyContinue

# Then restart VS Code
```

#### C. Increase Timeout

1. Open VS Code Settings (`Ctrl+,`)
2. Search: `kilo-code.apiRequestTimeout`
3. Set to: `3600` (1 hour) or `0` (no timeout)
4. Reload VS Code

#### D. Test Direct Connection

Test if the LLM server is actually reachable:

**PowerShell:**

```powershell
# Test HTTP connection
Invoke-WebRequest -Uri "http://jacllm.mycompanyinternaldomain.ae/api/models" -Headers @{"Authorization"="Bearer YOUR_API_KEY"} -Method GET

# Or with curl
curl -H "Authorization: Bearer YOUR_API_KEY" http://jacllm.mycompanyinternaldomain.ae/api/models
```

If this fails, the issue is network-level, not the extension.

### Issue 3: Connection Refused / ECONNREFUSED

**Symptoms:**

```
errorCode: 'ECONNREFUSED'
errorMessage: 'connect ECONNREFUSED'
```

**Possible Causes:**

- Server is not running
- Wrong IP address or port
- Firewall blocking connection

**Solutions:**

1. Verify server is running: `curl http://jacllm.mycompanyinternaldomain.ae/api/models`
2. Check if port is open: `Test-NetConnection jacllm.mycompanyinternaldomain.ae -Port 80`
3. Try with IP address instead of domain name

### Issue 4: SSL/TLS Errors (Even for HTTP)

**Symptoms:**

```
errorMessage: 'self signed certificate'
errorMessage: 'unable to verify the first certificate'
```

**Solution:**

Enable TLS verification bypass (⚠️ **ONLY for development/testing**):

1. Open VS Code Settings (`Ctrl+,`)
2. Search: `kilo-code.apiDisableTlsVerification`
3. Enable the checkbox
4. Reload VS Code

**Security Warning:** Only use this in air-gapped development environments!

### Issue 5: Wrong Base URL

**Symptoms:**

- 404 Not Found
- Endpoint doesn't exist

**Check:**

- OpenAI-compatible API should have these endpoints:
    - `POST /chat/completions` (for chat)
    - `GET /models` (for listing models)

**Verify your base URL:**

- If your LLM server's chat endpoint is:
    - `http://server.com/api/chat/completions` → Base URL: `http://server.com/api`
    - `http://server.com/v1/chat/completions` → Base URL: `http://server.com/v1`
    - `http://server.com/chat/completions` → Base URL: `http://server.com`

## Debugging Checklist

Run through this checklist:

- [ ] Check logs show `[JAC-DEBUG] OpenAI Compatible: Initializing OpenAI client`
- [ ] Verify `baseURL` in logs matches your LLM server
- [ ] Check `proxyEnv` in logs - confirm `NO_PROXY` includes your domain
- [ ] Look for `[JAC-DEBUG] fetchWithTimeout: Sending request` when you send a message
- [ ] Check the `url` in the request log is correct
- [ ] Test direct connection with curl/PowerShell
- [ ] Verify DNS resolution works: `nslookup your-domain.ae`
- [ ] Check Windows Firewall allows `Code.exe`
- [ ] Increase timeout to 3600 seconds or disable (0)
- [ ] Try using IP address instead of domain name

## Reporting Issues

If the problem persists, collect this information:

1. **Full console logs** with `[JAC-DEBUG]` messages
2. **VS Code version**: Help → About
3. **Extension version**: 4.143.2
4. **Network tab** screenshot (if requests appear there)
5. **Your configuration**:
    - Base URL (sanitized)
    - Timeout setting
    - Proxy environment variables
6. **Direct curl test results**

## Removing Debug Logs

Once you've resolved the issue, you can:

1. Continue using this debug version (logs have minimal performance impact)
2. Or build a production version without logs:
    - Remove the `console.log` statements from:
        - `src/api/providers/kilocode/fetchWithTimeout.ts`
        - `src/api/providers/base-openai-compatible-provider.ts`
    - Rebuild: `cd src && pnpm vsix`

---

**Note:** All debug logs are prefixed with `[JAC-DEBUG]` for easy filtering. API keys and sensitive headers are automatically redacted as `[REDACTED]`.
