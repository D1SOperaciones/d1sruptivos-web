import { consentModeDefaultScript } from "@/lib/consent/consent";

/**
 * Google Consent Mode v2 defaults (everything denied). Rendered inside <head>
 * of the root layout so it runs synchronously while the HTML is parsed,
 * before any consent-gated loader can inject gtag.js or fbevents.js.
 * Makes no network request.
 */
export default function ConsentModeDefault() {
  return (
    <script
      id="consent-mode-default"
      dangerouslySetInnerHTML={{ __html: consentModeDefaultScript() }}
    />
  );
}
