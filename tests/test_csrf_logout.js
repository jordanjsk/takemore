/**
 * Tests automatisés – Corrections CSRF & Déconnexion (Phase 2)
 *
 * Ces tests s'exécutent dans Node.js avec vm, sans navigateur ni serveur réel.
 * Ils vérifient la logique JavaScript côté frontend uniquement.
 * On extrait les fonctions ciblées au lieu de charger tout script.js.
 *
 * Tests nécessitant PostgreSQL réel : marqués SKIP avec explication.
 */

'use strict';
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Extract the targeted functions from script.js using regex,
 * so we don't need a full DOM mock for the entire file.
 */
function extractTargetedCode() {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'frontend', 'script.js'),
        'utf-8'
    );

    // Extract isCsrfErrorResponse (function declaration)
    const csrfMatch = src.match(/function isCsrfErrorResponse\([\s\S]*?\n\}/);
    if (!csrfMatch) throw new Error('Cannot extract isCsrfErrorResponse');

    // Extract refreshCsrfToken (async function)
    const refreshMatch = src.match(/async function refreshCsrfToken\(\)[\s\S]*?\n\}/);
    if (!refreshMatch) throw new Error('Cannot extract refreshCsrfToken');

    // Extract isLoggingOut + logout
    const logoutMatch = src.match(/let isLoggingOut[\s\S]*?async function logout\(\)[\s\S]*?\n\}/);
    if (!logoutMatch) throw new Error('Cannot extract logout');

    return [csrfMatch[0], refreshMatch[0], logoutMatch[0]].join('\n\n');
}

function buildSandbox(overrides = {}) {
    const storage = {};
    const sandbox = {
        window: {},
        sessionStorage: {
            getItem: (k) => storage[`ss_${k}`] || null,
            setItem: (k, v) => { storage[`ss_${k}`] = v; },
            removeItem: (k) => { delete storage[`ss_${k}`]; },
        },
        console,
        setTimeout,
        clearTimeout,
        Promise,
        // Variables expected by logout()
        currentUser: { id: 42, name: 'Test', role: 'user' },
        currentUserType: 'admin',
        allOrders: [{ id: 1 }],
        allUsers: [{ id: 1 }],
        // UI stubs
        updateAccountButton: () => {},
        closeProfile: () => {},
        showPublicSite: () => {},
        showToast: () => {},
        API_URL: 'http://127.0.0.1:5000/api',
        ...overrides,
    };
    sandbox.window.location = { hostname: 'localhost' };
    return sandbox;
}

function createContext(fetchMockFn, overrides = {}) {
    const sandbox = buildSandbox(overrides);
    // Pass the mock function directly into the sandbox so it can be called without serialization
    sandbox._mockFetchFn = fetchMockFn;
    const ctx = vm.createContext(sandbox);

    // Install fetch wrapper using the _mockFetchFn reference (no .toString())
    const wrapperCode = `
        const originalFetch = _mockFetchFn;
        const fetch = async function(resource, config) {
            if (!config) config = {};
            config.credentials = 'include';
            if (config.method && ['POST', 'PUT', 'DELETE'].includes(config.method.toUpperCase())) {
                const csrfToken = sessionStorage.getItem('csrf_token');
                if (csrfToken) {
                    if (!config.headers) config.headers = {};
                    config.headers['X-CSRFToken'] = csrfToken;
                }
            }
            return originalFetch(resource, config);
        };
    `;
    vm.runInContext(wrapperCode, ctx);

    // Load the extracted functions
    const code = extractTargetedCode();
    vm.runInContext(code, ctx);

    return { ctx, sandbox };
}

// ══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 1: isCsrfErrorResponse
// ══════════════════════════════════════════════════════════════════════════════

