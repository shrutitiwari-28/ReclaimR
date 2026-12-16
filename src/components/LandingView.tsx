import { lazy, Suspense } from "react";
import rulesData from "../data/rules.json" with { type: "json" };
import { IconArrowRight } from "./Icons";

const ScrollGradientReveal = lazy(
  () => import("@/components/ui/scroll-gradient-reveal")
);

interface LandingViewProps {
  onStartClaim: () => void;
  onJumpConfirm: () => void;
}

export function LandingView({ onStartClaim, onJumpConfirm }: LandingViewProps) {
  return (
    <>
    <section className="panel reclaim-landing">
      <div className="hero-grid">
        <div className="landing-copy">
          <h1 className="hero-title">
            When money gets stuck, <em>know what comes next.</em>
          </h1>
          <p className="hero-copy">
            ReclaimR helps you examine failed and delayed digital payments against applicable
            RBI turnaround-time rules, understand what the available facts indicate, and prepare
            a structured complaint for your bank or the RBI Ombudsman.
          </p>
          <div className="landing-actions">
            <button type="button" className="btn btn-emerald btn-hero" onClick={onStartClaim}>
              Examine a transaction <IconArrowRight size={16} />
            </button>
            <button type="button" className="btn btn-hero" onClick={onJumpConfirm}>
              Enter details manually
            </button>
          </div>
          <div className="landing-footnote">
            <span className="landing-index">01 / 03</span>
            <span className="landing-sep" aria-hidden="true">·</span>
            <span>Rule-based assessment</span>
            <span className="landing-sep" aria-hidden="true">·</span>
            <span>Evidence-led</span>
            <span className="landing-sep" aria-hidden="true">·</span>
            <span>Multilingual</span>
          </div>
        </div>

        <aside className="proof-card" aria-label="How ReclaimR examines a payment delay">
          <div className="proof-node">
            <strong>01 — Establish the event</strong>
            <div className="proof-node-sub">Transaction date, channel and debit status</div>
          </div>
          <div className="proof-connector" aria-hidden="true" />
          <div className="proof-node">
            <strong>02 — Test the time window</strong>
            <div className="proof-node-sub">Compare the facts with the relevant TAT rule</div>
          </div>
          <div className="proof-connector" aria-hidden="true" />
          <div className="proof-node proof-node-accent">
            <strong>03 — Prepare the next step</strong>
            <div className="proof-node-sub">Explain the result and assemble a complaint draft</div>
          </div>
        </aside>
      </div>

      <div className="three-steps">
        <div className="mini-card">
          <div className="step-kicker">01 / CAPTURE</div>
          <strong className="mini-card-title">Bring the evidence</strong>
          <p className="mini-card-copy">
            Upload a payment screenshot or enter the transaction facts yourself.
          </p>
        </div>
        <div className="mini-card">
          <div className="step-kicker">02 / VERIFY</div>
          <strong className="mini-card-title">See the rule logic</strong>
          <p className="mini-card-copy">
            Review the time window, missing facts, assumptions and preliminary outcome.
          </p>
        </div>
        <div className="mini-card">
          <div className="step-kicker">03 / RESPOND</div>
          <strong className="mini-card-title">Make your case</strong>
          <p className="mini-card-copy">
            Prepare a complaint draft in English, Hindi or Marathi and export it.
          </p>
        </div>
      </div>

      <div className="landing-legal">
        <span className="landing-legal-label">Reference Framework</span>
        <span className="landing-sep" aria-hidden="true">|</span>
        <strong className="landing-legal-ref">{rulesData.circular}</strong>
        <span className="landing-sep" aria-hidden="true">|</span>
        <span>Preliminary information only. Outcomes depend on transaction facts and applicable rules.</span>
      </div>
    </section>

    <div className="sgr-fullbleed no-print">
      <Suspense fallback={null}>
        <ScrollGradientReveal
          beforeColor="#F7F5EE"
          gradient={["#E6EFEA", "#B2CBBF", "#5F8D78", "#275340"]}
          afterColor="#143629"
          scrollLength={2.2}
          waveHeight={0.6}
          waveWidth={0.28}
          wavePosition={0.5}
          softness={0.4}
          grain={4}
          smoothness={0.12}
          beforeText="When a payment stalls,"
          beforeText2="the clock starts ticking."
          beforeTextColor="#143629"
          beforeTextColor2="rgba(20, 54, 41, 0.55)"
          afterText="Know the RBI deadline."
          afterText2="Claim what you're owed."
          afterTextColor="#F7F5EE"
          afterTextColor2="rgba(247, 245, 238, 0.62)"
          fontSize={56}
          tabletFontSize={44}
          phoneFontSize={32}
          fontWeight={500}
          fontFamily="var(--font-display)"
          letterSpacing="-0.03em"
          lineHeight={1.08}
          label="ReclaimR RBI turnaround-time transition"
        />
      </Suspense>
    </div>
    </>
  );
}
