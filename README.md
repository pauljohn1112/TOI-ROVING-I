<p align="left">
  <img src="public/toi-logo.png" alt="TOI Field Official Logo" width="88" />
</p>

# TOI Spatial Understanding Tool (TOI Field)

## Live App & Mobile PWA Install

- **Launch Live App:** [https://ais-pre-xhbzabc72patn2qufyaw5c-753089626251.asia-southeast1.run.app](https://ais-pre-xhbzabc72patn2qufyaw5c-753089626251.asia-southeast1.run.app)
- **Install on Android:** Open the link above in Chrome, tap the menu (`⋮`), and select **Install app** or **Add to Home screen**.
- **Install on iPhone / iPad:** Open the link above in Safari, tap **Share**, and select **Add to Home Screen**.

> *Self-hosting option:* If you also want to deploy this GitHub repository to your own Node.js host (Render, Railway, or Google Cloud Run), set Build Command to `npm run build`, Start Command to `npm start`, and add `GEMINI_API_KEY` in the host's private Environment Variables.

---

## What This App Is

**TOI Spatial Understanding Tool** (installed on mobile as **TOI Field**) is a mobile-first visual investigative journalism and civic-audit toolkit. Rather than acting as a generic image analyzer, it functions as a structured field desk in a reporter’s pocket—designed to compare what your camera sees on the ground directly against Indian statutes, government notifications, Supreme Court guidelines, and municipal tender terms.

It is built as an installable **Progressive Web App (PWA)**, meaning it can be saved straight to a phone’s home screen from a browser, works smoothly one-handed in the field, and stores your reference rulebooks and saved case dossiers offline on the device.

---

## Core Architecture: 11 Beat Lenses + A Permanent Legal Vault

### 1. 11 Specialized Investigative Lenses

The app groups field reporting into 11 dedicated modes, each pre-configured with its own Indian regulatory framework and audit checklist:

- **Civic Works & Public Spending:** Public Works & Tender Loophole Auditor, Before-vs-After Claim Verifier, and Public Services Spot-Checker (PDS ration shops, mid-day meals, primary health clinics).
- **Road, Transport & Student Safety:** Traffic Violations Inspector (MV Act), Road Transport & Commercial Vehicle Violations (CMVR), and School Safety & School Bus Violations (Supreme Court & CBSE/NCPCR norms).
- **Governance, Law & Public Order:** Election Code & Illegal Hoarding Inspector (ECI MCC / RPA), Construction Safety & Environmental Scanner (CPCB/NGT/BOCW), and Bharatiya Nyaya Sanhita (BNS, 2023) Civic Violation Screener.
- **Field Intelligence:** Rally, Crowd & Deployment Spatial Counter, and Silent Speech, Lip & Gesture Lead Decoder (strictly framed as unverified reporting leads).

### 2. Permanent Notifications, Acts & Civic Tenders Vault

The Vault holds universal tender baselines (such as standard conditions common to road resurfacing, water supply maintenance, or community hall works) alongside central/state Acts and government circulars. Once a document is stored and toggled to **Auto-Apply**, the app automatically checks every relevant photo against those baseline rules—even when you don’t have a site-specific tender in hand. You can also upload new PDFs permanently on your phone or commit them directly into your GitHub repository so every device shares the same rulebook.

---

## How It Functions (Step by Step)

1. **Capture on Location:** Select a lens, open the **Live Camera** to take a photo or a 15-second silent video clip (or upload existing media—including a second “Before / Official Claim” photo in Before-vs-After mode), and optionally tap to attach GPS coordinates and field notes.
2. **Layer Your Rules:** Your pinned permanent Vault documents apply automatically for that lens. If you have a specific work order, tender PDF, or municipal circular for that exact site, you can attach it and extract its visually verifiable clauses into a live checklist.
3. **Dual-Engine Audit:** When you run the audit, the server evaluates the evidence through two parallel engines:
   - **Spatial Visual Forensics:** Pinpoints exact anomalies, hazards, or counted units directly on the photograph using interactive bounding boxes and markers, explains what is visually observed, cites the matching legal section or tender clause, and recommends what to verify physically on-site.
   - **Calibrated Decisions Scoring:** Evaluates each statutory rule and extracted tender clause independently to produce calibrated breach probabilities, confidence levels, and severity scores—giving you a quick, disciplined measure of how strong the visual evidence is.
4. **Newsroom Desk, RTI & Offline Case Files:** Every audit generates pointed right-of-reply questions for officials or contractors, a ready-to-file RTI / official query draft, and an interactive follow-up Q&A desk grounded in the attached photo and documents. Findings are explicitly framed with journalistic verification guardrails (separating visible leads from formal legal proof) and can be saved locally in **Cases** or exported as a Markdown dossier.