async function test_csrf_detection_json_code() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const body = JSON.stringify({ error: 'Token CSRF invalide', code: 'CSRF_ERROR' });
    const result = vm.runInContext(
        `isCsrfErrorResponse(400, ${JSON.stringify(body)})`,
        ctx
    );
    assert.strictEqual(result, true, 'Should detect CSRF_ERROR code');
    console.log('  ✓ T1a: JSON CSRF_ERROR code détecté');
}

async function test_csrf_detection_legacy_text() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const body = JSON.stringify({ error: 'The CSRF token is missing.', message: '' });
    const result = vm.runInContext(
        `isCsrfErrorResponse(400, ${JSON.stringify(body)})`,
        ctx
    );
    assert.strictEqual(result, true, 'Should detect legacy csrf text');
    console.log('  ✓ T1b: Texte CSRF legacy détecté');
}

async function test_csrf_no_false_positive_empty() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const result = vm.runInContext(`isCsrfErrorResponse(400, '')`, ctx);
    assert.strictEqual(result, false, 'Empty body should not be CSRF');
    console.log('  ✓ T1c: Corps vide → pas de faux positif CSRF');
}

async function test_csrf_no_false_positive_unrelated_400() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const body = JSON.stringify({ error: 'Email invalide' });
    const result = vm.runInContext(
        `isCsrfErrorResponse(400, ${JSON.stringify(body)})`,
        ctx
    );
    assert.strictEqual(result, false, 'Non-CSRF 400 should not match');
    console.log('  ✓ T1d: Erreur 400 non-CSRF → pas de match');
}

async function test_csrf_no_false_positive_html() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const result = vm.runInContext(
        `isCsrfErrorResponse(400, '<html>Bad Request</html>')`,
        ctx
    );
    assert.strictEqual(result, false, 'Non-JSON HTML should not match');
    console.log('  ✓ T1e: HTML non-JSON sans csrf → pas de match');
}

async function test_csrf_null_body() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const result = vm.runInContext(`isCsrfErrorResponse(400, null)`, ctx);
    assert.strictEqual(result, false, 'null body should not be CSRF');
    console.log('  ✓ T1f: Corps null → pas de faux positif');
}

async function test_csrf_200_with_csrf_text() {
    const noopFetch = async () => ({ ok: true, status: 200, text: async () => '{}', json: async () => ({}) });
    const { ctx } = createContext(noopFetch);
    const body = JSON.stringify({ code: 'CSRF_ERROR' });
    const result = vm.runInContext(
        `isCsrfErrorResponse(200, ${JSON.stringify(body)})`,
        ctx
    );
    assert.strictEqual(result, false, 'HTTP 200 should never be CSRF error');
    console.log('  ✓ T1g: HTTP 200 avec code CSRF_ERROR → pas de match');
}

// ══════════════════════════════════════════════════════════════════════════════
// TEST GROUP 2: logout()
// ══════════════════════════════════════════════════════════════════════════════

async function test_logout_success() {
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            return {
                ok: true, status: 200,
                text: async () => JSON.stringify({ csrf_token: 'new_token_abc' }),
                json: async () => ({ csrf_token: 'new_token_abc' }),
            };
        }
        const body = JSON.stringify({ success: true, message: 'Déconnecté' });
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
    };

    const { ctx, sandbox } = createContext(mockFn);
    sandbox.sessionStorage.setItem('csrf_token', 'valid_token');

    await vm.runInContext(`logout()`, ctx);

    assert.strictEqual(sandbox.currentUser, null, 'currentUser should be null');
    assert.strictEqual(sandbox.currentUserType, 'user', 'currentUserType should be user');
    assert.strictEqual(JSON.stringify(sandbox.allOrders), '[]', 'allOrders should be empty');
    assert.strictEqual(JSON.stringify(sandbox.allUsers), '[]', 'allUsers should be empty');
    console.log('  ✓ T2a: Déconnexion réussie — état nettoyé');
}

