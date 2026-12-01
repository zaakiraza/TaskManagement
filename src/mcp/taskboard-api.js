const SESSION_COOKIE = 'taskboard_session';

function parseResponseBody(text, status) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Taskboard API returned an invalid response (HTTP ${status}).`);
  }
}

function getErrorMessage(body, status) {
  return typeof body?.message === 'string' && body.message
    ? body.message
    : `Taskboard API request failed with HTTP ${status}.`;
}

export class TaskboardApiClient {
  constructor({
    baseUrl = process.env.MCP_API_BASE_URL || 'http://127.0.0.1:8000/api',
    email = process.env.MCP_USER_EMAIL,
    password = process.env.MCP_USER_PASSWORD,
    fetchImpl = globalThis.fetch,
  } = {}) {
    const parsedUrl = new URL(baseUrl);
    if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
      throw new Error('MCP_API_BASE_URL must use HTTP or HTTPS.');
    }
    if (parsedUrl.protocol === 'http:' &&
      !['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname)) {
      throw new Error('Use HTTPS when MCP_API_BASE_URL points to a non-local server.');
    }
    if (typeof fetchImpl !== 'function') {
      throw new Error('This Node.js version does not provide fetch().');
    }

    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.email = email;
    this.password = password;
    this.fetch = fetchImpl;
    this.sessionCookie = null;
  }

  async request(path, query = {}) {
    const url = new URL(`${this.baseUrl}${path}`);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }

    await this.ensureSession();
    let response = await this.sendRequest(url);
    if (response.status === 401) {
      this.sessionCookie = null;
      await this.login();
      response = await this.sendRequest(url);
    }

    const body = parseResponseBody(await response.text(), response.status);
    if (!response.ok) throw new Error(getErrorMessage(body, response.status));
    return body;
  }

  async ensureSession() {
    if (!this.sessionCookie) await this.login();
  }

  async login() {
    if (!this.email || !this.password) {
      throw new Error('Set MCP_USER_EMAIL and MCP_USER_PASSWORD in backend/.env to use Kanboard tools.');
    }

    const response = await this.fetch(`${this.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: this.email, password: this.password }),
      signal: AbortSignal.timeout(10_000),
    });
    const body = parseResponseBody(await response.text(), response.status);
    if (!response.ok) throw new Error(`MCP sign-in failed: ${getErrorMessage(body, response.status)}`);

    const cookieHeaders = typeof response.headers.getSetCookie === 'function'
      ? response.headers.getSetCookie()
      : [response.headers.get('set-cookie') || ''];
    const cookie = cookieHeaders
      .map((header) => header.split(';', 1)[0])
      .find((header) => header.startsWith(`${SESSION_COOKIE}=`));

    if (!cookie) throw new Error('Taskboard sign-in succeeded but no session cookie was returned.');
    this.sessionCookie = cookie;
  }

  async sendRequest(url) {
    return this.fetch(url, {
      headers: {
        accept: 'application/json',
        cookie: this.sessionCookie,
      },
      signal: AbortSignal.timeout(10_000),
    });
  }
}
