import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy – CronoBorder",
  description: "Privacy policy for the CronoBorder iOS & Android app and cronoborder.com.",
};

export default function PrivacyPage() {
  return (
    <main
      style={{
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        maxWidth: 720,
        margin: "0 auto",
        padding: "48px 24px 80px",
        color: "#e2e8f0",
        backgroundColor: "#060e1a",
        minHeight: "100vh",
        lineHeight: 1.7,
      }}
    >
      <h1 style={{ fontSize: 28, fontWeight: 700, marginBottom: 4, color: "#f1f5f9" }}>
        Privacy Policy
      </h1>
      <p style={{ fontSize: 13, color: "#8A9AB2", marginBottom: 40 }}>
        Effective date: December 18, 2026 &nbsp;|&nbsp; App: CronoBorder (iOS &amp; Android, formerly BorderPulse) &nbsp;|&nbsp;{" "}
        <a href="mailto:lmbdv50@gmail.com" style={{ color: "#3b82f6" }}>
          lmbdv50@gmail.com
        </a>
      </p>

      <p>
        CronoBorder is a mobile client for a public border wait-time API. The app has no user
        accounts, does not ask you to sign in, and does not collect anything you type. This policy
        describes the limited technical data we process so we can keep the app working.
      </p>

      <h2 style={h2}>What we collect</h2>

      <h3 style={h3}>1. Diagnostic data (Sentry)</h3>
      <p>
        When the app crashes or hits an unhandled error, we send a crash report to{" "}
        <a href="https://sentry.io" style={link}>
          Sentry
        </a>{" "}
        so we can fix it. A report contains:
      </p>
      <ul style={ul}>
        <li>The stack trace and error message</li>
        <li>App version, build number, and release channel</li>
        <li>Device model, OS name and version, and device locale</li>
        <li>A randomly generated install ID (not linked to you personally)</li>
        <li>
          Your IP address at the time of the report, which Sentry discards after geolocation — we
          do not store it
        </li>
      </ul>
      <p>We do <strong>not</strong> send screen content, form input, or any data you have entered.</p>

      <h3 style={h3}>2. Product analytics (PostHog)</h3>
      <p>
        We use{" "}
        <a href="https://posthog.com" style={link}>
          PostHog
        </a>{" "}
        (US region) to understand which screens and features are used. Events contain:
      </p>
      <ul style={ul}>
        <li>Screen name and anonymous event name (e.g. <code style={code}>$screen</code>, <code style={code}>map_viewed</code>)</li>
        <li>App version, device model, OS version, and locale</li>
        <li>A randomly generated anonymous ID stored on the device</li>
      </ul>
      <p>
        We do <strong>not</strong> track your real-world location, contacts, advertising ID, or any
        personally identifying information. Analytics are disabled in development builds.
      </p>

      <h3 style={h3}>3. API requests</h3>
      <p>
        The app fetches border wait-time data from our backend at{" "}
        <code style={code}>borderpulse-production.up.railway.app</code>. Standard server access
        logs (IP address, timestamp, requested endpoint) are retained for up to 14 days for abuse
        prevention and then deleted. Apart from wait alerts (below), the backend stores no per-user
        data.
      </p>

      <h3 style={h3}>4. Wait alerts (optional)</h3>
      <p>
        If you set a wait alert in the app or on cronoborder.com, our backend stores the push
        address your phone or browser gives us for notifications (an Expo push token or a Web Push
        subscription), together with the crossing, lane, the wait time you chose, your language, and
        when the alert was last sent. It is not linked to your name or any account. A one-time alert
        is deleted once it is sent, or after 24 hours if it never is; a repeating alert is deleted
        after 30 days. Removing an alert deletes it right away.
      </p>

      <h3 style={h3}>5. Location (optional)</h3>
      <p>
        If you tap <strong>Near me</strong>, the app asks for your location once to sort crossings
        by distance. Your position stays on your device: it is not sent to our servers or to
        analytics, and it is not stored.
      </p>

      <h2 style={h2}>What we do NOT collect</h2>
      <ul style={ul}>
        <li>Your name, email, phone number, or any account credentials (we have no accounts)</li>
        <li>Your location — it is used only on your device, when you tap Near me</li>
        <li>Your photos, contacts, calendar, microphone, or camera</li>
        <li>Any advertising identifier (IDFA / GAID)</li>
        <li>Health, financial, or payment information</li>
        <li>Content of anything you type or any files on your device</li>
      </ul>

      <h2 style={h2}>How we use this data</h2>
      <p>Only to:</p>
      <ol style={ul}>
        <li>Diagnose and fix crashes and bugs</li>
        <li>Understand which features are used so we can prioritize improvements</li>
        <li>Detect and block abuse of the public API</li>
      </ol>
      <p>
        We do <strong>not</strong> sell or rent data, and we do{" "}
        <strong>not</strong> share data with advertisers or data brokers.
      </p>

      <h2 style={h2}>Data sharing</h2>
      <p>Data is processed by:</p>
      <ul style={ul}>
        <li>
          <strong>Sentry</strong> (Functional Software, Inc.) — crash diagnostics.{" "}
          <a href="https://sentry.io/privacy/" style={link}>Sentry&apos;s privacy policy</a>.
        </li>
        <li>
          <strong>PostHog</strong> (PostHog Inc., US region) — product analytics.{" "}
          <a href="https://posthog.com/privacy" style={link}>PostHog&apos;s privacy policy</a>.
        </li>
        <li>
          <strong>Railway</strong> (Railway Corp.) — hosts the backend API that the app calls.
        </li>
        <li>
          <strong>Expo</strong> (650 Industries, Inc.), <strong>Apple</strong> and{" "}
          <strong>Google</strong> — deliver wait-alert notifications to phones. On the website,
          your browser&apos;s own push service delivers them.
        </li>
      </ul>
      <p>These are &quot;sub-processors&quot; acting on our behalf. No other third parties receive data from the app.</p>

      <h2 style={h2}>Data retention</h2>
      <ul style={ul}>
        <li>Sentry crash reports: 90 days, then deleted automatically</li>
        <li>PostHog analytics events: 12 months, then deleted automatically</li>
        <li>Backend access logs: 14 days</li>
        <li>
          Wait alerts: deleted when a one-time alert is sent, after 24 hours (one-time) or 30 days
          (repeating), or as soon as you remove them
        </li>
      </ul>

      <h2 style={h2}>Your choices</h2>
      <p>
        Because there is no account, there is nothing to log into or delete server-side that
        identifies you. To delete a wait alert, remove it under Settings → Alerts. To stop all
        analytics and crash reporting from your device, uninstall the app.
      </p>
      <p>
        If you believe a specific anonymous ID is yours and want it deleted from our analytics,
        email{" "}
        <a href="mailto:lmbdv50@gmail.com" style={link}>
          lmbdv50@gmail.com
        </a>{" "}
        with the ID (Settings → About in the app) and we will remove it within 30 days.
      </p>

      <h2 style={h2}>Children</h2>
      <p>
        CronoBorder is not directed to children under 13. We do not knowingly collect data from
        children. If you believe a child has used the app and want associated anonymous analytics
        removed, contact us.
      </p>

      <h2 style={h2}>International users</h2>
      <p>Data is processed in the United States. By using the app you consent to this processing.</p>

      <h2 style={h2}>Changes</h2>
      <p>
        If we materially change what we collect, we will update the &quot;Effective date&quot; above and
        note the change in the app&apos;s release notes.
      </p>

      <h2 style={h2}>Contact</h2>
      <p>
        Questions:{" "}
        <a href="mailto:lmbdv50@gmail.com" style={link}>
          lmbdv50@gmail.com
        </a>
      </p>

      <p style={{ marginTop: 60, fontSize: 13, color: "#7B8BA3" }}>
        © 2026 CronoBorder
      </p>
    </main>
  );
}

const h2: React.CSSProperties = {
  fontSize: 20,
  fontWeight: 700,
  marginTop: 40,
  marginBottom: 10,
  color: "#f1f5f9",
  borderBottom: "1px solid #1e293b",
  paddingBottom: 8,
};

const h3: React.CSSProperties = {
  fontSize: 16,
  fontWeight: 600,
  marginTop: 24,
  marginBottom: 8,
  color: "#cbd5e1",
};

const ul: React.CSSProperties = {
  paddingLeft: 22,
  marginBottom: 12,
};

const link: React.CSSProperties = {
  color: "#3b82f6",
  textDecoration: "none",
};

const code: React.CSSProperties = {
  fontFamily: "monospace",
  fontSize: 13,
  backgroundColor: "#0f172a",
  padding: "1px 5px",
  borderRadius: 4,
};
