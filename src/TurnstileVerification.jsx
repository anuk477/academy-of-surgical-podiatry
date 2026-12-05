import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { siteConfig } from "./site-config.js";

let apiPromise;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!apiPromise) apiPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    const timeout = window.setTimeout(fail, 20000);
    function fail() {
      window.clearTimeout(timeout);
      script.remove();
      apiPromise = undefined;
      reject(new Error("Verification could not load."));
    }
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onerror = fail;
    script.onload = () => {
      if (!window.turnstile) { fail(); return; }
      window.clearTimeout(timeout);
      resolve(window.turnstile);
    };
    document.head.append(script);
  });
  return apiPromise;
}

export default forwardRef(function TurnstileVerification({ onToken }, ref) {
  const container = useRef(null);
  const widget = useRef(null);
  const [state, setState] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  function reset() {
    onToken("");
    setState("loading");
    if (widget.current !== null && window.turnstile) window.turnstile.reset(widget.current);
    else setAttempt(value => value + 1);
  }
  useImperativeHandle(ref, () => ({ reset }));
  useEffect(() => {
    let active = true;
    loadTurnstile().then(api => {
      if (!active || !container.current) return;
      widget.current = api.render(container.current, {
        sitekey: siteConfig.turnstileSiteKey,
        action: "enquiry",
        theme: "light",
        size: "flexible",
        "response-field": false,
        callback: token => { if (active) { onToken(token); setState("verified"); } },
        "expired-callback": () => { if (active) { onToken(""); setState("expired"); } },
        "timeout-callback": () => { if (active) { onToken(""); setState("error"); } },
        "error-callback": () => { if (active) { onToken(""); setState("error"); } return true; },
      });
    }).catch(() => { if (active) { onToken(""); setState("error"); } });
    return () => {
      active = false;
      if (widget.current !== null && window.turnstile) window.turnstile.remove(widget.current);
      widget.current = null;
    };
  }, [attempt, onToken]);
  return <div className="turnstile-verification" role="group" aria-label="Security verification">
    <div ref={container} />
    <p className="small-note" role="status">{state === "verified" ? "Security verification complete." : state === "expired" ? "Verification expired. Please verify again before sending." : state === "error" ? "Security verification could not complete. Check your connection or content blocker, then retry." : "Complete the security verification before sending your enquiry."}</p>
    {(state === "error" || state === "expired") && <button type="button" className="text-link" onClick={reset}>Retry verification</button>}
  </div>;
});
