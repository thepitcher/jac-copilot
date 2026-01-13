# DNS Resolution Issue: Ping Works but VS Code/MAI Copilot Fails

## Problem Description

You can successfully ping your LLM server hostname from the command line, but MAI Copilot in VS Code fails with DNS timeout errors.

**Example:**

```bash
# This works:
ping askmai-stg.tawasul.mil.ae
# Reply from 192.168.1.100: bytes=32 time=5ms TTL=64

# But MAI Copilot logs show:
[JAC-DEBUG] DNS Resolution: FAILED { duration: '5000ms', timedOut: true }
```

## Why This Happens

### Root Cause: Different DNS Resolution Methods

1. **Ping (works):**
    - Uses the operating system's DNS resolver directly
    - On Windows: queries IPv4 by default (`ping -4`)
    - Respects system DNS configuration and cache
    - Fast and optimized for simple lookups

2. **VS Code/Node.js (fails):**
    - Uses Node.js `dns.lookup()` which calls OS's getaddrinfo/GetAddrInfo
    - Queries **both IPv4 and IPv6** (A and AAAA records) by default
    - May not use the same DNS cache as ping
    - Different timeout behavior than command-line tools

### Common Scenarios in Air-Gapped Environments

#### Scenario 1: IPv6 Timeout (Most Common)

- Internal DNS server doesn't have IPv6 records (AAAA)
- DNS server takes 5+ seconds to respond "no IPv6 record"
- IPv4 query succeeds instantly, but IPv6 query hangs
- Node.js waits for both queries → timeout

#### Scenario 2: DNS Server Restrictions

- Corporate/military DNS servers may filter queries by process
- Different query formats between ping and Node.js
- DNS firewall rules that affect certain types of queries

#### Scenario 3: Electron/Chromium DNS Behavior

- VS Code runs on Electron (Chromium engine)
- Chromium has its own DNS resolver
- May not fully respect system DNS settings
- Different behavior than system tools

## Solutions

### Solution 1: Use IP Address (Fastest Fix) ✅

Instead of using the hostname, use the IP address directly:

1. Find the IP address:

    ```bash
    ping askmai-stg.tawasul.mil.ae
    # Note the IP address (e.g., 192.168.1.100)
    ```

2. Update MAI Copilot settings:
    - Old: `https://askmai-stg.tawasul.mil.ae:443/v1`
    - New: `https://192.168.1.100:443/v1`

**Pros:**

- Bypasses DNS entirely
- Works immediately
- No configuration changes needed

**Cons:**

- IP address may change if server is redeployed
- Less readable than hostname

### Solution 2: Add to Hosts File

Map the hostname to IP address in the system hosts file:

**Windows:**

```bash
# Run as Administrator
notepad C:\Windows\System32\drivers\etc\hosts

# Add this line:
192.168.1.100  askmai-stg.tawasul.mil.ae
```

**Linux/Mac:**

```bash
sudo nano /etc/hosts

# Add this line:
192.168.1.100  askmai-stg.tawasul.mil.ae
```

**Pros:**

- Still use hostname in configuration
- Fast resolution (no DNS query needed)
- Works for all applications

**Cons:**

- Requires admin/sudo access
- Must update if IP changes

### Solution 3: Disable IPv6 (If Not Used)

If your network doesn't use IPv6, disable it:

**Windows:**

```powershell
# Check current DNS resolution behavior
nslookup askmai-stg.tawasul.mil.ae

# Disable IPv6 on network adapter (run as Administrator)
Get-NetAdapterBinding -ComponentID ms_tcpip6 | Disable-NetAdapterBinding
```

**Linux:**

```bash
# Temporarily disable IPv6
sudo sysctl -w net.ipv6.conf.all.disable_ipv6=1
```

**Pros:**

- Fixes the issue for all applications
- Improves DNS performance if IPv6 is not used

**Cons:**

- Requires admin access
- Affects entire system

### Solution 4: Configure DNS Server

If you control the DNS server, ensure it responds quickly to AAAA queries:

```bash
# Option A: Return empty AAAA record quickly
askmai-stg.tawasul.mil.ae. IN A    192.168.1.100
askmai-stg.tawasul.mil.ae. IN AAAA ::0

# Option B: Configure negative caching
```

## Diagnostic Steps

### Step 1: Verify the Issue

1. Open VS Code Developer Tools (`Ctrl+Shift+I`)
2. Go to Console tab
3. Filter by `JAC-DEBUG`
4. Send a message to MAI Copilot
5. Look for DNS Resolution logs

**If you see:**

```
[JAC-DEBUG] DNS Resolution: Starting IPv4-only lookup
[JAC-DEBUG] DNS Resolution: IPv4-only lookup failed { timedOut: true }
```

→ This confirms the DNS timeout issue

### Step 2: Test DNS Resolution Methods

