# Air-Gapped LLM Connection - Comprehensive Debugging Guide

## Overview

This guide explains how to diagnose connection issues to local LLM providers in air-gapped environments using the comprehensive debug logging built into MAI Copilot.

## Enabling Debug Logs

### Method 1: VSCode Developer Tools (Recommended)

1. Open VSCode Developer Tools: `Ctrl+Shift+I` (or `Cmd+Option+I` on Mac)
2. Go to the **Console** tab
3. Filter logs by typing `JAC-DEBUG` in the filter box
4. Send a message to your LLM to trigger the request
5. Watch the console for detailed diagnostic output

### Method 2: Output Panel

1. Open Command Palette: `Ctrl+Shift+P`
2. Type "Developer: Show Logs"
3. Look for MAI Copilot output
4. Less detailed than Developer Tools console

## Understanding the Debug Output

When you send a message, you'll see a sequence of debug logs. Here's what to look for:

### 1. Pre-flight Connectivity Check

The first request will run a comprehensive pre-flight check:

```
[JAC-DEBUG] Pre-flight Check: Starting { url: 'http://localhost:1234/v1/chat/completions' }
[JAC-DEBUG] Pre-flight Check: Parsed URL { hostname: 'localhost', port: 1234, protocol: 'http:' }
```

#### DNS Resolution Check

```
[JAC-DEBUG] DNS Resolution: Starting lookup { hostname: 'localhost' }
[JAC-DEBUG] DNS Resolution: SUCCESS { hostname: 'localhost', addresses: ['127.0.0.1', '::1'], duration: '5ms' }
```

**If DNS Fails:**

```
[JAC-DEBUG] DNS Resolution: FAILED {
  hostname: 'myserver.local',
  duration: '2005ms',
  error: 'getaddrinfo ENOTFOUND myserver.local',
  errorCode: 'ENOTFOUND'
}
```

**Diagnosis:** DNS resolution failure

- **Cause:** Hostname doesn't exist or DNS not configured
- **Solution:**
    - Use IP address instead of hostname (e.g., `http://192.168.1.100:1234`)
    - Configure DNS in your air-gapped environment
    - Add entry to `/etc/hosts` (Linux/Mac) or `C:\Windows\System32\drivers\etc\hosts` (Windows)

#### TCP Connection Check

```
[JAC-DEBUG] TCP Connection: Attempting connection { hostname: 'localhost', port: 1234, timeoutMs: 5000 }
[JAC-DEBUG] TCP Connection: SUCCESS { hostname: 'localhost', port: 1234, duration: '12ms' }
```

**If TCP Connection Fails:**

```
[JAC-DEBUG] TCP Connection: FAILED {
  hostname: 'localhost',
  port: 1234,
  duration: '52ms',
  error: 'connect ECONNREFUSED 127.0.0.1:1234',
  errorCode: 'ECONNREFUSED'
}
```

**Diagnosis:** TCP connection refused

- **Cause:** Server not running or wrong port
- **Solution:**
    - Verify LLM server is running: `netstat -an | grep 1234` (Linux/Mac) or `netstat -an | findstr 1234` (Windows)
    - Check the port number in your LLM server configuration
    - Try connecting with curl: `curl http://localhost:1234/v1/models`

**If TCP Connection Times Out:**

```
[JAC-DEBUG] TCP Connection: TIMEOUT { hostname: '192.168.1.100', port: 1234, duration: '5000ms' }
```

**Diagnosis:** Network routing issue

- **Cause:** Firewall, network segmentation, or host unreachable
- **Solution:**
    - Check firewall rules
    - Verify network connectivity: `ping 192.168.1.100`
    - Check if port is open: `telnet 192.168.1.100 1234`

### 2. HTTP Request Initialization

```
[JAC-DEBUG] OpenAiHandler: Initializing {
  baseURL: 'http://localhost:1234/v1',
  hasApiKey: true,
  apiKeyPrefix: 'sk-no-key...',
  timeout: '600000ms',
  disableTlsVerification: false,
  isAzureOpenAi: false,
  isAzureAiInference: false,
  urlHost: 'localhost',
  hasCustomHeaders: false,
  usingCustomFetch: true
}
```

**Key Fields:**

