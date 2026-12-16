# ReclaimR
### Evidence. Regulatory Intelligence. Action.

**An evidence-backed complaint preparation platform for failed and delayed digital payments in India.**

**Hackathon:** Buildathon 1.0 – Round 2  
**Category:** Open Innovation  
**Team:** Comet and Pray

[Live Demo](https://reclaimr-rose.vercel.app/) | [GitHub Repository](https://github.com/shrutitiwari-28/ReclaimR)

---

## The Problem

When a digital payment fails, remains pending or gets delayed after a customer's account has been debited, consumers often struggle to understand what happened, identify applicable banking timelines, organise transaction evidence and prepare a proper complaint.

Generic AI-generated answers are not enough. Consumers need traceable regulatory references, understandable calculations and transparent explanations.

## Our Solution

ReclaimR brings transaction evidence, regulatory evaluation and complaint preparation into one workflow.

It combines AI-assisted evidence extraction with a deterministic regulatory rule engine to help consumers understand supported failed-payment scenarios and prepare structured complaints.

## Key Features

- **AI-assisted evidence extraction:** Extracts transaction details from uploaded payment screenshots.
- **Fact confirmation:** Allows users to review and correct extracted information.
- **Evidence provenance:** Supports correction history and conflict reconciliation.
- **Deterministic regulatory engine:** Evaluates supported payment scenarios against structured, RBI-referenced rules.
- **TAT calculation:** Calculates applicable turnaround-time deadlines.
- **Potential compensation assessment:** Presents conditional calculations with appropriate review requirements.
- **Explainable results:** Displays rule references, verification status and calculation details.
- **Complaint generation:** Prepares structured complaint letters.
- **Multilingual support:** English, Hindi and Marathi.
- **Accessibility:** Includes read-aloud functionality.
- **Reliability:** Includes draft preservation, offline-aware functionality and API security measures.

## How It Works

1. Upload transaction evidence.
2. Extract relevant transaction information.
3. Review, confirm or correct extracted facts.
4. Evaluate the transaction using the deterministic rule engine.
5. Inspect applicable rules, deadlines and results.
6. Generate a structured complaint letter.
7. Access the workflow in English, Hindi or Marathi.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript |
| Build Tool | Vite |
| AI Extraction | Google Gemini API |
| API Runtime | Vercel Edge Functions |
| Regulatory Engine | Deterministic TypeScript |
| Rule Data | Structured JSON datasets |
| Offline Support | Vite PWA and Service Worker |
| Local Storage | IndexedDB utilities |
| Testing | Node.js native test runner |
| Deployment | Vercel |

## Architecture

~~~text
User
 |
 v
React + TypeScript Interface
 |
 v
Transaction Evidence Upload
 |
 v
AI-Assisted Extraction
 |
 v
User Fact Confirmation
 |
 v
Evidence Reconciliation
 |
 v
Deterministic Regulatory Engine
 |
 v
TAT and Rule Evaluation
 |
 v
Explainable Results
 |
 v
Complaint Letter Generation
 |
 v
English / Hindi / Marathi
~~~

**Core principle:** AI assists with evidence extraction. Deterministic logic evaluates supported regulatory conditions. Users retain control over fact confirmation and complaint preparation.

## API Endpoints

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/extract` | POST | Validates evidence and performs AI-assisted extraction with manual fallback. |
| `/api/health` | GET / HEAD | Reports service health status. |

## Getting Started

### Prerequisites

- Node.js
- npm
- Vercel account for local API development
- Gemini API key for AI-assisted extraction

### 1. Clone the repository

~~~bash
git clone https://github.com/shrutitiwari-28/ReclaimR.git
cd ReclaimR
~~~

### 2. Install dependencies

~~~bash
npm install
~~~

### 3. Configure environment variables

Configure `GEMINI_API_KEY` as a server-side environment variable in Vercel.

Never expose API keys in frontend code or commit secrets to GitHub.

### 4. Start the frontend

~~~bash
npm run dev
~~~

### 5. Run with Vercel API functions

~~~bash
npx vercel dev
~~~

Link the project and configure the required environment variables before testing the API functions locally.

## Tests and Production Build

Run automated tests:

~~~bash
npm test
~~~

Create the production build:

~~~bash
npm run build
~~~

Run lint checks:

~~~bash
npm run lint
~~~

### Verified Development Results

- 19 automated tests passed in the reported test run.
- TypeScript compilation passed.
- Vite production build passed.
- PWA service-worker generation completed successfully.

## Live Demo

**Application:** https://reclaimr-rose.vercel.app/

## Innovation

ReclaimR distinguishes between extracting information and evaluating regulatory conditions.

Instead of relying on an AI-generated regulatory conclusion, it combines AI-assisted evidence extraction, user-controlled fact confirmation, deterministic rule evaluation and traceable explanations.

This makes payment dispute assistance more structured, understandable and transparent.

## Disclaimer

ReclaimR is an independent consumer assistance prototype. It is not affiliated with or endorsed by the Reserve Bank of India.

It does not issue official regulatory decisions or guarantee compensation. Results are limited to supported scenarios and depend on the accuracy and completeness of transaction information and applicable rule conditions.

---

**ReclaimR | Team Comet and Pray**  
**Buildathon 1.0 – Round 2 | Open Innovation**
