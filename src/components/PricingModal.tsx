import {
  getUpgradeReason,
  PRICING_CATALOG,
  type FeatureKey,
  type PlanTier
} from "../engine/entitlements.ts";
import "./PricingModal.css";

interface PricingModalProps {
  open: boolean;
  activePlan: PlanTier;
  highlightFeature?: FeatureKey | null;
  t: Record<string, string>;
  onSelectPlan: (plan: PlanTier) => void;
  onClose: () => void;
}

export function PricingModal({
  open,
  activePlan,
  highlightFeature,
  t,
  onSelectPlan,
  onClose
}: PricingModalProps) {
  if (!open) return null;

  return (
    <div
      className="pm-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-label={t.pricingModalTitle}
    >
      <div className="pm-dialog">
        <div className="pm-header">
          <div>
            <span className="eyebrow">{t.pricingModalEyebrow}</span>
            <h2 className="pm-title">{t.pricingModalTitle}</h2>
          </div>
          <button type="button" className="btn" onClick={onClose}>
            {t.pricingClose}
          </button>
        </div>

        <div className="pm-pledge">
          <strong>Ethical Pledge:</strong> {PRICING_CATALOG.ethicalPledge}
        </div>

        {highlightFeature && (
          <div className="notice-banner warn" style={{ marginBottom: 0 }}>
            <strong>Feature Info:</strong> {getUpgradeReason(highlightFeature)}
          </div>
        )}

        <div className="pm-grid">
          {PRICING_CATALOG.plans.map((plan) => {
            const tier = plan.id as PlanTier;
            const isCurrent = activePlan === tier;
            return (
              <div key={plan.id} className={`pm-card ${isCurrent ? "active" : ""}`}>
                <div className="pm-card-head">
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                    <span className="badge-tag badge-confirmed">{plan.badge}</span>
                    {isCurrent && <span className="badge-tag">{t.pricingActiveBadge}</span>}
                  </div>
                  <h3 className="pm-plan-name">{plan.name}</h3>
                  <div className="pm-price">{plan.billingLabel}</div>
                  <p className="pm-tagline">{plan.tagline}</p>
                </div>

                <ul className="pm-list">
                  {plan.highlights.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>

                <button
                  type="button"
                  className={`btn ${isCurrent ? "" : "btn-primary"}`}
                  onClick={() => onSelectPlan(tier)}
                  disabled={isCurrent}
                >
                  {isCurrent ? t.pricingActiveBadge : `${t.pricingActivateDemo}: ${plan.name}`}
                </button>
              </div>
            );
          })}
        </div>

        <div className="pm-hardship">
          <strong>Hardship Waiver &amp; Civic Aid:</strong> {PRICING_CATALOG.hardshipWaiverNote}
        </div>
      </div>
    </div>
  );
}

export default PricingModal;
