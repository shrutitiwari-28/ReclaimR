import type { ClaimInput } from "../engine/ruleEngine.ts";
import { exportDraftsToCsv, type B2BOrgProfile } from "../engine/entitlements.ts";
import "./PricingModal.css";

interface B2BOrganizationBannerProps {
  profile: B2BOrgProfile;
  drafts: Record<string, ClaimInput>;
  t: Record<string, string>;
  onChangeProfile: (next: B2BOrgProfile) => void;
}

export function B2BOrganizationBanner({
  profile,
  drafts,
  t,
  onChangeProfile
}: B2BOrganizationBannerProps) {
  const draftCount = Object.keys(drafts).length;

  function handleExportCsv() {
    const csv = exportDraftsToCsv(drafts, profile);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safePrefix = (profile.caseRefPrefix || "reclaimr").replace(/[^a-zA-Z0-9_-]/g, "_");
    a.href = url;
    a.download = `${safePrefix}_cases_export.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return (
    <section className="b2b-banner no-print" aria-label={t.b2bBannerTitle}>
      <div className="b2b-banner-head">
        <div>
          <span className="badge-tag badge-confirmed">B2B / NGO DESK ACTIVE</span>
          <strong style={{ marginLeft: 8, fontSize: 14 }}>{t.b2bBannerTitle}</strong>
          <div style={{ fontSize: 12, color: "var(--ink-muted)", marginTop: 2 }}>
            {t.b2bBannerSubtitle}
          </div>
        </div>

        <button
          type="button"
          className="btn btn-emerald"
          onClick={handleExportCsv}
          disabled={draftCount === 0}
        >
          {t.b2bExportCsv} ({draftCount})
        </button>
      </div>

      <div className="b2b-grid">
        <label className="field-label">
          Organization Name (Letterhead)
          <input
            className="field-input"
            type="text"
            value={profile.orgName}
            onChange={(e) => onChangeProfile({ ...profile, orgName: e.target.value })}
            placeholder="e.g., Janata Consumer Aid Clinic"
          />
        </label>

        <label className="field-label">
          Counselor / Officer Name
          <input
            className="field-input"
            type="text"
            value={profile.counselorName}
            onChange={(e) => onChangeProfile({ ...profile, counselorName: e.target.value })}
            placeholder="e.g., Adv. Meera Deshmukh"
          />
        </label>

        <label className="field-label">
          Case Reference Prefix
          <input
            className="field-input"
            type="text"
            value={profile.caseRefPrefix}
            onChange={(e) => onChangeProfile({ ...profile, caseRefPrefix: e.target.value })}
            placeholder="e.g., CAC-2026"
          />
        </label>
      </div>
    </section>
  );
}

export default B2BOrganizationBanner;