- `baseURL`: Your LLM server URL (verify this is correct)
- `timeout`: Request timeout in milliseconds
- `disableTlsVerification`: Whether SSL verification is disabled (should be `false` for HTTP, can be `true` for self-signed HTTPS)

### 3. Agent Configuration

```
[JAC-DEBUG] fetchWithTimeout: Creating EnvHttpProxyAgent {
  timeoutMs: 600000,
  disableTlsVerification: false,
  proxyEnv: {
    HTTP_PROXY: '(not set)',
    HTTPS_PROXY: '(not set)',
    NO_PROXY: '(not set)'
  },
  agentOptions: {
    headersTimeout: 600000,
    bodyTimeout: 600000,
    tlsRejectUnauthorized: 'ENABLED'
  }
}
```

**Key Fields:**

- `proxyEnv`: Proxy environment variables (should be `(not set)` in air-gapped environments)
- If you see proxy values when you shouldn't, run:
    - Windows: `set HTTP_PROXY=` and `set HTTPS_PROXY=`
    - Linux/Mac: `unset HTTP_PROXY` and `unset HTTPS_PROXY`

### 4. Sending the Request

```
[JAC-DEBUG] fetchWithTimeout: ====== STARTING HTTP REQUEST ======
[JAC-DEBUG] fetchWithTimeout: Request Configuration {
  url: 'http://localhost:1234/v1/chat/completions',
  method: 'POST',
  timeoutMs: '600000ms',
  tlsVerificationDisabled: false,
  tlsSettings: 'SECURE (SSL verification enabled)',
  headers: {
    'User-Agent': 'JAC-Copilot',
    'Content-Type': 'application/json',
    'Authorization': '[REDACTED]'
  },
  hasBody: true,
  bodyType: 'string',
  bodyLength: 1456
}
[JAC-DEBUG] fetchWithTimeout: Request sent at 2026-01-13T10:30:45.123Z
```

**What to check:**

- `url`: Verify this is exactly correct
- `method`: Should be `POST` for chat completions
- `headers`: Should include `Content-Type: application/json`
- `hasBody`: Should be `true` for POST requests

### 5. Response or Error

#### Success Case:

```
[JAC-DEBUG] fetchWithTimeout: ====== RESPONSE RECEIVED ======
[JAC-DEBUG] fetchWithTimeout: Response Details {
  url: 'http://localhost:1234/v1/chat/completions',
  status: 200,
  statusText: 'OK',
  ok: true,
  totalDuration: '1250ms',
  fetchDuration: '1248ms',
  headers: {
    'content-type': 'application/json',
    'transfer-encoding': 'chunked'
  }
}
```

#### Failure Case with Diagnosis:

```
[JAC-DEBUG] fetchWithTimeout: ====== REQUEST FAILED ======
[JAC-DEBUG] fetchWithTimeout: Error Details {
  url: 'http://localhost:1234/v1/chat/completions',
  method: 'POST',
  totalDuration: '600523ms',
  fetchDuration: '600521ms',
  timeoutSetting: '600000ms',
  didTimeout: true,
  errorName: 'HeadersTimeoutError',
  errorMessage: 'Headers Timeout Error',
  errorCode: 'UND_ERR_HEADERS_TIMEOUT',
  errorCause: undefined,
  errorType: 'HeadersTimeoutError'
}
```

### 6. Automatic Diagnosis

The system will provide diagnostic suggestions based on the error:

```
[JAC-DEBUG] fetchWithTimeout: DIAGNOSIS: HeadersTimeoutError
[JAC-DEBUG]   This means the request was sent but the server did not respond with headers within the timeout period.
[JAC-DEBUG]   Possible causes:
[JAC-DEBUG]   1. Server is not running or not responding
[JAC-DEBUG]   2. Network routing issue (firewall, network segmentation)
[JAC-DEBUG]   3. Server is overloaded and cannot respond in time
[JAC-DEBUG]   4. Wrong port or hostname
[JAC-DEBUG]   5. Proxy intercepting/blocking the request
```

## Common Error Patterns

### Error: HeadersTimeoutError

**What it means:** Request was sent but server didn't respond in time

**Common causes:**