async function test_logout_csrf_expired_then_retry() {
    const csrfErrorBody = JSON.stringify({ error: 'Token CSRF invalide ou expiré', code: 'CSRF_ERROR' });
    // Use a shared mutable state object that the mock can close over
    const state = { postCount: 0 };
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            return {
                ok: true, status: 200,
                text: async () => JSON.stringify({ csrf_token: 'refreshed_token' }),
                json: async () => ({ csrf_token: 'refreshed_token' }),
            };
        }
        state.postCount++;
        if (state.postCount <= 1) {
            return {
                ok: false, status: 400,
                text: async () => csrfErrorBody,
                json: async () => JSON.parse(csrfErrorBody),
            };
        }
        const ok = JSON.stringify({ success: true, message: 'OK' });
        return { ok: true, status: 200, text: async () => ok, json: async () => JSON.parse(ok) };
    };

    const { ctx, sandbox } = createContext(mockFn);
    sandbox.sessionStorage.setItem('csrf_token', 'expired_token');

    await vm.runInContext(`logout()`, ctx);

    assert.strictEqual(sandbox.currentUser, null, 'Should be logged out after retry');
    console.log('  ✓ T2b: Token expiré → renouvellement → retry réussit');
}

async function test_logout_csrf_refresh_failure() {
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            return {
                ok: false, status: 500,
                text: async () => 'Internal Server Error',
                json: async () => { throw new Error('not json'); },
            };
        }
        const ok = JSON.stringify({ success: true });
        return { ok: true, status: 200, text: async () => ok, json: async () => JSON.parse(ok) };
    };

    const { ctx, sandbox } = createContext(mockFn);
    // No CSRF token → refreshCsrfToken will be called and will fail
    sandbox.sessionStorage.removeItem('csrf_token');

    await vm.runInContext(`logout()`, ctx);

    assert.notStrictEqual(sandbox.currentUser, null, 'User should still be logged in');
    assert.deepStrictEqual(sandbox.currentUser, { id: 42, name: 'Test', role: 'user' });
    console.log('  ✓ T2c: Échec renouvellement CSRF → état préservé');
}

async function test_logout_200_no_json() {
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            return {
                ok: true, status: 200,
                text: async () => JSON.stringify({ csrf_token: 'tok' }),
                json: async () => ({ csrf_token: 'tok' }),
            };
        }
        return {
            ok: true, status: 200,
            text: async () => '<html>OK</html>',
            json: async () => { throw new Error('not json'); },
        };
    };

    const { ctx, sandbox } = createContext(mockFn);
    sandbox.sessionStorage.setItem('csrf_token', 'tok');

    await vm.runInContext(`logout()`, ctx);

    assert.notStrictEqual(sandbox.currentUser, null, 'User should remain logged in');
    console.log('  ✓ T2d: HTTP 200 sans JSON valide → état préservé');
}

async function test_logout_200_success_false() {
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            return {
                ok: true, status: 200,
                text: async () => JSON.stringify({ csrf_token: 'tok' }),
                json: async () => ({ csrf_token: 'tok' }),
            };
        }
        const body = JSON.stringify({ success: false, error: 'Session manquante' });
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
    };

    const { ctx, sandbox } = createContext(mockFn);
    sandbox.sessionStorage.setItem('csrf_token', 'tok');

    await vm.runInContext(`logout()`, ctx);

    assert.notStrictEqual(sandbox.currentUser, null, 'User should remain logged in');
    console.log('  ✓ T2e: HTTP 200 + success=false → état préservé');
}

async function test_logout_no_double_click() {
    const state = { postCalls: 0 };
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            return {
                ok: true, status: 200,
                text: async () => JSON.stringify({ csrf_token: 'tok' }),
                json: async () => ({ csrf_token: 'tok' }),
            };
        }
        state.postCalls++;
        await new Promise(r => setTimeout(r, 50));
        const body = JSON.stringify({ success: true });
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
    };

    const { ctx, sandbox } = createContext(mockFn);
    sandbox.sessionStorage.setItem('csrf_token', 'tok');

    const p1 = vm.runInContext(`logout()`, ctx);
    const p2 = vm.runInContext(`logout()`, ctx);
    await Promise.all([p1, p2]);

    assert.strictEqual(state.postCalls, 1, 'Should only send one POST');
    console.log('  ✓ T2f: Double-clic → un seul POST envoyé');
}

