import * as undici from "undici"
import * as dns from "dns"
import * as net from "net"
import { promisify } from "util"

export const HeadersTimeoutError = undici.errors.HeadersTimeoutError

const dnsLookup = promisify(dns.lookup)

/**
 * Sanitize headers for logging by masking sensitive values
 */
function sanitizeHeaders(headers: any): any {
	if (!headers) return {}
	const sanitized: any = {}
	const sensitiveKeys = ["authorization", "api-key", "x-api-key", "apikey"]

	for (const [key, value] of Object.entries(headers)) {
		const lowerKey = key.toLowerCase()
		if (sensitiveKeys.some((sk) => lowerKey.includes(sk))) {
			sanitized[key] = "[REDACTED]"
		} else {
			sanitized[key] = value
		}
	}
	return sanitized
}

/**
 * Extract environment proxy settings for debugging
 */
function getProxyEnv() {
	return {
		HTTP_PROXY: process.env.HTTP_PROXY || process.env.http_proxy || "(not set)",
		HTTPS_PROXY: process.env.HTTPS_PROXY || process.env.https_proxy || "(not set)",
		NO_PROXY: process.env.NO_PROXY || process.env.no_proxy || "(not set)",
	}
}

/**
 * Parse URL to extract hostname and port
 */
function parseUrl(url: string): { hostname: string; port: number; protocol: string } | null {
	try {
		const parsed = new URL(url)
		const defaultPort = parsed.protocol === "https:" ? 443 : 80
		return {
			hostname: parsed.hostname,
			port: parsed.port ? parseInt(parsed.port, 10) : defaultPort,
			protocol: parsed.protocol,
		}
	} catch (error) {
		console.error("[JAC-DEBUG] Failed to parse URL", {
			url,
			error: error instanceof Error ? error.message : String(error),
		})
		return null
	}
}

/**
 * Attempt to resolve DNS for the hostname with timeout
 * Tries IPv4-only first (faster in air-gapped environments), then falls back to full resolution
 */
