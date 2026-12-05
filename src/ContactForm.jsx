import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mail, ShieldCheck } from "lucide-react";
import { interestOptions } from "./academy-content.js";
import { siteConfig } from "./site-config.js";
import TurnstileVerification from "./TurnstileVerification.jsx";

export default function ContactForm() {
  const requested = new URLSearchParams(window.location.search).get("interest");
  const selected = interestOptions.some(option => option.value === requested) ? requested : "general";
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  const [newsletter, setNewsletter] = useState("not_requested");
  const [turnstileToken, setTurnstileToken] = useState("");
  const verification = useRef(null);
  const updateToken = useCallback(token => setTurnstileToken(token), []);
  const pending = useRef(false);
  const resultHeading = useRef(null);
  const errorBox = useRef(null);
  const firstField = useRef(null);
  useEffect(() => {
    if (status === "sent") resultHeading.current?.focus();
    if (status === "error") errorBox.current?.focus();
  }, [status]);

  async function submit(event) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    if (!turnstileToken) {
      setError("Please complete the security verification before sending your enquiry.");
      setStatus("error");
      return;
    }
    const fields = new FormData(form);
    for (const [name, message] of [["fullName", "Enter your full name."], ["profession", "Enter your profession or role."]]) {
      if (!fields.get(name)?.trim()) {
        form.elements[name].setCustomValidity(message);
        form.elements[name].reportValidity();
        return;
      }
    }
    const data = {
      fullName: fields.get("fullName").trim(),
      email: fields.get("email").trim(),
      profession: fields.get("profession").trim(),
      interest: fields.get("interest"),
      message: fields.get("message").trim(),
      marketingConsent: fields.get("marketingConsent") === "on",
      website: fields.get("website") || "",
      "cf-turnstile-response": turnstileToken,
    };
    pending.current = true;
    setError("");
    setStatus("sending");
    try {
      const response = await fetch("/api/enquiries.php", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "omit",
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        for (const [name, message] of Object.entries(result?.fields || {})) {
          form.elements[name]?.setCustomValidity?.(message);
        }
        throw new Error(result?.message || "We could not send your enquiry. Please try again later or email the Academy.");
      }
      setReference(result.reference || "");
      setNewsletter(["pending", "failed"].includes(result.newsletter) ? result.newsletter : "not_requested");
      setStatus("sent");
    } catch (failure) {
      setError(failure instanceof TypeError
        ? "We could not confirm that your enquiry was sent. Please check your connection and try again, or email the Academy."
        : failure.message);
      setStatus("error");
    } finally {
      verification.current?.reset();
      setTurnstileToken("");
      pending.current = false;
    }
  }

  return <section className="spec-block contact-block" id="interest" aria-labelledby="interest-heading">
    <div><h2 id="interest-heading">Register your interest</h2><p className="contact-status">Tell us about your interests and send your enquiry directly to the Academy.</p></div>
    <div>
      <div className="interest-notice"><ShieldCheck size={20} aria-hidden="true" /><div><p>Please do not include patient-identifiable information or sensitive clinical information in your enquiry.</p><p>Registering interest is not a membership application or course booking.</p></div></div>
      {status === "sent" ? <div className="interest-result" aria-labelledby="interest-result-heading">
        <h3 id="interest-result-heading" tabIndex="-1" ref={resultHeading}>Thank you for your enquiry</h3>
        <p role="status">Your expression of interest has been sent to the Academy. We will contact you about your enquiry.</p>
        {newsletter === "pending" && <p>Your newsletter signup has been submitted. Please allow a few minutes for your subscription to be processed. You can unsubscribe from newsletter emails at any time.</p>}
        {newsletter === "failed" && <p role="status">Your enquiry was sent, but we could not add you to the newsletter automatically. Your request is included in the enquiry email for the Academy to follow up.</p>}
        {reference && <p className="small-note">Your reference: {reference}</p>}
        <button className="text-link" type="button" onClick={() => { setReference(""); setNewsletter("not_requested"); setStatus("idle"); }}>Send another enquiry</button>
      </div> : <form className="enquiry-form spec-interest-form" aria-label="Expression of interest" onSubmit={submit} aria-busy={status === "sending"}>
        {error && <div className="interest-error" role="alert" tabIndex="-1" ref={errorBox}><p>{error}</p><p>Your details are still in the form. You can retry or <a href={"mailto:" + siteConfig.contactEmail}>email the Academy</a>.</p></div>}
        <fieldset disabled={status === "sending"} aria-describedby="interest-status">
          <legend className="sr-only">Expression of interest fields</legend>
          <div className="form-honeypot" aria-hidden="true"><label>Website<input name="website" autoComplete="off" tabIndex="-1" /></label></div>
          <div className="form-row">
            <label>Full name<input ref={firstField} name="fullName" autoComplete="name" required maxLength="100" onInput={event => event.currentTarget.setCustomValidity("")} /></label>
            <label>Email address<input name="email" type="email" autoComplete="email" required maxLength="160" onInput={event => event.currentTarget.setCustomValidity("")} /></label>
          </div>
          <label>Profession or role<input name="profession" autoComplete="organization-title" required maxLength="160" onInput={event => event.currentTarget.setCustomValidity("")} /></label>
          <label>Area of interest<select name="interest" defaultValue={selected} onChange={event => event.currentTarget.setCustomValidity("")}>{interestOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
          <label>Message (optional)<textarea name="message" rows="4" maxLength="3000" onInput={event => event.currentTarget.setCustomValidity("")} /></label>
          <label className="marketing-choice"><input name="marketingConsent" type="checkbox" /><span>I would like optional Academy news and programme updates by email.</span></label>
          <p className="small-note">Optional updates are separate from an enquiry. If you opt in, your name and email will be added to our newsletter list using Twilio SendGrid. You can unsubscribe at any time. <a href="/privacy">Privacy information</a></p>
          <TurnstileVerification ref={verification} onToken={updateToken} />
          <button className="button button-primary" type="submit" disabled={!turnstileToken} aria-describedby="verification-note">{status === "sending" ? "Sending enquiry..." : "Send enquiry"} <Mail size={16} aria-hidden="true" /></button>
          <p className="small-note" id="verification-note">Protected by Cloudflare Turnstile. <a href="https://www.cloudflare.com/privacypolicy/" target="_blank" rel="noreferrer">Privacy</a> and <a href="https://www.cloudflare.com/website-terms/" target="_blank" rel="noreferrer">Terms</a>.</p>
        </fieldset>
        <p className="small-note" id="interest-status" aria-live="polite">{status === "sending" ? "Your enquiry is being sent. Please wait." : "Your enquiry will be emailed directly to " + siteConfig.contactEmail + "."}</p>
      </form>}
    </div>
  </section>;
}