**Test 1: System ping (IPv4 only)**

```bash
ping -4 askmai-stg.tawasul.mil.ae
```

**Test 2: DNS query with IPv4 and IPv6**

```bash
# Windows
nslookup askmai-stg.tawasul.mil.ae

# Linux/Mac
dig askmai-stg.tawasul.mil.ae A
dig askmai-stg.tawasul.mil.ae AAAA
```

**Test 3: Check DNS servers**

```bash
# Windows
ipconfig /all | findstr "DNS"

# Linux
cat /etc/resolv.conf

# Mac
scutil --dns
```

### Step 3: Time the DNS Queries

```bash
# Windows PowerShell
Measure-Command { nslookup askmai-stg.tawasul.mil.ae }

# Linux/Mac
time nslookup askmai-stg.tawasul.mil.ae
```

**If the AAAA query takes 5+ seconds** → IPv6 timeout issue (use Solution 1 or 2)

### Step 4: Check Network Configuration

```bash
# Windows - Check if IPv6 is enabled
ipconfig /all | findstr "IPv6"

# Linux - Check IPv6 status
ip -6 addr show
```

## Understanding the New Debug Logs

With the updated MAI Copilot, you'll see detailed DNS diagnostics:

### Success Scenario (IPv4 works):

```
[JAC-DEBUG] DNS Resolution: Starting IPv4-only lookup (family: 4)
[JAC-DEBUG] DNS Resolution: SUCCESS (IPv4-only) {
  hostname: 'askmai-stg.tawasul.mil.ae',
  addresses: ['192.168.1.100'],
  duration: '12ms',
  method: 'IPv4-only'
}
```

### Timeout Scenario (IPv4 times out):

```
[JAC-DEBUG] DNS Resolution: Starting IPv4-only lookup (family: 4)
[JAC-DEBUG] DNS Resolution: FAILED - IPv4 lookup timed out
[JAC-DEBUG] DNS Resolution: TIMEOUT DIAGNOSIS
[JAC-DEBUG]   DNS server is taking too long to respond (>5000ms)
[JAC-DEBUG]   This often happens in air-gapped environments when:
[JAC-DEBUG]   1. DNS server is slow or unreachable
[JAC-DEBUG]   4. VS Code/Node.js DNS resolution differs from system DNS (ping works but this fails)
```

### Fallback Scenario (IPv4 fails, trying full lookup):

```
[JAC-DEBUG] DNS Resolution: IPv4-only lookup failed { error: 'ENOTFOUND' }
[JAC-DEBUG] DNS Resolution: Trying full lookup (IPv4 + IPv6)
[JAC-DEBUG] DNS Resolution: SUCCESS (full lookup)
```

## Technical Deep Dive

### Why Ping Behaves Differently

1. **Ping's DNS resolution:**

    ```c
    // Simplified: ping uses basic OS resolver
    getaddrinfo("hostname", NULL, &hints, &result)
    // With hints.ai_family = AF_INET (IPv4 only on Windows)
    ```

2. **Node.js DNS resolution:**
    ```javascript
    // Node.js queries both address families
    dns.lookup(hostname, { all: true }, callback)
    // Internally calls getaddrinfo with AF_UNSPEC (both IPv4 and IPv6)
    ```

### DNS Query Timeline

**Ping (fast):**

```
0ms:   Send A query (IPv4)
10ms:  Receive response
       → Total: 10ms
```

**Node.js without fix (slow):**

```
0ms:    Send A query (IPv4) and AAAA query (IPv6)
10ms:   A query returns (IPv4 address)
        Still waiting for AAAA query...
5000ms: AAAA query times out
        → Total: 5000ms (timeout)
```

**Node.js with our fix (fast):**

```
0ms:   Send A query only (IPv4)
10ms:  Receive response
       → Total: 10ms
```

## Related Environment Variables

Check these environment variables that might affect DNS:

```bash
# Windows
echo %DNS_SERVER%
echo %NO_PROXY%

# Linux/Mac
echo $DNS_SERVER
echo $NO_PROXY
printenv | grep -i dns
```

## Testing the Fix

After applying Solution 1 or 2:

1. Reload VS Code completely
2. Open Developer Tools (`Ctrl+Shift+I`)
3. Filter console by `JAC-DEBUG`
4. Send a message to MAI Copilot
5. Verify you see:
    ```
    [JAC-DEBUG] DNS Resolution: SUCCESS
    [JAC-DEBUG] Pre-flight Check: ✅ PASSED
    ```

## Contact

If none of these solutions work, please provide:

1. Full `[JAC-DEBUG]` logs from VS Code Developer Tools
2. Output of `ping -4 hostname`
3. Output of `nslookup hostname`
4. Output of `ipconfig /all` (Windows) or `cat /etc/resolv.conf` (Linux)

This will help diagnose the specific issue in your environment.
