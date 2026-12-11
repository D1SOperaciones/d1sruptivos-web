import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createTcpServer, type AddressInfo, type Socket } from "node:net";

/**
 * In-process fakes for the /cotizar delivery chain. Nothing leaves the
 * machine: the GHL API, the GHL webhook and the SMTP server all listen on
 * 127.0.0.1 with a random port.
 */

export interface CapturedRequest {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: IncomingMessage["headers"];
  body: unknown;
}

export interface HttpStub {
  baseUrl: string;
  requests: CapturedRequest[];
  close: () => Promise<void>;
}

export type StubHandler = (req: CapturedRequest, res: ServerResponse) => void;

export async function startHttpStub(handler: StubHandler): Promise<HttpStub> {
  const requests: CapturedRequest[] = [];
  const sockets = new Set<Socket>();
  const server = createHttpServer((req, res) => {
    let raw = "";
    req.on("data", (chunk: Buffer) => (raw += chunk.toString("utf8")));
    req.on("end", () => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      let body: unknown = null;
      try {
        body = raw ? JSON.parse(raw) : null;
      } catch {
        body = raw;
      }
      const captured: CapturedRequest = {
        method: req.method ?? "",
        path: url.pathname,
        query: Object.fromEntries(url.searchParams),
        headers: req.headers,
        body,
      };
      requests.push(captured);
      handler(captured, res);
    });
  });
  server.on("connection", (socket) => sockets.add(socket));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

export const FAKE_LOCATION_ID = "LocFake0000000000001";
export const FAKE_PIPELINE_ID = "PipeFake000000000001";
export const FAKE_STAGE_ID = "7915dedc-8f18-44d5-8bc3-77c04e994a10";
export const FAKE_CONTACT_ID = "ContactFake000000001";
export const FAKE_OPPORTUNITY_ID = "OppFake0000000000001";

/** Custom fields as the sub-account would return them. */
export const FAKE_CUSTOM_FIELDS = [
  { id: "cfServices0000000001", fieldKey: "contact.servicio_de_interes", dataType: "CHECKBOX" },
  { id: "cfBudget000000000001", fieldKey: "contact.presupuesto", dataType: "TEXT" },
  { id: "cfMessage00000000001", fieldKey: "contact.mensaje", dataType: "LARGE_TEXT" },
  { id: "cfUtmSource000000001", fieldKey: "contact.utm_source", dataType: "TEXT" },
  { id: "cfUtmMedium000000001", fieldKey: "contact.utm_medium", dataType: "TEXT" },
  { id: "cfUtmCampaign0000001", fieldKey: "contact.utm_campaign", dataType: "TEXT" },
  { id: "cfLanding00000000001", fieldKey: "contact.landing_page", dataType: "TEXT" },
  { id: "cfReferrer0000000001", fieldKey: "contact.referrer", dataType: "TEXT" },
  { id: "cfOther0000000000001", fieldKey: "contact.otro_campo", dataType: "TEXT" },
];

export interface FakeGhlState {
  /** HTTP status to return per step (consumed in order; then 2xx). */
  failures: Partial<Record<"customFields" | "upsert" | "search" | "create" | "tags" | "untag" | "note", number[]>>;
  contactIsNew: boolean;
  existingOpportunities: { id: string; contactId: string; pipelineId: string; createdAt: string }[];
  /** Never answer the upsert (timeout test). */
  hangUpsert?: boolean;
  /**
   * Like a sub-account without "Allow duplicate opportunities": creating a
   * second open opportunity for the contact answers 400.
   */
  refuseDuplicateOpportunities?: boolean;
  /** The first N searches answer an empty list (GHL search index lag). */
  searchMisses?: number;
}

export function defaultGhlState(): FakeGhlState {
  return { failures: {}, contactIsNew: true, existingOpportunities: [] };
}

