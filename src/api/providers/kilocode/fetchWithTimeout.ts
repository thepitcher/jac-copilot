import * as undici from "undici"

export const HeadersTimeoutError = undici.errors.HeadersTimeoutError

/**
 * Sanitize headers for logging by masking sensitive values
 */
function sanitizeHeaders(headers: any): any {
	if (!headers) return {}
	const sanitized: any = {}
	const sensitiveKeys = ['authorization', 'api-key', 'x-api-key', 'apikey']

	for (const [key, value] of Object.entries(headers)) {
		const lowerKey = key.toLowerCase()
		if (sensitiveKeys.some(sk => lowerKey.includes(sk))) {
			sanitized[key] = '[REDACTED]'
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
		HTTP_PROXY: process.env.HTTP_PROXY || process.env.http_proxy || '(not set)',
		HTTPS_PROXY: process.env.HTTPS_PROXY || process.env.https_proxy || '(not set)',
		NO_PROXY: process.env.NO_PROXY || process.env.no_proxy || '(not set)',
	}
}

export function fetchWithTimeout(
	timeoutMs: number,
	headers?: Record<string, string>,
	disableTlsVerification?: boolean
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

	console.log('[JAC-DEBUG] fetchWithTimeout: Creating EnvHttpProxyAgent', {
		timeoutMs,
		disableTlsVerification,
		proxyEnv: getProxyEnv(),
	})

	const agent = new undici.EnvHttpProxyAgent(agentOptions)

	return (input, init) => {
		const url = typeof input === 'string' ? input : (input as Request).url
		const method = init?.method || 'GET'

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

		// Log request details
		console.log('[JAC-DEBUG] fetchWithTimeout: Sending request', {
			url,
			method,
			tlsVerificationDisabled: disableTlsVerification === true,
			tlsSettings: disableTlsVerification ? 'INSECURE (SSL verification disabled)' : 'SECURE (SSL verification enabled)',
			headers: sanitizeHeaders(requestInit.headers),
			hasBody: !!init?.body,
			bodyType: init?.body ? typeof init.body : 'none',
		})

		const startTime = Date.now()

		return undici.fetch(input as undici.RequestInfo, requestInit)
			.then((response) => {
				const duration = Date.now() - startTime
				console.log('[JAC-DEBUG] fetchWithTimeout: Response received', {
					url,
					status: response.status,
					statusText: response.statusText,
					duration: `${duration}ms`,
					headers: Object.fromEntries(response.headers.entries()),
				})
				return response as unknown as Response
			})
			.catch((error) => {
				const duration = Date.now() - startTime
				console.error('[JAC-DEBUG] fetchWithTimeout: Request failed', {
					url,
					method,
					duration: `${duration}ms`,
					errorName: error.name,
					errorMessage: error.message,
					errorCode: error.code,
					errorCause: error.cause,
					stack: error.stack?.split('\n').slice(0, 5).join('\n'),
				})
				throw error
			}) as unknown as Promise<Response>
	}
}
