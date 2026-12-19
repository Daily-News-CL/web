const key = "daily-news:signed-in";
const changeEvent = "daily-news:account-session-change";
let fallback: boolean | undefined;

export function isSignedIn() {
  if (typeof window === "undefined") return false;
  if (fallback !== undefined) return fallback;
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function setSignedIn(signedIn: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (signedIn) window.localStorage.setItem(key, "1");
    else window.localStorage.removeItem(key);
    fallback = undefined;
  } catch {
    fallback = signedIn;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function subscribeToSession(onChange: () => void) {
  function onStorage(event: StorageEvent) {
    if (
      (event.key === key || event.key === null) &&
      event.storageArea === window.localStorage
    ) {
      fallback = undefined;
      onChange();
    }
  }
  window.addEventListener(changeEvent, onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, onChange);
    window.removeEventListener("storage", onStorage);
  };
}
