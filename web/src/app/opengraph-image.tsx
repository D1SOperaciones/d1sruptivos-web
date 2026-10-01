import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-static";

export default function OpengraphImage() {
  const svg = readFileSync(
    join(process.cwd(), "public", "cerebro-blanco.svg"),
    "utf-8"
  );
  const logoDataUri = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          background: "#1a1a1a",
          gap: 28,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoDataUri} width={150} height={127} alt="" />
        <div
          style={{
            fontSize: 76,
            fontWeight: 700,
            color: "#ffffff",
            letterSpacing: 2,
          }}
        >
          D1SRUPTIVOS
        </div>
        <div style={{ fontSize: 34, color: "#4d4dff" }}>
          Te impulsamos al éxito
        </div>
      </div>
    ),
    { ...size }
  );
}