async function checkDnsResolution(
	hostname: string,
	timeoutMs: number = 5000,
): Promise<{
	success: boolean
	addresses?: string[]
	error?: string
	duration: number
	timedOut?: boolean
	method?: string
}> {
	const startTime = Date.now()

	// Try IPv4-only first (most common issue in air-gapped environments is IPv6 timeout)
	console.log("[JAC-DEBUG] DNS Resolution: Starting IPv4-only lookup (family: 4)", {
		hostname,
		timeoutMs: `${timeoutMs}ms`,
	})

	try {
		// Create a timeout promise
		const timeoutPromise = new Promise<never>((_, reject) => {
			setTimeout(() => {
				reject(new Error(`DNS lookup timeout after ${timeoutMs}ms`))
			}, timeoutMs)
		})

		// Try IPv4 only first
		const result = await Promise.race([dnsLookup(hostname, { family: 4 }), timeoutPromise])

		const duration = Date.now() - startTime
		const addresses = [result.address]
		console.log("[JAC-DEBUG] DNS Resolution: SUCCESS (IPv4-only)", {
			hostname,
			addresses,
			duration: `${duration}ms`,
			family: "IPv4",
			method: "IPv4-only lookup",
		})
		return { success: true, addresses, duration, method: "IPv4-only" }
	} catch (ipv4Error) {
		const ipv4Duration = Date.now() - startTime
		const ipv4ErrorMessage = ipv4Error instanceof Error ? ipv4Error.message : String(ipv4Error)
		const ipv4TimedOut = ipv4ErrorMessage.includes("DNS lookup timeout")

		console.warn("[JAC-DEBUG] DNS Resolution: IPv4-only lookup failed", {
			hostname,
			duration: `${ipv4Duration}ms`,
			error: ipv4ErrorMessage,
			errorCode: (ipv4Error as any).code,
			timedOut: ipv4TimedOut,
		})

		// If IPv4-only timed out, don't try full lookup (it will also timeout)
		if (ipv4TimedOut) {
			console.error("[JAC-DEBUG] DNS Resolution: FAILED - IPv4 lookup timed out")
			console.error("[JAC-DEBUG] DNS Resolution: TIMEOUT DIAGNOSIS")
			console.error("[JAC-DEBUG]   DNS server is taking too long to respond (>" + timeoutMs + "ms)")
			console.error("[JAC-DEBUG]   This often happens in air-gapped environments when:")
			console.error("[JAC-DEBUG]   1. DNS server is slow or unreachable")
			console.error("[JAC-DEBUG]   2. DNS queries are being blocked by firewall")
			console.error("[JAC-DEBUG]   3. Hostname requires specific DNS configuration")
			console.error(
				"[JAC-DEBUG]   4. VS Code/Node.js DNS resolution differs from system DNS (ping works but this fails)",
			)
			console.error("[JAC-DEBUG]   Recommended solutions:")
			console.error("[JAC-DEBUG]   - Use IP address instead of hostname in base URL (fastest fix)")
			console.error("[JAC-DEBUG]   - Add hostname to hosts file:")
			console.error("[JAC-DEBUG]     Windows: C:\\Windows\\System32\\drivers\\etc\\hosts")
			console.error("[JAC-DEBUG]     Linux/Mac: /etc/hosts")
			console.error(
				"[JAC-DEBUG]   - Check DNS server with: ipconfig /all (Windows) or cat /etc/resolv.conf (Linux)",
			)
			console.error("[JAC-DEBUG]   - Test DNS: nslookup " + hostname)
			return {
				success: false,
				error: ipv4ErrorMessage,
				duration: ipv4Duration,
				timedOut: true,
				method: "IPv4-only",
			}
		}

		// If IPv4 failed for other reasons (ENOTFOUND, etc), try full resolution with both IPv4 and IPv6
		console.log("[JAC-DEBUG] DNS Resolution: Trying full lookup (IPv4 + IPv6)", { hostname })

		try {
			const remainingTimeout = Math.max(1000, timeoutMs - ipv4Duration) // At least 1 second remaining
			const timeoutPromise = new Promise<never>((_, reject) => {
				setTimeout(() => {
					reject(new Error(`DNS lookup timeout after ${remainingTimeout}ms`))
				}, remainingTimeout)
			})

			const fullResult = await Promise.race([dnsLookup(hostname, { all: true }), timeoutPromise])

			const duration = Date.now() - startTime
			const addresses = fullResult.map((r) => r.address)
			console.log("[JAC-DEBUG] DNS Resolution: SUCCESS (full lookup)", {
				hostname,
				addresses,
				duration: `${duration}ms`,
				families: fullResult.map((r) => (r.family === 4 ? "IPv4" : "IPv6")),
				method: "Full lookup (IPv4+IPv6)",
			})
			return { success: true, addresses, duration, method: "Full (IPv4+IPv6)" }
		} catch (fullError) {
			const duration = Date.now() - startTime
			const errorMessage = fullError instanceof Error ? fullError.message : String(fullError)
			const timedOut = errorMessage.includes("DNS lookup timeout")

			console.error("[JAC-DEBUG] DNS Resolution: FAILED (full lookup)", {
				hostname,
				duration: `${duration}ms`,
				error: errorMessage,
				errorCode: (fullError as any).code,
				timedOut,
				method: "Full lookup (IPv4+IPv6)",
			})

			if (timedOut) {
				console.error("[JAC-DEBUG] DNS Resolution: TIMEOUT DIAGNOSIS")
				console.error("[JAC-DEBUG]   IPv4 failed, then IPv4+IPv6 timed out")
				console.error("[JAC-DEBUG]   This suggests IPv6 DNS queries are timing out")
				console.error("[JAC-DEBUG]   Common in air-gapped environments where IPv6 is not properly configured")
				console.error("[JAC-DEBUG]   Recommended solutions:")
				console.error("[JAC-DEBUG]   - Use IP address instead of hostname")
				console.error("[JAC-DEBUG]   - Add hostname to hosts file")
				console.error("[JAC-DEBUG]   - Disable IPv6 on your network adapter if not used")
			}

			return { success: false, error: errorMessage, duration, timedOut, method: "Full (IPv4+IPv6)" }
		}
	}
}

/**
 * Attempt to establish TCP connection to the target
 */
