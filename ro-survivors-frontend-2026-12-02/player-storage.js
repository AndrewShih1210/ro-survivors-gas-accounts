(() => {
  const storage = window.localStorage;
  const account = sessionStorage.getItem("gas-game-player") || "guest";
  const prefix = "gas-game/" + account + "/";
  function keys() {
    return Object.keys(storage).filter(key => key.startsWith(prefix));
  }
  const scoped = {
    get length() { return keys().length; },
    key(index) { return keys()[index]?.slice(prefix.length) ?? null; },
    getItem(key) { return storage.getItem(prefix + key); },
    setItem(key, value) { storage.setItem(prefix + key, value); },
    removeItem(key) { storage.removeItem(prefix + key); },
    clear() { keys().forEach(key => storage.removeItem(key)); }
  };
  Object.defineProperty(window, "localStorage", { value: scoped });
})();
