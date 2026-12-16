import rulesData from "../data/rules.json" with { type: "json" };
import { IconArrowRight, IconShield } from "./Icons";

interface LandingViewProps {
  onStartClaim: () => void;
  onJumpConfirm: () => void;
}

export function LandingView({ onStartClaim, onJumpConfirm }: LandingViewProps) {
  return (
    <section className="panel reclaim-landing">
      <div className="hero-grid">
        <div className="landing-copy">
          <span className="eyebrow"><IconShield size={13} /> Financial rights intelligence / India</span>
          <h1 className="hero-title">When money gets stuck, <em>know what comes next.</em></h1>
          <p className="hero-copy">
            ReclaimR helps you examine failed and delayed digital payments against applicable
            RBI turnaround-time rules, understand what the available facts indicate, and prepare
            a structured complaint for your bank or the RBI Ombudsman.
          </p>
          <div className="landing-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-emerald" onClick={onStartClaim}>
              Examine a transaction <IconArrowRight size={15} />
            </button>
            <button type="button" className="btn" onClick={onJumpConfirm}>Enter details manually</button>
          </div>
          <div className="landing-footnote">
            <span className="landing-index">01 / 03</span>
            <span>Rule-based assessment · Evidence-led · Multilingual</span>
          </div>
        </div>

        <aside className="proof-card" aria-label="How ReclaimR examines a payment delay">
          <div>THE EVIDENCE ENGINE / PROCESS MAP</div>
          <div className="proof-node">
            <div><strong>01 — Establish the event</strong><div>Transaction date, channel and debit status</div></div>
            <span>INPUT</span>
          </div>
          <div className="proof-connector" />
          <div className="proof-node">
            <div><strong>02 — Test the time window</strong><div>Compare the facts with the relevant TAT rule</div></div>
            <span>RULE</span>
          </div>
          <div className="proof-connector" />
          <div className="proof-node" style={{ borderColor: "rgba(199,218,183,.55)" }}>
            <div><strong>03 — Prepare the next step</strong><div>Explain the result and assemble a complaint draft</div></div>
            <span style={{ color: "#d6e2c9" }}>ACTION</span>
          </div>
          <div className="orbit-caption">TRACEABLE LOGIC / HUMAN CONFIRMATION</div>
        </aside>
      </div>

      <div className="three-steps">
        <div className="mini-card">
          <div>01 / CAPTURE</div>
          <strong style={{ display: "block", margin: "8px 0 5px", fontFamily: "var(--serif)", fontSize: 19 }}>Bring the evidence</strong>
          <p style={{ margin: 0, fontSize: 12, color: "var(--ink-muted)", lineHeight: 1.7 }}>Upload a payment screenshot or enter the transaction facts yourself.</p>
        </div>
        <div className="mini-card">
          <div>02 / VERIFY</div>
          <strong style={{ display: "block", margin: "8px 0 5px", fontFamily: "var(--serif)", fontSize: 19 }}>See the rule logic</strong>
          <p style={{ margin: 0, fontSize: 12, color: "var(--ink-muted)", lineHeight: 1.7 }}>Review the time window, missing facts, assumptions and preliminary outcome.</p>
        </div>
        <div className="mini-card">
          <div>03 / RESPOND</div>
          <strong style={{ display: "block", margin: "8px 0 5px", fontFamily: "var(--serif)", fontSize: 19 }}>Make your case</strong>
          <p style={{ margin: 0, fontSize: 12, color: "var(--ink-muted)", lineHeight: 1.7 }}>Prepare a complaint draft in English, Hindi or Marathi and export it.</p>
        </div>
      </div>
      <div className="landing-legal">
        <span>REFERENCE FRAMEWORK</span>
        <strong>{rulesData.circular}</strong>
        <span>Preliminary information only. Outcomes depend on transaction facts and applicable rules.</span>
      </div>
    </section>
  );
}
