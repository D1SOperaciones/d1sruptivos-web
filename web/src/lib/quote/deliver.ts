/**
 * Delivery chain for a validated, verified lead. SERVER ONLY.
 *
 *   GHL API v2 ──ok──> done
 *      │ failed / not configured
 *      v
 *   GHL webhook ──ok──> done
 *      │ failed / not configured
 *      v
 *   Backup email (SMTP) ──ok──> done (the team loads the lead by hand)
 *      │ failed / not configured
 *      v
 *   not delivered (the route answers 502 and releases the idempotency key)
 *
 * Sequential on purpose: the webhook only runs if the API failed (both would
 * create the contact twice) and the email only if GHL failed completely.
 * Every failure is logged as an error (-> Sentry) with the idempotency key,
 * never with the prospect's data.
 */
import type { QuoteConfig } from "./config";
import { buildGhlPayload, sendLeadToCrm } from "./crm";
import {
  sendFallbackEmail,
  type FallbackEmailOptions,
  type FallbackReason,
  type SmtpTransportFactory,
} from "./email";
import { sendLeadToGhlApi, type GhlTransportOptions, type QuoteLead } from "./ghl-api";
import { describeError, logQuote } from "./log";

export type ChannelStatus = "ok" | "failed" | "not_configured" | "skipped";

export interface DeliveryDeps {
  /** Test-only: GHL API base URL / timeouts. */
  ghlTransport?: GhlTransportOptions;
  /** Test-only: SMTP transport (fake server or in-memory). */
  smtpTransportFactory?: SmtpTransportFactory;
  /** Test-only: email render (see FallbackEmailOptions.render). */
  emailRender?: FallbackEmailOptions["render"];
  /** Test-only: webhook timeout. */
  webhookTimeoutMs?: number;
}

export interface DeliveryOutcome {
  delivered: boolean;
  channel: "ghl_api" | "ghl_webhook" | "email" | null;
  ghlApi: ChannelStatus;
  webhook: ChannelStatus;
  email: ChannelStatus;
  /** Best-effort GHL tags + note, to run after the response. */
  followUp?: () => Promise<void>;
}

export async function deliverLead(
  config: Pick<QuoteConfig, "ghlApi" | "ghlWebhookUrl" | "fallbackEmail">,
  lead: QuoteLead,
  deps: DeliveryDeps = {},
): Promise<DeliveryOutcome> {
  const key = lead.quote.idempotencyKey;
  const outcome: DeliveryOutcome = {
    delivered: false,
    channel: null,
    ghlApi: config.ghlApi ? "skipped" : "not_configured",
    webhook: config.ghlWebhookUrl ? "skipped" : "not_configured",
    email: config.fallbackEmail ? "skipped" : "not_configured",
  };

  if (config.ghlApi) {
    try {
      const result = await sendLeadToGhlApi(config.ghlApi, lead, deps.ghlTransport);
      outcome.ghlApi = "ok";
      outcome.delivered = true;
      outcome.channel = "ghl_api";
      for (const warning of result.warnings) logQuote("warn", "GHL API non-fatal problem", { key, warning });
      if (result.unmappedFields.length > 0) {
        // Configuration gap (field not created in GHL): values still go in the note.
        logQuote("warn", "GHL custom fields missing in the sub-account", { key, fields: result.unmappedFields });
      }
      outcome.followUp = async () => {
        const failures = await result.followUp();
        if (failures.length > 0) {
          logQuote(
            "error",
            result.returningLead
              ? "GHL follow-up failed (tags / note / returning-lead tag: the team may not be alerted)"
              : "GHL follow-up failed (tags / note)",
            { key, errors: failures },
          );
        }
      };
      logQuote("info", "lead delivered to GHL API", {
        key,
        contact: result.contactCreated ? "created" : "updated",
        opportunity: result.opportunity,
        returningLead: result.returningLead,
      });
      return outcome;
    } catch (error) {
      outcome.ghlApi = "failed";
      logQuote("error", "GHL API failed", {
        key,
        error: describeError(error),
        next: config.ghlWebhookUrl ? "webhook" : config.fallbackEmail ? "backup email" : "none",
      });
    }
  }

  if (config.ghlWebhookUrl) {
    try {
      await sendLeadToCrm(config.ghlWebhookUrl, buildGhlPayload(lead), deps.webhookTimeoutMs);
      outcome.webhook = "ok";
      outcome.delivered = true;
      outcome.channel = "ghl_webhook";
      logQuote("info", "lead delivered to GHL webhook", { key });
      return outcome;
    } catch (error) {
      outcome.webhook = "failed";
      logQuote("error", "GHL webhook failed", {
        key,
        error: describeError(error),
        next: config.fallbackEmail ? "backup email" : "none",
      });
    }
  }

  if (config.fallbackEmail) {
    const reason: FallbackReason = config.ghlApi || config.ghlWebhookUrl ? "ghl_failed" : "ghl_not_configured";
    try {
      await sendFallbackEmail(config.fallbackEmail, lead, reason, {
        transportFactory: deps.smtpTransportFactory,
        render: deps.emailRender,
      });
      outcome.email = "ok";
      outcome.delivered = true;
      outcome.channel = "email";
      // Error level on purpose (-> Sentry): the lead is NOT in the CRM.
      logQuote(reason === "ghl_failed" ? "error" : "warn", "lead delivered ONLY by backup email (not in GHL)", {
        key,
        reason,
      });
      return outcome;
    } catch (error) {
      outcome.email = "failed";
      logQuote("error", "backup email failed", { key, error: describeError(error) });
    }
  }

  return outcome;
}
