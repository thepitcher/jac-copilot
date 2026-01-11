// Debug script to test LLM connection
// Run with: node debug-llm-connection.js

const undici = require('undici');

const BASE_URL = 'http://jacllm.mycompanyinternaldomain.ae/api';
const API_KEY = 'your-api-key-here';  // Replace with your actual API key

async function testConnection() {
    console.log('Testing connection to:', BASE_URL);
    console.log('Environment proxy variables:');
    console.log('  HTTP_PROXY:', process.env.HTTP_PROXY || '(not set)');
    console.log('  HTTPS_PROXY:', process.env.HTTPS_PROXY || '(not set)');
    console.log('  NO_PROXY:', process.env.NO_PROXY || '(not set)');
    console.log();

    // Test 1: Simple fetch
    console.log('Test 1: Simple undici fetch...');
    try {
        const response = await undici.fetch(`${BASE_URL}/models`, {
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            }
        });
        console.log('✓ Status:', response.status);
        const data = await response.text();
        console.log('✓ Response preview:', data.substring(0, 200));
    } catch (error) {
        console.error('✗ Error:', error.message);
        console.error('  Code:', error.code);
        console.error('  Cause:', error.cause);
    }
    console.log();

    // Test 2: With EnvHttpProxyAgent
    console.log('Test 2: Using EnvHttpProxyAgent (like the extension)...');
    try {
        const agent = new undici.EnvHttpProxyAgent({
            headersTimeout: 600000,
            bodyTimeout: 600000,
        });

        const response = await undici.fetch(`${BASE_URL}/models`, {
            headers: {
                'Authorization': `Bearer ${API_KEY}`,
                'Content-Type': 'application/json'
            },
            dispatcher: agent
        });
        console.log('✓ Status:', response.status);
        const data = await response.text();
        console.log('✓ Response preview:', data.substring(0, 200));
    } catch (error) {
        console.error('✗ Error:', error.message);
        console.error('  Code:', error.code);
        console.error('  Cause:', error.cause);
        if (error.stack) {
            console.error('  Stack:', error.stack.split('\n').slice(0, 5).join('\n'));
        }
    }
    console.log();

    // Test 3: DNS resolution
    console.log('Test 3: DNS resolution...');
    const dns = require('dns');
    const hostname = 'jacllm.mycompanyinternaldomain.ae';
    dns.lookup(hostname, (err, address, family) => {
        if (err) {
            console.error('✗ DNS lookup failed:', err.message);
        } else {
            console.log(`✓ ${hostname} resolves to ${address} (IPv${family})`);
        }
    });
}

testConnection().catch(console.error);
