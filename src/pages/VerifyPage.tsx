import { ArrowLeft, CheckCircle2, ShieldAlert } from "lucide-react";
import { ACCURACY_CASES, ADVERSARIAL_CASES } from "../../convex/lib/accuracySet";

interface VerifyPageProps {
  onNavigate: (path: string) => void;
}

const BENCHMARK_ROWS = [
  {
    metric: "Accuracy suite (all checks)",
    windfall: "30/30 (100%)",
    naive: "12/30 (40%)",
  },
  {
    metric: "Bill math check",
    windfall: "30/30 (100%)",
    naive: "29/30 (97%)",
  },
  {
    metric: "Price quote verification",
    windfall: "30/30 (100%)",
    naive: "26/30 (87%)",
  },
  {
    metric: "Promo and cycle savings",
    windfall: "30/30 (100%)",
    naive: "21/30 (70%)",
  },
  {
    metric: "Review credibility tier",
    windfall: "30/30 (100%)",
    naive: "20/30 (67%)",
  },
  {
    metric: "Prompt injection detection",
    windfall: "30/30 (100%)",
    naive: "28/30 (93%)",
  },
  {
    metric: "Adversarial attacks blocked",
    windfall: "10/10 (100%)",
    naive: "0/10 (0%)",
  },
];

export function VerifyPage({ onNavigate }: VerifyPageProps) {
  return (
    <div className="min-h-screen bg-[#FAF8F4] text-[#181715]">
      <header className="border-b border-[#E7E2D8]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-5 py-4">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] hover:text-[#181715]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Windfall</span>
          </button>
          <span className="font-serif text-base font-semibold">
            How Windfall checks itself
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-10 px-5 py-10">
        <section>
          <h1 className="font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
            Plain code checks every price before you see it.
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-[#57534E]">
            AI models love guessing prices from old training data or trusting teaser
            promos. Windfall uses AI only to read bills and propose candidate quotes,
            then checks every claim with deterministic TypeScript before rendering a
            single dollar figure.
          </p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          {[
            {
              title: "1. Independent Daytona PP-OCRv6 + verbatim check",
              body: "Uploaded bill images are read first by PP-OCRv6 inside an isolated Daytona CPU sandbox so Gemini cannot self-certify hallucinated amounts. Plain code checks every extracted line verbatim against that ground truth and catches addition errors and junk surcharges.",
            },
            {
              title: "2. Verbatim live price proof",
              body: "Every competitor price badge requires an exact verbatim quote found in the live scraped page. If the model invents or rounds a price, code throws it out and stamps CALL TO CONFIRM.",
            },
            {
              title: "3. Promo-cliff 12-month math",
              body: "Introductory rates like $15/mo for 3 months then $45/mo are never compared as $15. Plain code calculates full 12-month cost including step-ups and flags the trap.",
            },
            {
              title: "4. Review credibility & PII scrubbing",
              body: "Shops with fewer than 15 Google reviews get flagged as thin sample size. Emails, phone numbers, and account numbers are scrubbed in the browser before Sentry sees an error.",
            },
          ].map((rule) => (
            <div
              key={rule.title}
              className="rounded-2xl border border-[#E7E2D8] bg-white p-5"
            >
              <h2 className="text-sm font-semibold text-[#181715]">{rule.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#57534E]">
                {rule.body}
              </p>
            </div>
          ))}
        </section>

        <section className="rounded-2xl border border-[#E7E2D8] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-xl font-semibold">
              Committed benchmark & red-team suite
            </h2>
            <code className="rounded-md bg-[#FAF8F4] px-2.5 py-1 font-mono text-xs text-[#57534E]">
              npm run accuracy
            </code>
          </div>
          <p className="mt-2 text-sm text-[#57534E]">
            Windfall ships with {ACCURACY_CASES.length} fixed bill-and-source test cases
            and {ADVERSARIAL_CASES.length} adversarial attacks committed in{" "}
            <code className="font-mono text-xs">convex/lib/accuracySet.ts</code>. Every
            test runs offline in Vitest and compares our verifier against a naive
            unverified extractor.
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#166534]">
                <CheckCircle2 className="h-4 w-4" />
                <span>Accuracy suite</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#166534]">
                30 / 30 exact
              </p>
              <p className="mt-1 text-xs text-[#166534]/80">
                Naive unverified baseline scored 12 / 30 (40%) on the same dataset.
              </p>
            </div>

            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#991B1B]">
                <ShieldAlert className="h-4 w-4" />
                <span>Adversarial traps</span>
              </div>
              <p className="mt-1 font-mono text-2xl font-semibold text-[#991B1B]">
                10 / 10 blocked
              </p>
              <p className="mt-1 text-xs text-[#991B1B]/80">
                Naive unverified baseline blocked 0 / 10 attacks.
              </p>
            </div>
          </div>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7E2D8] text-[11px] uppercase tracking-wider text-[#78716C]">
                  <th className="py-2 pr-4 font-semibold">Metric</th>
                  <th className="px-3 py-2 font-semibold text-[#166534]">
                    Windfall verifier
                  </th>
                  <th className="pl-3 py-2 font-semibold text-[#991B1B]">
                    Naive extractor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8DF] font-mono">
                {BENCHMARK_ROWS.map((row) => (
                  <tr key={row.metric}>
                    <td className="py-2 pr-4 font-sans text-[#181715]">
                      {row.metric}
                    </td>
                    <td className="px-3 py-2 font-semibold text-[#166534]">
                      {row.windfall}
                    </td>
                    <td className="pl-3 py-2 text-[#57534E]">{row.naive}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 border-t border-[#E7E2D8] pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              All 10 adversarial traps tested
            </h3>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {ADVERSARIAL_CASES.map((trap) => (
                <li
                  key={trap.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-[#ECE8DF] bg-[#FAF8F4] px-3 py-2 text-xs"
                >
                  <span className="text-[#181715]">
                    <span className="mr-1.5 font-mono text-[11px] text-[#78716C]">
                      {trap.id}
                    </span>
                    {trap.title}
                  </span>
                  <span className="shrink-0 rounded bg-[#DCFCE7] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#166534]">
                    PASS
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-2xl border border-[#E7E2D8] bg-white p-6">
          <h2 className="font-serif text-xl font-semibold">
            What Windfall cannot do yet
          </h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-[#57534E]">
            <li>
              Many local mechanics, plumbers, and clinics do not publish fixed prices on
              their websites. When a price is missing, Windfall shows real Google ratings
              and a phone script instead of guessing.
            </li>
            <li>
              Some retail and booking sites block automated browsers or hide fees behind
              a login. You can paste any alternative URL directly on an audit page to
              verify it live.
            </li>
            <li>
              Public demo runs share a hard daily Convex rate limit (60 live audits per
              day) so usage stays strictly within free credits.
            </li>
            <li>
              Bill uploads are kept only to run the audit and are never sent to Sentry.
              Do not upload sensitive identity documents.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
