(() => {
  const player = sessionStorage.getItem("gas-game-player");
  let ticket = player ? sessionStorage.getItem("ro-run-ticket") : "";
  if (player && (!ticket || !ticket.startsWith(player.slice(5) + "."))) return;
  const queue = window.localStorage;
  const prefix = "ro-pending:";
  let active, sending = false;
  async function flush() {
    if (sending || !navigator.onLine) return;
    sending = true;
    try {
      const keys = Array.from({length:queue.length}, (_,i)=>queue.key(i)).filter(k=>k?.startsWith(prefix));
      if (!keys.length) return;
      if (!player && (!ticket || Number(ticket.split(".")[1]) <= Date.now())) {
        let device = queue.getItem("ro-guest-device");
        if (!device) {
          device = Array.from(crypto.getRandomValues(new Uint8Array(32)), b=>b.toString(16).padStart(2,"0")).join("");
          queue.setItem("ro-guest-device",device);
        }
        const response = await fetch(SCRIPT_URL,{method:"POST",credentials:"omit",
          headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({action:"guest",device})});
        const session = await response.json();
        if (!session.ok || !session.ticket) return;
        ticket = session.ticket;
      }
      for (const key of keys) {
        const record = JSON.parse(queue.getItem(key));
        if (!record) continue;
        const response = await fetch(SCRIPT_URL, {method:"POST",credentials:"omit",
          headers:{"Content-Type":"text/plain;charset=UTF-8"},body:JSON.stringify({...record,action:"record",ticket})});
        if (!response.ok || !(await response.json()).ok) break;
        queue.removeItem(key);
      }
    } catch { /* Pending records are retried on reconnect and after login. */ }
    finally { sending = false; }
  }
  function save(kind,result) {
    if (!active) return;
    const w = active.world;
    const id = crypto.randomUUID();
    const whole = value => Math.max(0,Math.floor(Number(value)||0));
    queue.setItem(prefix+id,JSON.stringify({id,run:active.id,kind,result,stage:w.stageId || "endless",
      seconds:whole(w.time),level:whole(w.level),kills:whole(w.kills),bosses:whole(w.bossKills),at:Date.now()}));
    void flush();
  }
  window.roRuns = {
    start(world) {
      if (active) this.finish("abandon");
      active = {world,id:crypto.randomUUID(),timer:setInterval(()=>save("periodic","playing"),180000)};
    },
    finish(result) {
      if (!active) return;
      clearInterval(active.timer);
      window.roSaveAfterBattle?.();
      try {save("end",result);} finally {active = null;}
    }
  };
  window.addEventListener("online",flush);
  setInterval(flush,30000);
  void flush();
})();
