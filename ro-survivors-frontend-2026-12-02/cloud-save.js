(() => {
  const allowed = /^ro-survivors\.(?:(?:characters|account|achievements|pets|profile|cosmetics|difficulty)\.v1|(?:run|stages-seen)\.v1\.[\w-]{1,80})$/;
  const versionKey = name => "ro-cloud-version/" + name;
  const pending = "ro-cloud-pending";
  const next = "ro-cloud-next";
  const pauseKey = "ro-cloud-conflict";
  async function api(payload) {
    const res = await fetch(SCRIPT_URL,{method:"POST",credentials:"omit",headers:{"Content-Type":"text/plain;charset=UTF-8"},
      body:JSON.stringify(payload)});
    if (!res.ok) throw Error("雲端存檔連線失敗");
    return res.json();
  }
  function keys(storage) {
    return Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(Boolean);
  }
  function notice(message) {
    let box=document.getElementById("cloud-save-message");
    if (!box) {
      box=document.createElement("div");
      box.id="cloud-save-message";
      box.setAttribute("role","status");
      box.style.cssText="position:fixed;bottom:1em;left:1em;max-width:85vw;background:#172a3a;color:white;padding:.6em;z-index:99999";
      document.body.append(box);
    }
    box.textContent=message;
  }
  // Login page still has native localStorage. Restore into the account namespace before loading the game.
  async function restore(name,ticket) {
    const storage=window.localStorage, prefix="gas-game/"+name+"/";
    // A queued successor belongs to exactly the version following its predecessor.
    for (const key of [pending,next]) {
      const old=storage.getItem(prefix+key);
      if (!old || storage.getItem(prefix+pauseKey)) continue;
      const item=JSON.parse(old);
      const reply=await api({...item,action:"saveCloud",ticket});
      if (reply.ok) storage.removeItem(prefix+key);
      else if (reply.code==="conflict") break;
      else throw Error("上次存檔尚未同步");
    }
    const remote=await api({action:"loadCloud",ticket});
    if(!remote.ok) throw Error("無法讀取雲端存檔，請重新登入");
    if (remote.docs) {
      const existing=keys(storage).filter(k=>k.startsWith(prefix)&&allowed.test(k.slice(prefix.length)));
      if (storage.getItem(prefix+pending) || storage.getItem(prefix+next) || storage.getItem(prefix+pauseKey)) {
        storage.setItem(prefix+"ro-cloud-recovery",JSON.stringify(Object.fromEntries(existing.map(k=>[k.slice(prefix.length),storage.getItem(k)]))));
      }
      for(const [k,v] of Object.entries(remote.docs)) {
        if(!allowed.test(k)||typeof v!=="string") throw Error("存檔格式錯誤");
        JSON.parse(v);
      }
      for(const [k,v] of Object.entries(remote.docs)) storage.setItem(prefix+k,v);
      for(const k of existing) if(!(k.slice(prefix.length) in remote.docs)) storage.removeItem(k);
    }
    storage.removeItem(prefix+pending);
    storage.removeItem(prefix+next);
    storage.removeItem(prefix+pauseKey);
    sessionStorage.setItem(versionKey(name),String(remote.version));
  }
  function install() {
    const storage=window.localStorage;
    const name=sessionStorage.getItem("gas-game-player") || "guest";
    let running=false, ticket=sessionStorage.getItem("ro-run-ticket");
    if(name==="guest") ticket=null;
    async function getTicket() {
      if (name!=="guest" || (ticket && Number(ticket.split(".")[1])>Date.now())) return ticket;
      let device=storage.getItem("ro-guest-device");
      if(!device) {
        device=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
        storage.setItem("ro-guest-device",device);
      }
      const r=await api({action:"guest",device});
      if(!r.ok) throw Error();
      return ticket=r.ticket;
    }
    async function flush() {
      if(running || !navigator.onLine || storage.getItem(pauseKey)) return;
      running=true;
      try {
        while(storage.getItem(pending) || storage.getItem(next)) {
          const auth=await getTicket();
          if(!auth) {notice("請重新登入後啟用雲端存檔。");return;}
          let ver=sessionStorage.getItem(versionKey(name));
          if(ver===null) {
            const head=await api({action:"loadCloud",ticket:auth});
            if(!head.ok) throw Error();
            if(name!=="guest" && head.version) {notice("請重新登入以載入雲端進度。");return;}
            ver=String(head.version);sessionStorage.setItem(versionKey(name),ver);
          }
          let item=JSON.parse(storage.getItem(pending)||"null");
          if(!item) {
            item=JSON.parse(storage.getItem(next));
            if (item.version===null) item.version=Number(ver);
            storage.setItem(pending,JSON.stringify(item));
            storage.removeItem(next);
          }
          const reply=await api({...item,action:"saveCloud",ticket:auth});
          if(!reply.ok) {
            if(reply.code==="conflict") {storage.setItem(pauseKey,"1");notice("另一台裝置已更新存檔。請重新登入以載入最新進度。");}
            else if(reply.code==="auth") notice("登入已逾期，請重新登入以同步存檔。");
            return;
          }
          sessionStorage.setItem(versionKey(name),String(reply.version));
          if(JSON.parse(storage.getItem(pending)||"null")?.id===item.id) storage.removeItem(pending);
        }
      } catch { /* Retry the same immutable upload on reconnect. */ }
      finally { running=false; }
    }
    function capture(reason) {
      try {
        window.roCheckpoint?.();
        const docs=Object.fromEntries(keys(storage).filter(k=>allowed.test(k)).map(k=>[k,storage.getItem(k)]));
        if(!Object.keys(docs).length) return;
        const snapshot={id:crypto.randomUUID(),reason,docs};
        const ver=sessionStorage.getItem(versionKey(name));
        if(!storage.getItem(pending)&&ver!==null) storage.setItem(pending,JSON.stringify({...snapshot,version:Number(ver)}));
        else {
          const previous=JSON.parse(storage.getItem(pending)||"null");
          storage.setItem(next,JSON.stringify({...snapshot,version:previous ? previous.version+1 : ver===null ? null : Number(ver)}));
        }
        void flush();
      } catch {notice("本機存檔空間或讀取發生問題，請保留此頁面。");}
    }
    setInterval(()=>capture("periodic"),180000);
    setInterval(flush,30000);
    window.addEventListener("online",flush);
    window.roSaveAfterBattle=()=>queueMicrotask(()=>capture("end"));
    void flush();
  }
  window.roCloud={restore,install};
})();
