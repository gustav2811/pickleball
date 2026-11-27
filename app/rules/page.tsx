import Link from "next/link";
import { ReactNode } from "react";
import { Card } from "@/components/ui";

function CourtDiagram(): ReactNode {
  return (
    <svg viewBox="-30 -20 340 480" className="mx-auto w-full max-w-[280px]" role="img" aria-label="Pickleball court diagram">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="currentColor" />
        </marker>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth="3">
        <rect x="0" y="0" width="200" height="440" />
        <line x1="0" y1="150" x2="200" y2="150" />
        <line x1="0" y1="290" x2="200" y2="290" />
        <line x1="100" y1="0" x2="100" y2="150" />
        <line x1="100" y1="290" x2="100" y2="440" />
      </g>
      <rect x="0" y="150" width="200" height="140" fill="currentColor" opacity="0.14" />
      <line x1="-14" y1="220" x2="214" y2="220" stroke="currentColor" strokeWidth="7" />
      <path
        d="M150 470 L150 430 L50 60"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeDasharray="10 8"
        markerEnd="url(#arrow)"
        transform="translate(0 -20)"
      />
      <g fill="currentColor" fontSize="15" fontFamily="inherit" fontWeight="600">
        <text x="100" y="192" textAnchor="middle">
          KITCHEN
        </text>
        <text x="100" y="262" textAnchor="middle">
          KITCHEN
        </text>
        <text x="100" y="212" textAnchor="middle" fontSize="12" opacity="0.8">
          no volleys
        </text>
        <text x="215" y="224" fontSize="13">
          net
        </text>
        <text x="215" y="80" fontSize="13">
          serve
        </text>
        <text x="215" y="96" fontSize="13">
          lands here
        </text>
        <text x="215" y="400" fontSize="13">
          server
        </text>
        <text x="100" y="75" textAnchor="middle" fontSize="12" opacity="0.7">
          7 ft
        </text>
      </g>
    </svg>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }): ReactNode {
  return (
    <div className="flex gap-3">
      <span className="badge shrink-0">{n}</span>
      <div>
        <div className="disp text-xl">{title}</div>
        <p className="text-lg">{children}</p>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }): ReactNode {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="rule disp pb-2 text-3xl">{title}</h2>
      {children}
    </section>
  );
}

export default function RulesPage(): ReactNode {
  return (
    <div className="flex h-dvh flex-col gap-6 overflow-y-auto p-5 pb-16">
      <div className="flex items-center justify-between">
        <Link href="/" className="pill !min-h-12 !px-5 !text-base">
          ← Back
        </Link>
        <span className="label">first time? start here</span>
      </div>

      <h1 className="disp text-6xl">How to play</h1>

      <Card className="flex flex-col gap-2">
        <p className="label">The 30-second version</p>
        <ul className="list-disc space-y-1 pl-5 text-xl">
          <li>Two teams of two hit a plastic ball over a low net.</li>
          <li>Serve underhand, diagonally across the net.</li>
          <li>Let the ball bounce once on each side first.</li>
          <li>Stay out of the kitchen when you volley.</li>
          <li>Only the serving team scores. Have fun.</li>
        </ul>
      </Card>

      <Section title="Today's format">
        <Step n={1} title="Nine minutes of play">
          Play normal pickleball on your court. Keep count of points as you go.
        </Step>
        <Step n={2} title="One minute to switch">
          Finish your rally when the timer ends. One of you enters the score in the app, someone on the other team taps accept.
        </Step>
        <Step n={3} title="New partner, new court">
          The next round is drawn once every score is in. Winners play with winners. Couples stay together all day.
        </Step>
        <p className="text-lg">
          Your points count for you personally, so every point matters, even in a loss. Most wins takes the crown, ties are
          settled by point difference.
        </p>
      </Section>

      <Section title="The court">
        <CourtDiagram />
        <p className="text-lg">
          The kitchen is the zone 7 ft either side of the net. The serve must clear it and land in the diagonal box beyond it.
        </p>
      </Section>

      <Section title="Serving">
        <ul className="list-disc space-y-2 pl-5 text-lg">
          <li>Underhand, contact below the waist, one foot behind the baseline.</li>
          <li>Serve diagonally to the opposite box. Landing on a line counts as in.</li>
          <li>Landing in the kitchen is a fault.</li>
          <li>Serve from the right when your team&apos;s score is even, from the left when it&apos;s odd.</li>
          <li>Each player on a team serves until they lose a rally, then the serve moves on. The very first server of a game gets only one turn.</li>
        </ul>
      </Section>

      <Section title="The two-bounce rule">
        <div className="flex flex-col gap-3">
          <Step n={1} title="Serve bounces">
            The receiving team lets the serve bounce before hitting it.
          </Step>
          <Step n={2} title="Return bounces">
            The serving team lets the return bounce before hitting it.
          </Step>
          <Step n={3} title="Now it's open">
            After those two bounces you can volley (hit it out of the air) or play it off the bounce.
          </Step>
        </div>
      </Section>

      <Section title="The kitchen">
        <ul className="list-disc space-y-2 pl-5 text-lg">
          <li>No volleying while you&apos;re standing in the kitchen or touching its line.</li>
          <li>You can step in to hit a ball that has bounced.</li>
          <li>Momentum carrying you in after a volley is also a fault.</li>
        </ul>
      </Section>

      <Section title="Scoring">
        <ul className="list-disc space-y-2 pl-5 text-lg">
          <li>Only the serving team can win a point.</li>
          <li>Win a rally when serving: point, and you serve again.</li>
          <li>Lose a rally when serving: no point, serve passes on.</li>
          <li>A normal game goes to 11, win by 2. Today we play against the clock instead.</li>
        </ul>
      </Section>

      <Section title="Faults (you lose the rally)">
        <ul className="list-disc space-y-2 pl-5 text-lg">
          <li>Ball into the net or out of bounds.</li>
          <li>Volleying before the ball has bounced on each side.</li>
          <li>Volleying from inside the kitchen.</li>
          <li>Serve into the net, wrong box, or the kitchen.</li>
          <li>Hitting the ball twice, or it hits you.</li>
        </ul>
      </Section>

      <Section title="Good manners">
        <ul className="list-disc space-y-2 pl-5 text-lg">
          <li>Call the score out loud before every serve.</li>
          <li>Unsure if it was in? Give your opponents the call.</li>
          <li>Say &quot;ball!&quot; if one rolls onto a neighbouring court.</li>
          <li>Tap paddles at the end. Winners buy the first round. 🥒</li>
        </ul>
      </Section>

      <p className="text-center text-sm">
        Full rules at{" "}
        <a className="underline" href="https://usapickleball.org/rules/summary/" target="_blank" rel="noreferrer">
          usapickleball.org
        </a>
      </p>
    </div>
  );
}
