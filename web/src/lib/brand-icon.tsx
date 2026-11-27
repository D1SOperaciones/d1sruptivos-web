import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { BRAND_PRIMARY } from "@/lib/seo";

/**
 * Renders the D1SRUPTIVOS app icon: white isotipo (`public/isotipo.png`) on
 * the brand blue. The isotipo is white on transparent, so it always needs a
 * solid tile behind it to be visible on light browser tabs.
 */
export async function renderBrandIcon(
  size: number,
  { rounded }: { rounded: boolean },
): Promise<ImageResponse> {
  const isotipo = await readFile(join(process.cwd(), "public", "isotipo.png"), "base64");
  // The brain nearly touches the PNG edges: 72% leaves breathing room.
  const mark = Math.round(size * 0.72);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: BRAND_PRIMARY,
          borderRadius: rounded ? Math.round(size * 0.22) : 0,
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/png;base64,${isotipo}`} width={mark} height={mark} alt="" />
      </div>
    ),
    { width: size, height: size },
  );
}