async function checkTcpConnection(
	hostname: string,
	port: number,
	timeoutMs: number = 5000,
): Promise<{ success: boolean; error?: string; duration: number }> {
	const startTime = Date.now()
	return new Promise((resolve) => {
		console.log("[JAC-DEBUG] TCP Connection: Attempting connection", { hostname, port, timeoutMs })

		const socket = new net.Socket()
		let resolved = false

		const cleanup = () => {
			if (!resolved) {
				resolved = true
				socket.destroy()
			}
		}

		const timeoutHandle = setTimeout(() => {
			if (!resolved) {
				const duration = Date.now() - startTime
				console.error("[JAC-DEBUG] TCP Connection: TIMEOUT", { hostname, port, duration: `${duration}ms` })
				cleanup()
				resolve({ success: false, error: "Connection timeout", duration })
			}
		}, timeoutMs)

		socket.on("connect", () => {
			if (!resolved) {
				const duration = Date.now() - startTime
				console.log("[JAC-DEBUG] TCP Connection: SUCCESS", { hostname, port, duration: `${duration}ms` })
				cleanup()
				clearTimeout(timeoutHandle)
				resolve({ success: true, duration })
			}
		})

		socket.on("error", (error) => {
			if (!resolved) {
				const duration = Date.now() - startTime
				console.error("[JAC-DEBUG] TCP Connection: FAILED", {
					hostname,
					port,
					duration: `${duration}ms`,
					error: error.message,
					errorCode: (error as any).code,
				})
				cleanup()
				clearTimeout(timeoutHandle)
				resolve({ success: false, error: error.message, duration })
			}
		})

		try {
			socket.connect(port, hostname)
		} catch (error) {
			if (!resolved) {
				const duration = Date.now() - startTime
				const errorMessage = error instanceof Error ? error.message : String(error)
				console.error("[JAC-DEBUG] TCP Connection: EXCEPTION", {
					hostname,
					port,
					error: errorMessage,
					duration: `${duration}ms`,
				})
				cleanup()
				clearTimeout(timeoutHandle)
				resolve({ success: false, error: errorMessage, duration })
			}
		}
	})
}

/**
 * Perform comprehensive pre-flight connectivity check
 */
async function preFlightCheck(url: string, timeoutMs: number): Promise<void> {
	console.log("[JAC-DEBUG] Pre-flight Check: Starting", { url, totalTimeoutMs: `${timeoutMs}ms` })
	console.log("[JAC-DEBUG] Pre-flight Check: Environment Info", {
		platform: process.platform,
		nodeVersion: process.version,
		arch: process.arch,
	})

	const parsed = parseUrl(url)
	if (!parsed) {
		console.error("[JAC-DEBUG] Pre-flight Check: Invalid URL")
		return
	}

	const { hostname, port, protocol } = parsed
	console.log("[JAC-DEBUG] Pre-flight Check: Parsed URL", { hostname, port, protocol })

	// Check if hostname is already an IP address
	const isIpAddress = /^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || /^[0-9a-fA-F:]+$/.test(hostname)
	if (isIpAddress) {
		console.log("[JAC-DEBUG] Pre-flight Check: Hostname is already an IP address, skipping DNS resolution", {
			hostname,
		})
	}

	// Step 1: DNS Resolution (use 5 seconds or 1/4 of total timeout, whichever is smaller)
	const dnsTimeout = Math.min(5000, Math.floor(timeoutMs / 4))
	console.log("[JAC-DEBUG] Pre-flight Check: DNS timeout set to", `${dnsTimeout}ms`)

	let resolvedHostname = hostname
	if (!isIpAddress) {
		const dnsResult = await checkDnsResolution(hostname, dnsTimeout)
		if (!dnsResult.success) {
			console.error("[JAC-DEBUG] Pre-flight Check: DNS FAILED - Requests will likely fail")
			if (dnsResult.timedOut) {
				console.error("[JAC-DEBUG] Pre-flight Check: DNS timeout occurred - see diagnostics above")
				console.error("[JAC-DEBUG] Pre-flight Check: ⚠️  RECOMMENDATION: Use IP address instead of hostname")
				console.error('[JAC-DEBUG] Pre-flight Check:    Example: Change "' + hostname + '" to "192.168.x.x"')
			}
			return
		}

		console.log("[JAC-DEBUG] Pre-flight Check: DNS resolved successfully", {
			method: dnsResult.method,
			addresses: dnsResult.addresses?.join(", "),
			duration: `${dnsResult.duration}ms`,
		})

		// Use first resolved address for TCP check
		if (dnsResult.addresses && dnsResult.addresses.length > 0) {
			resolvedHostname = dnsResult.addresses[0]
		}
	}

	// Step 2: TCP Connection (with 5 second timeout or 1/4 of total timeout for pre-flight)
	const tcpTimeout = Math.min(5000, Math.floor(timeoutMs / 4))
	console.log("[JAC-DEBUG] Pre-flight Check: TCP timeout set to", `${tcpTimeout}ms`)

	const tcpResult = await checkTcpConnection(resolvedHostname, port, tcpTimeout)
	if (!tcpResult.success) {
		console.error("[JAC-DEBUG] Pre-flight Check: TCP FAILED - Requests will likely fail")
		return
	}

	console.log("[JAC-DEBUG] Pre-flight Check: ✅ PASSED - All connectivity checks successful", {
		hostname,
		resolvedToIp: resolvedHostname,
		port,
		reachable: true,
	})
}

