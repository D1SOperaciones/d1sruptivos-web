import { ImageResponse } from "next/og";
import { caseStudies, type CaseStudy } from "@/lib/data";
import {
  loadBrandMark,
  loadCaseStudyLogo,
  OG_CONTENT_TYPE,
  OG_SIZE,
  readableTextColor,
  type OgLogo,
} from "@/lib/og";
import { BRAND_PRIMARY, SITE_NAME } from "@/lib/seo";

export const alt = "Caso de éxito de D1SRUPTIVOS";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

// Same set of slugs as the page: unknown slugs are a 404, every card is
// prerendered at build time.
export const dynamicParams = false;

export function generateStaticParams() {
  return caseStudies.map((project) => ({ slug: project.slug }));
}

const LOGO_BOX = { width: 620, height: 210 };

function fitLogo(logo: OgLogo): { width: number; height: number } {
  const scale = Math.min(LOGO_BOX.width / logo.width, LOGO_BOX.height / logo.height);
  return {
    width: Math.round(logo.width * scale),
    height: Math.round(logo.height * scale),
  };
}

async function safeLoadLogo(project: CaseStudy): Promise<OgLogo | null> {
  try {
    return await loadCaseStudyLogo(project);
  } catch (error) {
    // Fall back to the client name as text if a logo cannot be rasterized.
    console.warn(`[og] logo for "${project.slug}" not usable:`, error);
    return null;
  }
}

export default async function CaseStudyOpengraphImage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = caseStudies.find((c) => c.slug === slug);
  if (!project) {
    return new Response("Not found", { status: 404 });
  }

  const textColor = readableTextColor(project.brandColor);
  const [markSrc, logo] = await Promise.all([
    loadBrandMark(textColor),
    safeLoadLogo(project),
  ]);
  const logoSize = logo ? fitLogo(logo) : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: project.brandColor,
          color: textColor,
          padding: "56px 72px 68px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={markSrc} width={57} height={48} alt="" />
            <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 1 }}>
              {SITE_NAME}
            </div>
          </div>
          <div style={{ fontSize: 26, opacity: 0.8 }}>Caso de éxito</div>
        </div>

        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {logo && logoSize ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo.src} width={logoSize.width} height={logoSize.height} alt="" />
          ) : (
            <div
              style={{
                fontSize: 96,
                fontWeight: 700,
                textAlign: "center",
                textTransform: "uppercase",
              }}
            >
              {project.client}
            </div>
          )}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {logo && (
            <div style={{ fontSize: 56, fontWeight: 700, lineHeight: 1.1 }}>
              {project.client}
            </div>
          )}
          <div style={{ fontSize: 28, opacity: 0.8 }}>{project.industry}</div>
        </div>

        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            width: "100%",
            height: 12,
            background: BRAND_PRIMARY,
          }}
        />
      </div>
    ),
    { ...size },
  );
}
