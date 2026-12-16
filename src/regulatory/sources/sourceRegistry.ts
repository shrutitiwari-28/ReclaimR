import type { RegulatorySourceRecord } from "../schemas/regulatoryTypes.ts";

export const REGULATORY_SOURCES: Record<string, RegulatorySourceRecord> = {
  RBI_TAT_2019_67: {
    id: "RBI_TAT_2019_67",
    title:
      "Harmonisation of Turn Around Time (TAT) and customer compensation for failed transactions using authorised Payment Systems",
    referenceNumber: "RBI/2019-20/67 · DPSS.CO.PD No.629/02.01.014/2019-20",
    issuingAuthority: "Reserve Bank of India (Department of Payment and Settlement Systems)",
    publicationDate: "2019-09-20",
    effectiveDate: "2019-10-15",
    relevantClauses: [
      "General Instructions (T, R, domestic scope, suo moto compensation)",
      "Annex — Turn Around Time (TAT) and Compensation for Failed Transactions (Items 1 to 8)"
    ],
    officialUrl: "https://www.rbi.org.in/Scripts/NotificationUser.aspx?Id=11693&Mode=0",
    lastVerifiedDate: "2026-12-16",
    status: "ACTIVE",
    relatedDocuments: [
      "https://www.rbi.org.in/Commonperson/english/scripts/Notification.aspx?Id=3074"
    ]
  },
  RB_IOS_2026_SCHEME: {
    id: "RB_IOS_2026_SCHEME",
    title: "The Reserve Bank – Integrated Ombudsman Scheme, 2026",
    referenceNumber: "RB-IOS, 2026 (SCHEME16012026_A)",
    issuingAuthority: "Reserve Bank of India",
    publicationDate: "2026-01-16",
    effectiveDate: "2026-07-01",
    relevantClauses: [
      "Clause 10 (Grounds for non-maintainability / 30-day or network timeline & 90-day filing window)",
      "Clause 20 (Repeal and savings / transition from RB-IOS, 2021)"
    ],
    officialUrl: "https://rbidocs.rbi.org.in/rdocs/content/pdfs/SCHEME16012026_A.pdf",
    lastVerifiedDate: "2026-12-16",
    status: "ACTIVE",
    relatedDocuments: [
      "https://www.rbi.org.in/commonman/english/scripts/FAQs.aspx?Id=3407"
    ]
  },
  RB_IOS_2026_FAQ: {
    id: "RB_IOS_2026_FAQ",
    title: "Reserve Bank – Integrated Ombudsman Scheme, 2026 — Frequently Asked Questions",
    referenceNumber: "RBI Common Man FAQ Id=3407",
    issuingAuthority: "Reserve Bank of India",
    publicationDate: "2026-07-01",
    effectiveDate: "2026-07-01",
    relevantClauses: [
      "Prior complaint to Regulated Entity, 30-day / higher timeline, and 90-day filing period"
    ],
    officialUrl: "https://www.rbi.org.in/commonman/english/scripts/FAQs.aspx?Id=3407",
    lastVerifiedDate: "2026-12-16",
    status: "ACTIVE",
    relatedDocuments: [
      "https://rbidocs.rbi.org.in/rdocs/content/pdfs/SCHEME16012026_A.pdf"
    ]
  },
  RBI_ODR_2020_21: {
    id: "RBI_ODR_2020_21",
    title: "Online Dispute Resolution (ODR) System for Digital Payments",
    referenceNumber: "RBI/2020-21/21 · DPSS.CO.PD No.116/02.12.004/2020-21",
    issuingAuthority: "Reserve Bank of India (Department of Payment and Settlement Systems)",
    publicationDate: "2020-08-06",
    effectiveDate: "2020-08-06",
    relevantClauses: [
      "ODR framework for failed/disputed digital payment transactions"
    ],
    officialUrl: "https://www.rbi.org.in/scripts/FS_Notification.aspx?Id=11946",
    lastVerifiedDate: "2026-12-16",
    status: "ACTIVE",
    relatedDocuments: [
      "https://m.rbi.org.in/Scripts/NotificationUser.aspx?Id=11946&Mode=0"
    ]
  }
};

export function getSourceById(sourceId: string): RegulatorySourceRecord | null {
  return REGULATORY_SOURCES[sourceId] ?? null;
}

export function listAllSources(): RegulatorySourceRecord[] {
  return Object.values(REGULATORY_SOURCES);
}
