
const form = document.querySelector("#account");
const statusLine = document.querySelector("#status");
form.addEventListener("submit", async event => {
  event.preventDefault();
  const action = event.submitter?.value || "login";
  const username = form.elements.username.value.trim();
  const password = form.elements.password.value;
  if (new TextEncoder().encode(password).length > 72) {
    statusLine.textContent = "密碼超過 72 位元組，請縮短後重試。";
    return;
  }
  const buttons = form.querySelectorAll("button");
  buttons.forEach(button => button.disabled = true);
  statusLine.textContent = "正在連線…";
  try {
    const response = await fetch(SCRIPT_URL, {
      method: "POST", credentials: "omit", referrerPolicy: "no-referrer",
      headers: {"Content-Type": "text/plain;charset=UTF-8"},
      body: JSON.stringify({action, username, password})
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (result.ok === true) {
      statusLine.textContent = "正在載入雲端存檔…";
      await window.roCloud.restore("user-"+username.toLowerCase(),result.ticket);
      sessionStorage.setItem("gas-game-player", "user-" + username.toLowerCase());
      sessionStorage.setItem("ro-run-ticket",result.ticket || "");
      form.reset();
      location.assign("./game.html");
    } else {
      statusLine.textContent = result.message || "請重試。";
    }
  } catch {
    statusLine.textContent = "帳號服務無法連線。請稍後重試，或使用訪客遊玩。";
  } finally {
    buttons.forEach(button => button.disabled = false);
  }
});

document.querySelector("a").addEventListener("click", () => sessionStorage.removeItem("gas-game-player"));