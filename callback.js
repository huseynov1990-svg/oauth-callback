"use strict";

const redirect = new URL("./", window.location.href).href;
const resource = "https://ai.metricool.com/mcp";
const oauth = "https://app.metricool.com/oauth";
const scope = "mcp:read mcp:write";
const storageKey = "kanaly-metricool-oauth";
const status = document.getElementById("status");
const start = document.getElementById("start");
const returned = new URL(window.location.href);
const fragment = new URLSearchParams(returned.hash.slice(1));
const values = (name) => [...returned.searchParams.getAll(name), ...fragment.getAll(name)];
const codes = values("code");
const states = values("state");
const errors = values("error");

if (returned.search || returned.hash) {
  window.history.replaceState(null, "", returned.pathname);
}

function randomUrlSafe(size) {
  return encode(crypto.getRandomValues(new Uint8Array(size)));
}

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function post(endpoint, body) {
  const response = await fetch(oauth + endpoint, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    headers: {
      "Content-Type": body instanceof URLSearchParams ? "application/x-www-form-urlencoded" : "application/json",
      "Accept": "application/json",
    },
    body: body instanceof URLSearchParams ? body : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`Metricool ${endpoint} вернул HTTP ${response.status}.`);
  }
  try {
    return await response.json();
  } catch {
    throw new Error("Metricool вернул ответ в неожиданном формате.");
  }
}

function authorizationUrl(pending) {
  const query = new URLSearchParams({
    response_type: "code",
    response_mode: "fragment",
    client_id: pending.clientId,
    redirect_uri: redirect,
    state: pending.state,
    code_challenge: pending.challenge,
    code_challenge_method: "S256",
    resource,
    scope,
  });
  return `${oauth}/authorize?${query}`;
}

async function startAuthorization() {
  start.disabled = true;
  try {
    let pending = JSON.parse(sessionStorage.getItem(storageKey));
    if (!pending) {
      const client = await post("/register", {
        client_name: "kanaly Cartopolis",
        redirect_uris: [redirect],
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
        token_endpoint_auth_method: "none",
        scope,
      });
      if (!client.client_id || (client.token_endpoint_auth_method && client.token_endpoint_auth_method !== "none")) {
        throw new Error("Metricool не зарегистрировал публичный OAuth-клиент.");
      }
      const verifier = randomUrlSafe(48);
      const challenge = encode(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
      pending = {clientId: client.client_id, verifier, challenge, state: randomUrlSafe(32)};
      sessionStorage.setItem(storageKey, JSON.stringify(pending));
    }
    window.location.assign(authorizationUrl(pending));
  } catch (error) {
    status.textContent = error.message;
    start.disabled = false;
  }
}

function copyButton(button, field, getValue, message) {
  button.addEventListener("click", async () => {
    const value = getValue();
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = message;
    } catch {
      field.value = value;
      field.hidden = false;
      field.select();
      status.textContent = "Выдели и скопируй значение из поля.";
    }
  });
}

async function completeAuthorization(pending) {
  sessionStorage.removeItem(storageKey);
  start.hidden = true;
  status.textContent = "Сохраняем результат авторизации в этой вкладке…";
  try {
    if (errors.length || codes.length !== 1 || !codes[0] || states.length !== 1 || states[0] !== pending.state) {
      throw new Error("Metricool не вернул код для этой попытки. Начни вход заново.");
    }
    const tokens = await post("/token", new URLSearchParams({
      grant_type: "authorization_code",
      code: codes[0],
      client_id: pending.clientId,
      redirect_uri: redirect,
      code_verifier: pending.verifier,
      resource,
    }));
    if (typeof tokens.refresh_token !== "string" || !tokens.refresh_token.trim()) {
      throw new Error("Metricool не выдал refresh token для GitHub Actions.");
    }
    const bundle = JSON.stringify({client_id: pending.clientId, refresh_token: tokens.refresh_token});
    document.getElementById("github-setup").hidden = false;
    copyButton(document.getElementById("copy-secret"), document.getElementById("secret-value"),
      () => bundle, "Скопировано. Вставь значение в Secret METRICOOL_MCP_OAUTH в GitHub.");
    status.textContent = "Metricool подключён. Скопируй значение в GitHub, пока эта вкладка открыта.";
  } catch (error) {
    status.textContent = error.message;
    start.hidden = false;
  }
}

start.addEventListener("click", startAuthorization);
const pending = JSON.parse(sessionStorage.getItem(storageKey));
if (pending && (codes.length || errors.length || states.length)) {
  void completeAuthorization(pending);
} else if (errors.length) {
  status.textContent = "Metricool отклонил запрос. Начни авторизацию заново.";
} else if (codes.length === 1 && codes[0] && states.length === 1 && states[0]) {
  // Preserve the existing terminal-based setup when it initiated the request.
  const callback = document.getElementById("callback");
  callback.value = returned.href;
  start.hidden = true;
  document.getElementById("result").hidden = false;
  status.textContent = "Вставь полный адрес в PowerShell.";
  copyButton(document.getElementById("copy"), callback, () => callback.value, "Адрес скопирован.");
} else if (pending) {
  start.textContent = "Продолжить авторизацию Metricool";
  status.textContent = "Если Metricool открыл панель после входа, вернись сюда в той же вкладке и продолжи авторизацию.";
}
