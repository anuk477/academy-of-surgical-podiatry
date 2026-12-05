// Email activation confirmed by the user. Expressions of interest use the server mail endpoint.
export const siteConfig = {
  primaryDomain: "academyofsurgicalpodiatry.co.uk",
  contactEmail: "info@academyofsurgicalpodiatry.co.uk",
  turnstileSiteKey: import.meta.env?.VITE_TURNSTILE_SITEKEY || "0x4AAAAAAGg784aduc2OkKal",
};
