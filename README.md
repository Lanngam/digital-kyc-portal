## Digital KYC Web App (No AI/ML)

Lightweight full-stack demo implementing the optimized Digital KYC flow without AI/ML features. Frontend is vanilla JS/CSS served by an Express backend with simple rule-based validation and attempt tracking.

### Prerequisites
- Node.js 18+

### Install & Run
```bash
npm install
npm start
# open http://localhost:3000
```

### Features
- Guided 7-step flow: select document → scan (quality slider) → upload → photo → selfie → validation → approval.
- PAN + Aadhar enforced; passport validity ≥ 6 months; max 3 attempts per step.
- Duplicate check (simple in-memory) and rule-based validation; background-friendly retries on UI.
- Clear progress, microcopy, tooltips, and attempt visibility to reduce drop-off.

### Notes
- Files are held in-memory for demo; replace with persistent storage and production-grade auth/security for real deployment.