1. **Server not running** - Verify with `curl http://localhost:1234/v1/models`
2. **Network black hole** - Request goes nowhere due to routing
3. **Firewall** - Blocking the response packets
4. **Wrong configuration** - Check URL, port, protocol (http vs https)

**How to diagnose:**

```bash
# Check if server is listening
netstat -an | grep 1234

# Try manual request
curl -v http://localhost:1234/v1/models

# Check if process is running
ps aux | grep lmstudio  # or ollama, or your LLM server
```

### Error: ECONNREFUSED

**What it means:** Connection actively refused by the host

**Common causes:**

1. **Server not running**
2. **Wrong port number**
3. **Server only listening on specific interface**

**How to fix:**

```bash
# Start your LLM server (example for LM Studio)
# Make sure it's set to listen on 0.0.0.0:1234, not 127.0.0.1:1234

# Verify it's listening
curl http://localhost:1234/v1/models

# If using IP address, make sure server binds to that interface
```

### Error: ENOTFOUND

**What it means:** DNS lookup failed

**Common causes:**

1. **Typo in hostname**
2. **DNS not configured in air-gapped environment**
3. **Hostname doesn't exist**

**How to fix:**

- Use IP address instead of hostname
- Add entry to hosts file:
    ```
    # Windows: C:\Windows\System32\drivers\etc\hosts
    # Linux/Mac: /etc/hosts
    192.168.1.100  myserver.local
    ```

### Error: ETIMEDOUT

**What it means:** TCP connection attempt timed out

**Common causes:**

1. **Host unreachable** (network routing)
2. **Firewall blocking**
3. **Wrong IP address**

**How to fix:**

```bash
# Test basic connectivity
ping 192.168.1.100

# Test port connectivity
telnet 192.168.1.100 1234
# or
nc -zv 192.168.1.100 1234
```

## Step-by-Step Troubleshooting

### Step 1: Verify Pre-flight Check

Look for DNS and TCP connection results in the logs. If either fails, fix that first before proceeding.

### Step 2: Check Configuration

Verify in the logs:

- `baseURL` is correct
- `timeout` is reasonable (at least 60000ms for slow models)
- No unwanted proxy settings
- TLS verification settings match your setup (disable for self-signed certs)

### Step 3: Monitor Request Timing

- If `didTimeout: true`, increase the timeout setting
- If request fails immediately (< 100ms), likely connection refused
- If request hangs then times out, likely network routing issue

### Step 4: Test Manually

```bash
# Test with curl
curl -X POST http://localhost:1234/v1/chat/completions \
  -H "Content-Type: application/json" \
  -d '{
    "model": "local-model",
    "messages": [{"role": "user", "content": "Hello"}],
    "stream": true
  }'
```

If curl works but MAI Copilot doesn't, there may be a configuration mismatch.

## Configuration Settings

### Increase Timeout

In VSCode settings, search for:

- `Kilo Code: Api Request Timeout` - Set to higher value (e.g., 600000 = 10 minutes)

### Disable TLS Verification (for self-signed certificates)

- `Kilo Code: Api Disable Tls Verification` - Enable this for HTTPS with self-signed certs

### Check Base URL

- Make sure it ends with `/v1` for OpenAI-compatible APIs
- Don't include `/chat/completions` in the base URL

## Example: Working Configuration

### LM Studio

```
Provider: OpenAI Compatible
Base URL: http://localhost:1234/v1
API Key: sk-no-key-required (or any string)
Model: local-model
```

### Ollama

```
Provider: OpenAI Compatible
Base URL: http://localhost:11434/v1
API Key: ollama (or any string)
Model: llama2
```

### Text Generation WebUI

```
Provider: OpenAI Compatible
Base URL: http://localhost:5000/v1
API Key: (any string)
Model: (model name)
```

## Still Having Issues?

If you've tried all the above and still having problems:

1. **Collect full logs**: Copy all `[JAC-DEBUG]` output from the console
2. **Include pre-flight results**: Did DNS and TCP checks pass?
3. **Include manual curl test**: Did curl work?
4. **Include server logs**: What does your LLM server show?
5. **Network environment**: Any proxies, VPNs, or special network configuration?

The combination of pre-flight checks, detailed timing, and automatic diagnosis should help pinpoint the exact issue!
