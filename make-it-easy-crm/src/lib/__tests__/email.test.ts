import test from "node:test";
import assert from "node:assert/strict";
import { getReportNotificationRecipients, sendNotificationEmail } from "../email";

test("getReportNotificationRecipients incluye desarrollador y admins sin duplicados", () => {
  const recipients = getReportNotificationRecipients("Daniel.MakeItEasy@gmail.com");
  assert.ok(recipients.includes("daniel.makeiteasy@gmail.com"));
  assert.ok(recipients.includes("luis.makeiteasy@gmail.com"));
  assert.ok(recipients.includes("cristian.makeiteasy@gmail.com"));
  assert.equal(
    recipients.filter((r) => r === "daniel.makeiteasy@gmail.com").length,
    1
  );
});

test("sendNotificationEmail devuelve false sin RESEND_API_KEY", async () => {
  const prev = process.env.RESEND_API_KEY;
  delete process.env.RESEND_API_KEY;
  try {
    const sent = await sendNotificationEmail({
      to: ["daniel.makeiteasy@gmail.com"],
      subject: "Test",
      html: "<p>Hola</p>",
      text: "Hola",
    });
    assert.equal(sent, false);
  } finally {
    if (prev !== undefined) process.env.RESEND_API_KEY = prev;
  }
});
