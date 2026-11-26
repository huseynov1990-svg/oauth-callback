"use strict";

const returned = new URL(window.location.href);
const query = returned.searchParams;
const fragment = new URLSearchParams(returned.hash.slice(1));
const status = document.getElementById("status");
const callback = document.getElementById("callback");

if (returned.search || returned.hash) {
  // Keep the one-time code out of the address bar and the current history entry.
  window.history.replaceState(null, "", returned.pathname);
}

const errors = [...query.getAll("error"), ...fragment.getAll("error")];
const codes = [...query.getAll("code"), ...fragment.getAll("code")];
const states = [...query.getAll("state"), ...fragment.getAll("state")];
if (errors.length) {
  status.textContent = "Metricool отклонил запрос. Запусти авторизацию заново и проверь, что доступ одобрен.";
} else if (codes.length === 1 && codes[0] && states.length === 1 && states[0]) {
  callback.value = returned.href;
  document.getElementById("result").hidden = false;
  status.textContent = "Скопируй адрес и вставь его в окно PowerShell, где запущен скрипт.";
  document.getElementById("copy").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(callback.value);
      status.textContent = "Адрес скопирован. Вставь его в PowerShell и нажми Enter.";
    } catch {
      callback.select();
      status.textContent = "Нажми Ctrl+C, затем вставь адрес в PowerShell.";
    }
  });
} else {
  status.textContent = "Открой ссылку авторизации из скрипта PowerShell и одобри доступ в Metricool.";
}