/** Fake LeadConnector API v2 with the 7 endpoints the client uses. */
export async function startFakeGhl(state: FakeGhlState = defaultGhlState()): Promise<HttpStub & { state: FakeGhlState }> {
  const created: string[] = [];
  const failFor = (step: keyof FakeGhlState["failures"]): number | null => state.failures[step]?.shift() ?? null;

  const stub = await startHttpStub((req, res) => {
    const fail = (step: keyof FakeGhlState["failures"]): boolean => {
      const status = failFor(step);
      if (status === null) return false;
      sendJson(res, status, {
        statusCode: status,
        message: "Contact with email prospecto@example.com and phone +52 81 1234 5678 failed",
      });
      return true;
    };
    const { method, path } = req;
    if (method === "GET" && path === `/locations/${FAKE_LOCATION_ID}/customFields`) {
      if (!fail("customFields")) sendJson(res, 200, { customFields: FAKE_CUSTOM_FIELDS });
      return;
    }
    if (method === "POST" && path === "/contacts/upsert") {
      if (state.hangUpsert) return; // never answers
      if (!fail("upsert")) sendJson(res, 200, { new: state.contactIsNew, contact: { id: FAKE_CONTACT_ID }, traceId: "t" });
      return;
    }
    if (method === "GET" && path === "/opportunities/search") {
      if (fail("search")) return;
      if (state.searchMisses) {
        state.searchMisses -= 1;
        sendJson(res, 200, { opportunities: [], meta: { total: 0 } });
        return;
      }
      sendJson(res, 200, { opportunities: state.existingOpportunities, meta: { total: state.existingOpportunities.length } });
      return;
    }
    if (method === "POST" && path === "/opportunities/") {
      if (fail("create")) return;
      if (state.refuseDuplicateOpportunities && state.existingOpportunities.some((o) => o.contactId === FAKE_CONTACT_ID)) {
        sendJson(res, 400, { statusCode: 400, message: "Can not create duplicate opportunity for the contact." });
        return;
      }
      const id = `${FAKE_OPPORTUNITY_ID.slice(0, -1)}${created.length + 1}`;
      created.push(id);
      state.existingOpportunities.push({
        id,
        contactId: FAKE_CONTACT_ID,
        pipelineId: FAKE_PIPELINE_ID,
        createdAt: new Date().toISOString(),
      });
      sendJson(res, 201, { opportunity: { id } });
      return;
    }
    if (method === "POST" && path === `/contacts/${FAKE_CONTACT_ID}/tags`) {
      if (!fail("tags")) sendJson(res, 201, { tags: (req.body as { tags: string[] }).tags });
      return;
    }
    if (method === "DELETE" && path === `/contacts/${FAKE_CONTACT_ID}/tags`) {
      if (!fail("untag")) sendJson(res, 200, { tags: [] });
      return;
    }
    if (method === "POST" && path === `/contacts/${FAKE_CONTACT_ID}/notes`) {
      if (!fail("note")) sendJson(res, 201, { note: { id: "NoteFake000000000001" } });
      return;
    }
    sendJson(res, 404, { message: "not found" });
  });
  return { ...stub, state };
}

/* --------------------------------------------------------------------------
 * Minimal SMTP server (no TLS, no AUTH): enough for nodemailer to deliver.
 * ------------------------------------------------------------------------ */

export interface CapturedMail {
  mailFrom: string;
  rcptTo: string[];
  data: string;
  /** Unfolded header lines of the message. */
  headers: string[];
}

export interface SmtpStub {
  port: number;
  mails: CapturedMail[];
  close: () => Promise<void>;
}

export async function startFakeSmtp(options: { rejectData?: boolean } = {}): Promise<SmtpStub> {
  const mails: CapturedMail[] = [];
  const sockets = new Set<Socket>();
  const server = createTcpServer((socket) => {
    sockets.add(socket);
    let buffer = "";
    let inData = false;
    let current: CapturedMail = { mailFrom: "", rcptTo: [], data: "", headers: [] };
    const reply = (line: string) => socket.write(`${line}\r\n`);
    reply("220 fake.smtp.test ESMTP");
    socket.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        if (inData) {
          const end = buffer.indexOf("\r\n.\r\n");
          if (end === -1) return;
          current.data = buffer.slice(0, end);
          buffer = buffer.slice(end + 5);
          inData = false;
          const head = current.data.split("\r\n\r\n")[0] ?? "";
          current.headers = head.replace(/\r\n[ \t]+/g, " ").split("\r\n");
          if (options.rejectData) {
            reply("554 5.7.1 rejected by policy for prospecto@example.com");
          } else {
            mails.push(current);
            reply("250 2.0.0 queued as FAKE123");
          }
          current = { mailFrom: "", rcptTo: [], data: "", headers: [] };
          continue;
        }
        const eol = buffer.indexOf("\r\n");
        if (eol === -1) return;
        const line = buffer.slice(0, eol);
        buffer = buffer.slice(eol + 2);
        const verb = line.slice(0, 4).toUpperCase();
        if (verb === "EHLO") {
          reply("250-fake.smtp.test");
          reply("250-8BITMIME");
          reply("250 SMTPUTF8");
        } else if (verb === "HELO") reply("250 fake.smtp.test");
        else if (verb === "MAIL") {
          current.mailFrom = line.replace(/^MAIL FROM:\s*/i, "");
          reply("250 OK");
        } else if (verb === "RCPT") {
          current.rcptTo.push(line.replace(/^RCPT TO:\s*/i, ""));
          reply("250 OK");
        } else if (verb === "DATA") {
          inData = true;
          reply("354 go ahead");
        } else if (verb === "RSET" || verb === "NOOP") reply("250 OK");
        else if (verb === "QUIT") {
          reply("221 bye");
          socket.end();
        } else reply("502 not implemented");
      }
    });
    socket.on("error", () => {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    port,
    mails,
    close: async () => {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/** Collects console output produced while `fn` runs. */
export async function captureLogs<T>(fn: () => Promise<T>): Promise<{ result: T; logs: string }> {
  const lines: string[] = [];
  const original = { error: console.error, warn: console.warn, info: console.info };
  const collect = (...parts: unknown[]) => {
    lines.push(parts.map((p) => (typeof p === "string" ? p : JSON.stringify(p))).join(" "));
  };
  console.error = collect;
  console.warn = collect;
  console.info = collect;
  try {
    const result = await fn();
    return { result, logs: lines.join("\n") };
  } finally {
    Object.assign(console, original);
  }
}