async function test_logout_then_login_possible() {
    const state = { csrfRefreshCalls: 0 };
    const mockFn = async (url, config) => {
        if (typeof url === 'string' && url.includes('/csrf-token')) {
            state.csrfRefreshCalls++;
            return {
                ok: true, status: 200,
                text: async () => JSON.stringify({ csrf_token: `fresh_${state.csrfRefreshCalls}` }),
                json: async () => ({ csrf_token: `fresh_${state.csrfRefreshCalls}` }),
            };
        }
        const body = JSON.stringify({ success: true, message: 'Déconnecté' });
        return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) };
    };

    const { ctx, sandbox } = createContext(mockFn);
    sandbox.sessionStorage.setItem('csrf_token', 'old_tok');

    await vm.runInContext(`logout()`, ctx);

    const tokenAfter = sandbox.sessionStorage.getItem('csrf_token');
    assert.ok(tokenAfter, 'CSRF token should be present after logout');
    assert.ok(tokenAfter.startsWith('fresh_'), 'Token should be freshly fetched');
    assert.strictEqual(sandbox.currentUser, null, 'User should be null');
    console.log('  ✓ T2g: Après déconnexion → nouveau token CSRF disponible pour reconnexion');
}

// ══════════════════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════════════════

(async () => {
    let passed = 0;
    let failed = 0;

    const tests = [
        ['isCsrfErrorResponse — JSON CSRF_ERROR', test_csrf_detection_json_code],
        ['isCsrfErrorResponse — legacy text', test_csrf_detection_legacy_text],
        ['isCsrfErrorResponse — empty body', test_csrf_no_false_positive_empty],
        ['isCsrfErrorResponse — unrelated 400', test_csrf_no_false_positive_unrelated_400],
        ['isCsrfErrorResponse — HTML body', test_csrf_no_false_positive_html],
        ['isCsrfErrorResponse — null body', test_csrf_null_body],
        ['isCsrfErrorResponse — HTTP 200', test_csrf_200_with_csrf_text],
        ['logout — success', test_logout_success],
        ['logout — CSRF expired + retry', test_logout_csrf_expired_then_retry],
        ['logout — CSRF refresh failure', test_logout_csrf_refresh_failure],
        ['logout — 200 no JSON', test_logout_200_no_json],
        ['logout — 200 success=false', test_logout_200_success_false],
        ['logout — double click', test_logout_no_double_click],
        ['logout — reconnection possible', test_logout_then_login_possible],
    ];

    console.log('\n═══ Tests CSRF & Déconnexion (Phase 2) ═══\n');

    for (const [name, fn] of tests) {
        try {
            await fn();
            passed++;
        } catch (err) {
            failed++;
            console.log(`  ✗ ${name}: ${err.message}`);
        }
    }

    console.log(`\n═══ Résultat : ${passed} passés, ${failed} échoués ═══\n`);

    // Skipped tests that need real PostgreSQL
    console.log('═══ Tests NON EXÉCUTÉS (nécessitent PostgreSQL réel) ═══');
    console.log('  ⊘ Inscription réussie (register → INSERT → session)');
    console.log('  ⊘ Inscription email déjà utilisé (register → IntegrityError → 400)');
    console.log('  ⊘ Exception PostgreSQL pendant inscription → conn.close() dans finally');
    console.log('  ⊘ Logout serveur réel → session.clear() → HTTP 200 JSON');
    console.log('  ⊘ Gestionnaire CSRFError → JSON 400 avec code CSRF_ERROR');
    console.log('  Raison : ces tests requièrent Flask + psycopg2 + PostgreSQL en cours d\'exécution.\n');

    process.exit(failed > 0 ? 1 : 0);
})();
