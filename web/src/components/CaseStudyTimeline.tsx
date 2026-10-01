import Reveal from "./Reveal";
import type { TimelineStage } from "@/lib/data";

export default function CaseStudyTimeline({ stages }: { stages: TimelineStage[] }) {
  return (
    <div className="relative mx-auto max-w-3xl">
      <div
        aria-hidden
        className="absolute top-2 bottom-2 left-[15px] w-px bg-[#1a1a1a]/15 sm:left-[19px]"
      />

      <div className="space-y-10">
        {stages.map((stage, i) => (
          <Reveal key={stage.title} delay={(i % 4) * 80}>
            <div className="relative pl-10 sm:pl-14">
              <div className="absolute top-0 left-0 flex h-8 w-8 items-center justify-center rounded-full bg-primary font-heading text-sm font-bold text-white sm:h-10 sm:w-10">
                {i + 1}
              </div>

              <h3 className="font-heading text-lg font-bold uppercase tracking-tight sm:text-xl">
                {stage.title}
              </h3>
              <p className="mt-2 border-l-2 border-primary pl-4 text-base font-semibold text-[#1a1a1a]">
                {stage.highlight}
              </p>
              <p className="mt-3 text-base text-[#1a1a1a]/75">{stage.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </div>
  );
}
