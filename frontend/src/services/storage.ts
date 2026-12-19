// Storage can throw both when accessing the getter and when writing a value.
function safeStorage(kind: "localStorage" | "sessionStorage") {
  const memory = new Map<string, string>();
  let unavailable = false;
  return {
    getItem(key: string) {
      if (!unavailable) {
        try {
          return window[kind].getItem(key);
        } catch {
          unavailable = true;
        }
      }
      return memory.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      if (!unavailable) {
        try {
          window[kind].setItem(key, value);
          return;
        } catch {
          unavailable = true;
        }
      }
      memory.set(key, value);
    },
    removeItem(key: string) {
      memory.delete(key);
      try {
        window[kind].removeItem(key);
      } catch {
        unavailable = true;
      }
    },
  };
}
export const preferences = safeStorage("localStorage");
export const temporary = safeStorage("sessionStorage");
