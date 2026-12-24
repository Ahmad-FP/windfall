import { useMemo } from "react";
import { VerifyDiagram } from "../components/art/VerifyDiagram";
import { runLiveBenchmark } from "../lib/liveBenchmark";

interface VerifyPageProps {
  onNavigate: (path: string) => void;
}

const HOW_IT_WORKS = [
  {
    title: "Your bill",
    body: "Photos, voice notes, and pasted receipts are read line by line and added up against the printed total so math mistakes and extra fees stand out.",
  },
  {
    title: "Published prices",
    body: "Every price shown links back to the exact wording on the provider's current page. When a local business does not list rates online, you get their phone number, rating, and a short quote script.",
  },
  {
    title: "Introductory rates",
    body: "Promotional prices that increase after a few months are averaged over a full year so the real monthly cost appears up front.",
  },
  {
    title: "Reviews and privacy",
    body: "Businesses with fewer than 15 reviews are marked clearly so a brand-new listing does not outrank an established shop. Emails, phone numbers, and account numbers are removed before any error report leaves your browser.",
  },
];

const LIMITS = [
  "Most local mechanics, clinics, and home contractors do not publish fixed prices online, so you will often see nearby ratings and a call script to request an out-the-door quote.",
  "Some booking and retail sites block automated lookups or keep fees behind a login. You can paste any provider's link on an audit page to compare it directly.",
  "Public usage is capped each day so the free site stays online for everyone.",
  "Uploaded bill photos are only used to run your search. Avoid uploading identity documents.",
];

export function VerifyPage({ onNavigate }: VerifyPageProps) {
  const report = useMemo(() => runLiveBenchmark(), []);
  const overallRow = report.rows[0];
  const attacksPassed = report.attacks.filter((a) => a.passed).length;

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#171715]">
      <header className="border-b border-[#E6E6E1]">
        <div className="mx-auto flex h-[52px] max-w-3xl items-center justify-between px-5">
          <button
            type="button"
            onClick={() => onNavigate("/")}
            className="flex cursor-pointer items-center gap-2 border-0 bg-transparent p-0"
          >
            <img src="/windfall.svg" alt="" className="h-6 w-6" />
            <span className="text-[16px] font-semibold tracking-[-0.015em] text-[#171715]">
              Windfall
            </span>
          </button>
          <span className="text-[14px] text-[#5F5F5A]">How it works</span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-10">
        <div className="flex flex-col items-start justify-between gap-6 pb-8 sm:flex-row sm:items-center">
          <div className="max-w-md">
            <h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.02em] text-[#171715] sm:text-[32px]">
              How Windfall checks prices
            </h1>
            <p className="mt-2.5 text-[15px] leading-[1.5] text-[#5F5F5A]">
              Every bill total and competitor rate is matched against the
              original text before it appears on screen.
            </p>
          </div>
          <VerifyDiagram className="w-full max-w-[250px] shrink-0" />
        </div>

        <section>
          <dl className="divide-y divide-[#E6E6E1] border-y border-[#E6E6E1]">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.title}
                className="grid gap-1.5 py-4 sm:grid-cols-[150px_1fr] sm:gap-6"
              >
                <dt className="text-[14px] font-semibold text-[#171715]">
                  {item.title}
                </dt>
                <dd className="text-[14px] leading-[1.55] text-[#5F5F5A]">
                  {item.body}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-9">
          <h2 className="border-b border-[#E6E6E1] pb-2 text-[15px] font-semibold text-[#171715]">
            Good to know
          </h2>
          <ul className="divide-y divide-[#E6E6E1] text-[14px] leading-[1.55] text-[#5F5F5A]">
            {LIMITS.map((line, i) => (
              <li key={i} className="py-3">
                {line}
              </li>
            ))}
          </ul>
        </section>

        <section className="mt-8 border-t border-[#E6E6E1] pt-5">
          <details className="group">
            <summary className="cursor-pointer list-none text-[13px] font-medium text-[#5F5F5A] hover:text-[#171715]">
              Test suite details ({overallRow.windfallPassed}/{overallRow.total}{" "}
              sample bills, {attacksPassed}/{report.adversarialTotal} edge cases
              passing)
            </summary>

            <div className="mt-4">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-y border-[#E6E6E1] text-left text-[12px] font-medium text-[#5F5F5A]">
                    <th className="py-2 pr-4 font-medium">Check</th>
                    <th className="px-3 py-2 text-right font-medium text-[#0E6245]">
                      Windfall
                    </th>
                    <th className="py-2 pl-3 text-right font-medium">
                      Unchecked
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E6E6E1]">
                  {report.rows.map((row) => (
                    <tr key={row.label}>
                      <td className="py-2 pr-4 text-[13px] text-[#171715]">
                        {row.label}
                      </td>
                      <td className="px-3 py-2 text-right text-[13px] font-semibold text-[#0E6245]">
                        {row.windfallPassed}/{row.total}
                      </td>
                      <td className="py-2 pl-3 text-right text-[13px] text-[#5F5F5A]">
                        {row.naivePassed}/{row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </section>
      </main>
    </div>
  );
}