export function fetchWithTimeout(
	timeoutMs: number,
	headers?: Record<string, string>,
	disableTlsVerification?: boolean,
): typeof fetch {
	const agentOptions: undici.Agent.Options = {
		headersTimeout: timeoutMs,
		bodyTimeout: timeoutMs,
	}

	// Add TLS configuration if verification is disabled
	if (disableTlsVerification) {
		agentOptions.connect = {
			rejectUnauthorized: false,
			// Disable hostname verification
			checkServerIdentity: () => undefined,
		}
	}

	console.log("[JAC-DEBUG] fetchWithTimeout: Creating EnvHttpProxyAgent", {
		timeoutMs,
		disableTlsVerification,
		proxyEnv: getProxyEnv(),
		agentOptions: {
			headersTimeout: agentOptions.headersTimeout,
			bodyTimeout: agentOptions.bodyTimeout,
			tlsRejectUnauthorized: disableTlsVerification ? "DISABLED" : "ENABLED",
		},
	})

	const agent = new undici.EnvHttpProxyAgent(agentOptions)

	// Track if we've run pre-flight check for this session
	let preFlightRun = false
	let preFlightPromise: Promise<void> | null = null

	return (input, init) => {
		const url = typeof input === "string" ? input : (input as Request).url
		const method = init?.method || "GET"

		const requestInit: undici.RequestInit = {
			...(init as undici.RequestInit),
			dispatcher: agent,
		}

		if (headers) {
			requestInit.headers = {
				...(init?.headers || {}),
				...headers,
			}
		}

		// Run pre-flight check on first request
		if (!preFlightRun) {
			preFlightRun = true
			preFlightPromise = preFlightCheck(url, timeoutMs).catch((error) => {
				console.error("[JAC-DEBUG] Pre-flight Check: Exception during check", {
					error: error instanceof Error ? error.message : String(error),
				})
			})
		}

		// Wait for pre-flight check if it's running
		const requestPromise = (preFlightPromise || Promise.resolve()).then(() => {
			// Log request details with enhanced timing
			console.log("[JAC-DEBUG] fetchWithTimeout: ====== STARTING HTTP REQUEST ======")
			console.log("[JAC-DEBUG] fetchWithTimeout: Request Configuration", {
				url,
				method,
				timeoutMs: `${timeoutMs}ms`,
				tlsVerificationDisabled: disableTlsVerification === true,
				tlsSettings: disableTlsVerification
					? "INSECURE (SSL verification disabled)"
					: "SECURE (SSL verification enabled)",
				headers: sanitizeHeaders(requestInit.headers),
				hasBody: !!init?.body,
				bodyType: init?.body ? typeof init.body : "none",
				bodyLength: init?.body ? (typeof init.body === "string" ? init.body.length : "(unknown)") : 0,
			})

			const timings = {
				start: Date.now(),
				preRequest: 0,
				requestSent: 0,
				responseReceived: 0,
				error: 0,
			}

			console.log("[JAC-DEBUG] fetchWithTimeout: Request sent at", new Date().toISOString())
			timings.requestSent = Date.now()

			return undici
				.fetch(input as undici.RequestInfo, requestInit)
				.then((response) => {
					timings.responseReceived = Date.now()

					const totalDuration = timings.responseReceived - timings.start
					const fetchDuration = timings.responseReceived - timings.requestSent

					console.log("[JAC-DEBUG] fetchWithTimeout: ====== RESPONSE RECEIVED ======")
					console.log("[JAC-DEBUG] fetchWithTimeout: Response Details", {
						url,
						status: response.status,
						statusText: response.statusText,
						ok: response.ok,
						totalDuration: `${totalDuration}ms`,
						fetchDuration: `${fetchDuration}ms`,
						headers: Object.fromEntries(response.headers.entries()),
					})

					return response as unknown as Response
				})
				.catch((error) => {
					timings.error = Date.now()
					const totalDuration = timings.error - timings.start
					const fetchDuration = timings.error - timings.requestSent

					console.error("[JAC-DEBUG] fetchWithTimeout: ====== REQUEST FAILED ======")
					console.error("[JAC-DEBUG] fetchWithTimeout: Error Details", {
						url,
						method,
						totalDuration: `${totalDuration}ms`,
						fetchDuration: `${fetchDuration}ms`,
						timeoutSetting: `${timeoutMs}ms`,
						didTimeout: fetchDuration >= timeoutMs,
						errorName: error.name,
						errorMessage: error.message,
						errorCode: (error as any).code,
						errorCause: (error as any).cause,
						errorType: error.constructor.name,
					})

					// Log additional error properties if available
					if (error && typeof error === "object") {
						const errorObj = error as any
						const additionalProps: any = {}
						for (const key of Object.keys(errorObj)) {
							if (!["name", "message", "code", "cause", "stack"].includes(key)) {
								additionalProps[key] = errorObj[key]
							}
						}
						if (Object.keys(additionalProps).length > 0) {
							console.error("[JAC-DEBUG] fetchWithTimeout: Additional Error Properties", additionalProps)
						}
					}

					console.error("[JAC-DEBUG] fetchWithTimeout: Stack Trace", {
						stack: (error as Error).stack?.split("\n").slice(0, 10).join("\n"),
					})

					// Provide diagnostic suggestions based on error type
					if (error.name === "HeadersTimeoutError") {
						console.error("[JAC-DEBUG] fetchWithTimeout: DIAGNOSIS: HeadersTimeoutError")
						console.error(
							"[JAC-DEBUG]   This means the request was sent but the server did not respond with headers within the timeout period.",
						)
						console.error("[JAC-DEBUG]   Possible causes:")
						console.error("[JAC-DEBUG]   1. Server is not running or not responding")
						console.error("[JAC-DEBUG]   2. Network routing issue (firewall, network segmentation)")
						console.error("[JAC-DEBUG]   3. Server is overloaded and cannot respond in time")
						console.error("[JAC-DEBUG]   4. Wrong port or hostname")
						console.error("[JAC-DEBUG]   5. Proxy intercepting/blocking the request")
					} else if ((error as any).code === "ECONNREFUSED") {
						console.error("[JAC-DEBUG] fetchWithTimeout: DIAGNOSIS: ECONNREFUSED")
						console.error("[JAC-DEBUG]   The connection was actively refused by the target host.")
						console.error("[JAC-DEBUG]   Possible causes:")
						console.error("[JAC-DEBUG]   1. Server is not running on the specified port")
						console.error("[JAC-DEBUG]   2. Wrong port number configured")
						console.error("[JAC-DEBUG]   3. Firewall blocking the connection")
					} else if ((error as any).code === "ENOTFOUND") {
						console.error("[JAC-DEBUG] fetchWithTimeout: DIAGNOSIS: ENOTFOUND")
						console.error("[JAC-DEBUG]   DNS resolution failed - hostname could not be resolved.")
						console.error("[JAC-DEBUG]   Possible causes:")
						console.error("[JAC-DEBUG]   1. Hostname is incorrect or does not exist")
						console.error("[JAC-DEBUG]   2. DNS server is not configured or not accessible")
						console.error("[JAC-DEBUG]   3. Air-gapped environment without proper DNS configuration")
					} else if ((error as any).code === "ETIMEDOUT") {
						console.error("[JAC-DEBUG] fetchWithTimeout: DIAGNOSIS: ETIMEDOUT")
						console.error(
							"[JAC-DEBUG]   TCP connection timeout - could not establish connection to the host.",
						)
						console.error("[JAC-DEBUG]   Possible causes:")
						console.error("[JAC-DEBUG]   1. Host is unreachable (network routing issue)")
						console.error("[JAC-DEBUG]   2. Firewall blocking outbound connections")
						console.error("[JAC-DEBUG]   3. Host is down or not responding")
					}

					throw error
				})
		})

		return requestPromise as unknown as Promise<Response>
	}
}
