import test from "node:test";
import assert from "node:assert/strict";
import { createNewsletterDraft, newsletterEdition, verifySavedDraft } from "../scripts/lib/newsletter-draft.mjs";

const designId = "11111111-1111-1111-1111-111111111111";
const listId = "22222222-2222-2222-2222-222222222222";
const draftId = "33333333-3333-3333-3333-333333333333";

test("subjects and edition labels follow London time at summer midnight and year rollover", () => {
  assert.equal(newsletterEdition(new Date("2026-06-30T23:30:00Z")).subject, "July Newsletter");
  assert.equal(newsletterEdition(new Date("2026-12-31T23:30:00Z")).subject, "December Newsletter");
  assert.equal(newsletterEdition(new Date("2027-01-01T00:00:00Z")).name, "ASP | January 2027 Newsletter");
  assert.equal(newsletterEdition(new Date("2027-01-01T00:00:00Z")).dateLabel, "JANUARY 2027");
});

function fixture({ unverified = false, failure = false } = {}) {
  const calls = [];
  let payload;
  const fetcher = async (url, options) => {
    const path = new URL(url).pathname;
    calls.push({ path, method: options.method });
    if (options.method === "POST") {
      if (failure) return { ok: false, status: 503 };
      payload = JSON.parse(options.body);
      return { ok: true, json: async () => ({ id: draftId }) };
    }
    const responses = {
      [`/v3/designs/${designId}`]: { name: "The Academy Brief | ASP Newsletter", html_content: '<img src="https://example.com/logo.png"><p>[MONTH YEAR]</p><a href="{{{unsubscribe}}}">Unsubscribe</a>', plain_content: "[MONTH YEAR]\n{{{unsubscribe}}}" },
      [`/v3/marketing/lists/${listId}`]: { id: listId, name: "Academy news and programme updates" },
      "/v3/verified_senders": { results: [{ id: 7, from_email: "info@academyofsurgicalpodiatry.co.uk", verified: !unverified }] },
      [`/v3/marketing/singlesends/${draftId}`]: { id: draftId, name: "ASP | December 2026 Newsletter", status: "draft", send_at: null, ...payload },
    };
    assert.ok(path in responses);
    return { ok: true, json: async () => responses[path] };
  };
  return { calls, fetcher, payload: () => payload };
}

const options = { apiKey: "fixture-key", designId, listId, date: new Date("2026-12-05T10:00:00Z") };
test("creates and verifies an unsent draft using the current design and month", async () => {
  const mock = fixture();
  const result = await createNewsletterDraft({ ...options, fetcher: mock.fetcher });
  assert.equal(result.subject, "December Newsletter");
  assert.equal(result.status, "draft");
  const payload = mock.payload();
  assert.deepEqual(payload.send_to, { list_ids: [listId], all: false });
  assert.equal(payload.email_config.sender_id, 7);
  assert.equal(payload.email_config.suppression_group_id, -1);
  assert.ok(payload.email_config.html_content.includes("DECEMBER 2026"));
  assert.ok(payload.email_config.plain_content.includes("DECEMBER 2026"));
  assert.equal(payload.send_at, undefined);
  assert.deepEqual(mock.calls.filter(call => call.method !== "GET"), [{ path: "/v3/marketing/singlesends", method: "POST" }]);
});
test("preview and unverified senders cause no draft creation", async () => {
  const preview = fixture();
  assert.equal((await createNewsletterDraft({ ...options, fetcher: preview.fetcher, preview: true })).preview, true);
  assert.ok(preview.calls.every(call => call.method === "GET"));
  const unverified = fixture({ unverified: true });
  await assert.rejects(createNewsletterDraft({ ...options, fetcher: unverified.fetcher }), /Verify the Academy/);
  assert.ok(unverified.calls.every(call => call.method === "GET"));
});
test("failed draft creation is not automatically retried", async () => {
  const mock = fixture({ failure: true });
  await assert.rejects(createNewsletterDraft({ ...options, fetcher: mock.fetcher }), /HTTP 503/);
  assert.equal(mock.calls.filter(call => call.method === "POST").length, 1);
});
test("verification accepts the provider tracking insertion and rejects changed content or a scheduled draft", async () => {
  const mock = fixture();
  await createNewsletterDraft({ ...options, fetcher: mock.fetcher });
  const payload = mock.payload();
  const saved = { ...payload, status: "draft", send_at: null, email_config: { ...payload.email_config,
    html_content: "{{#unless sg_open_track_disabled}}%sg_open_track%{{/unless}}" + payload.email_config.html_content } };
  assert.equal(verifySavedDraft(saved, payload), true);
  assert.equal(verifySavedDraft({ ...saved, status: "scheduled" }, payload), false);
  assert.equal(verifySavedDraft({ ...saved, email_config: { ...saved.email_config, html_content: "Changed design" } }, payload), false);
});
