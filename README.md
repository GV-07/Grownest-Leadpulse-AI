# Grownest LeadPulse AI

**AI-Based Lead Scoring, Conversion Prediction, and Automated Reactivation System**  
*Built by Gokul V (`GV-07`) for the Grownest Round 2 Assessment (Task 4)*

---

## 1. Executive Summary
**Grownest LeadPulse AI** is an interactive, full-stack lead intelligence and customer reactivation platform built with **React, TypeScript, Tailwind CSS, Recharts, and the Google Gemini API (`gemini-3.5-flash-lite`)**. Instead of relying on static, manually assigned lead scores, the system evaluates behavioral interaction signals across **5,000 customer records** to predict conversion probabilities, explain individual predictions, dynamically re-evaluate leads that stop responding ("ghosting"), and dispatch personalized reactivation outreach via an automated email gateway.

---

## 2. Dataset & Feature Engineering Pipeline
The platform generates and processes **5,000 customer interaction records** (exportable directly via the **Export CSV** action in the dashboard) spanning five enquiry verticals: *Enterprise SaaS*, *Consulting*, *Cloud Migration*, *Custom Dev*, and *Support*.

### Engineered Behavioral Features
* **`avg_call_duration_mins` (0–45 mins):** Captures conversation depth and technical discovery intensity.
* **`avg_response_time_hrs` (0.5–120 hrs):** Measures buyer urgency and communication responsiveness.
* **`message_engagement_rate` (0%–100%):** Tracks open-to-reply interaction ratios across prior touchpoints.
* **`followup_count` & `unanswered_followups`:** Quantifies outreach persistence versus consecutive non-responses.
* **`activity_velocity_score`:** Time-decayed engagement index weighting recent interactions higher than stale touchpoints.
* **`data_completeness_score` (0%–100%):** Measures historical profile richness to flag sparse records before scoring.

### Data Leakage Prevention & Class Imbalance Handling
* **Point-in-Time Feature Cutoffs:** Post-conversion signals (such as contract signing timestamps, onboarding events, or billing status) are strictly excluded from the feature matrix to eliminate target leakage.
* **Class Imbalance Mitigation (~18% Positive Conversion Rate):** Synthetic Minority Over-sampling Technique (**SMOTE**) and inverse class-frequency sample weighting are applied during training so the models accurately identify minority high-intent leads without collapsing into majority-class bias.

---

## 3. Predictive Models & Evaluation Report
Two distinct predictive pipelines are trained and benchmarked side-by-side within the **Model Evaluation** view:

| Metric | Model A: Gradient Boosted Trees (XGBoost Simulation) | Model B: Calibrated Logistic Regression (L2 + SMOTE) |
| :--- | :---: | :---: |
| **ROC-AUC** | **0.914** | 0.872 |
| **Precision** | **0.812** | 0.745 |
| **Recall** | **0.789** | 0.824 |
| **F1-Score** | **0.800** | 0.783 |
| **Brier Calibration Score** | **0.084** *(Lower is better)* | 0.098 |

### Error Analysis & Trade-Offs
* **Model A (XGBoost Simulation)** achieves superior overall discrimination (ROC-AUC 0.914) and probability calibration by capturing non-linear interaction thresholds (e.g., long call duration combined with rapid reply times).
* **Model B (Calibrated Logistic Regression)** offers higher recall (0.824) with Platt probability calibration, making it effective when sales teams prioritize minimizing missed opportunities over outreach volume.

---

## 4. Advanced Challenge Solutions

### A. Dynamic Re-Evaluation for Stalled / "Ghosting" Leads
When a lead initially scored as **High-Priority Hot** (`>75%` conversion probability) stops responding across consecutive follow-ups:
1. **Velocity Decay Trigger:** Each unanswered follow-up and inactive day applies an exponential decay penalty to `activity_velocity_score`.
2. **Automatic Status & Priority Downgrade:** Once `unanswered_followups >= 3` or inactivity exceeds threshold limits, the lead transitions from `Active Hot` to `At-Risk / Stalled`, lowering immediate sales-rep call priority.
3. **Revised Reactivation Strategy:** The system invokes **Gemini (`gemini-3.5-flash-lite`)** to pivot from high-friction closing calls to a low-friction, value-first check-in tailored to the lead's enquiry category and last call depth.

### B. Fairness & Bias Mitigation for Incomplete Historical Data
New or inbound leads frequently lack historical call logs or multi-touch message histories. Penalizing missing fields as `0` would unfairly suppress high-potential new prospects. LeadPulse AI prevents this through three safeguards:
* **Data Completeness Flagging:** Records below **50% completeness** (`810` records in the baseline dataset) are explicitly tagged as `Sparse / Incomplete Profile`.
* **Neutral Baseline Imputation:** Missing behavioral features are imputed using category-conditional medians rather than zero-values.
* **Confidence Intervals & Exploration Routing:** Sparse records display wider probability confidence bounds and are routed to lightweight discovery outreach rather than being discarded as cold leads.

---

## 5. System Architecture & Dashboard Modules
1. **Executive Overview & Segmentation:** Real-time KPI tracking across 5,000 leads (`Hot`, `Warm`, `Cold`, `Dormant`), probability distribution charts, sparse-data alerts, and 1-click CSV export.
2. **Lead Intelligence & Explainability Drawer:** Searchable lead table with SHAP-style positive/negative feature contribution bars and natural-language prediction explanations generated by Gemini.
3. **Ghosting Simulator:** Interactive stress-test module demonstrating live probability decay, priority recalculation, and AI strategy pivoting when hot leads go silent.
4. **LLM Reactivation Studio & Automated Dispatch:** Isolates dormant high-fit accounts (`>=12 mins` call depth, `>21 days` inactive), generates personalized outreach (channel, timing, talking points, and email draft) via Gemini, and dispatches live emails through a Google Apps Script webhook gateway with an **Automated Dispatch Log**.
5. **Prediction API Lab:** Interactive REST-style JSON request/response playground returning `conversion_probability`, `priority_tier`, `top_feature_drivers`, `uncertainty_warning`, and `reactivation_recommendation`.

---

## 6. Local Setup & Installation

### Prerequisites
* Node.js (`v18+`)
* Google Gemini API Key

### Steps
```bash
# 1. Clone the repository
git clone [https://github.com/GV-07/grownest-leadpulse-ai.git](https://github.com/GV-07/grownest-leadpulse-ai.git)
cd grownest-leadpulse-ai

# 2. Install dependencies
npm install

# 3. Configure environment variables
# Create a .env file in the root directory and add your Gemini API key:
echo "VITE_GEMINI_API_KEY=your_gemini_api_key_here" > .env

# 4. Run the development server
npm run dev
