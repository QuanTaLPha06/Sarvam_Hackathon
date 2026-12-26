"""Generate 4 additional realistic synthetic Indian benchmark PDFs for PAPERLESS Day 2 testing:
1. synthetic-clean-rental.pdf      — Fair, balanced low-risk control lease (must NOT trigger false highs)
2. synthetic-health-insurance.pdf  — Health insurance policy schedule with sub-limits, waiting periods & exclusions
3. synthetic-loan-agreement.pdf    — Personal loan agreement with penal interest, foreclosure & hidden charges
4. synthetic-govt-notification.pdf — Government subsidy/scholarship notice with eligibility & deadline traps
"""

from pathlib import Path
from generate_rental_pdf import write_pdf

OUT_DIR = Path(__file__).parent


def build_clean_rental() -> None:
    p1 = [
        ("title", "BALANCED RESIDENTIAL LEASE AGREEMENT", 17, 25),
        ("muted", "Pune, Maharashtra  |  Executed on: 01 February 2026  |  Term: 11 Months  |  Control Document", 9, 14),
        ("rule", "", 0, 12),
        ("h2", "1. Parties & Premises", 12, 18),
        ("body", "1.1 Landlord: Mr. Arvind Joshi, 22 Prabhat Road, Deccan Gymkhana, Pune - 411004 (synthetic).", 10, 15),
        ("body", "1.2 Tenant: Ms. Meera Nair, Flat 201, Silver Oak Apartments, Baner, Pune - 411045 (synthetic).", 10, 15),
        ("body", "1.3 Premises: 2 BHK Apartment No. 305, Banyan Grove Society, Baner, Pune - 411045, with 1 covered parking slot, strictly for residential use.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "2. Term, Rent & Maintenance", 12, 18),
        ("body", "2.1 Lease Period: Eleven (11) months from 01 March 2026 to 31 January 2027. Renewal requires mutual written agreement with 5 percent escalation upon renewal.", 10, 15),
        ("body", "2.2 Monthly Rent: INR 24,000 payable on or before the 7th of each month via NEFT/UPI. A grace period of 5 days applies, after which a reasonable late fee of INR 100 per day (capped at INR 1,500 per month) may apply.", 10, 15),
        ("body", "2.3 Maintenance: Society maintenance of INR 3,200 per month is payable at actual society-billed rate with receipts shared monthly. No additional amenity or parking charges may be introduced without mutual written consent.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "3. Security Deposit & Fair Refund Terms", 12, 18),
        ("body", "3.1 Deposit Amount: Refundable, interest-free security deposit of INR 48,000 (two months' rent) paid via bank transfer with signed receipt.", 10, 15),
        ("body", "3.2 Permitted Deductions & Timeline: Normal wear and tear shall NOT be deducted. Only unpaid utility bills or documented damage beyond normal wear and tear supported by actual vendor invoices may be deducted. The remaining deposit shall be refunded via bank transfer within fifteen (15) days of key handover.", 10, 15),
    ]
    p2 = [
        ("h2", "4. Mutual Lock-In, Notice & Termination", 12, 18),
        ("body", "4.1 Mutual Lock-In: The first three (3) months are a mutual lock-in period binding equally on both Landlord and Tenant. Early exit during lock-in is permitted upon 30 days written notice in documented medical or job-relocation emergencies without forfeiture.", 10, 15),
        ("body", "4.2 Mutual Notice Period: After lock-in, either Party may terminate by giving one (1) full calendar month's written notice via email or registered post.", 10, 15),
        ("gap", "", 0, 12),
        ("h2", "5. Repairs, Inventory & Utilities", 12, 18),
        ("body", "5.1 Structural & Major Repairs: The Landlord shall remain responsible for structural repairs, seepage, external plumbing, electrical main wiring, and aging appliance replacements. Minor day-to-day consumables (bulbs, tap washers) are borne by the Tenant.", 10, 15),
        ("body", "5.2 Move-In Checklist: A signed joint move-in condition report and timestamped photo inventory are annexed as Schedule A.", 10, 15),
        ("body", "5.3 Utilities: Electricity, piped gas, and broadband are paid directly by the Tenant to providers strictly as per actual metered usage.", 10, 15),
        ("gap", "", 0, 12),
        ("h2", "6. Privacy, Amendments & Dispute Resolution", 12, 18),
        ("body", "6.1 Right of Entry: The Landlord may inspect the Premises only between 10:00 AM and 6:00 PM with at least twenty-four (24) hours prior written notice and in the Tenant's presence, except in genuine life-safety emergencies.", 10, 15),
        ("body", "6.2 Amendments: No amendment to this Agreement shall be valid unless signed in writing by both Parties.", 10, 15),
        ("body", "6.3 Registration & Jurisdiction: Stamp duty and registration are completed under the Maharashtra Rent Control Act framework, police verification acknowledgement is attached as Schedule B, ownership proof (index II copy) is verified, and disputes shall be resolved first by mediation and then exclusively in Pune civil courts.", 10, 15),
        ("gap", "", 0, 22),
        ("rule", "", 0, 14),
        ("body", "LANDLORD SIGNATURE: ______________________        TENANT SIGNATURE: ______________________", 10, 18),
    ]
    out = OUT_DIR / "synthetic-clean-rental.pdf"
    write_pdf([p1, p2], out)
    print(f"Generated {out} ({out.stat().st_size} bytes, 2 pages)")


def build_health_insurance() -> None:
    p1 = [
        ("title", "HEALTH INSURANCE POLICY SCHEDULE", 17, 25),
        ("muted", "Arogya Shield Health Care Ltd. (Synthetic)  |  Policy No: ASH-2026-88910  |  Sum Insured: INR 5,00,000", 9, 14),
        ("rule", "", 0, 12),
        ("h2", "1. Policyholder & Coverage Summary", 12, 18),
        ("body", "1.1 Insured Members: Mr. Sanjay Patel (Age 63) and Mrs. Kavita Patel (Age 59), Ahmedabad, Gujarat (synthetic).", 10, 15),
        ("body", "1.2 Policy Term & Premium: 01 April 2026 to 31 March 2027. Annual premium INR 28,400 (inclusive of GST). Basic Sum Insured: INR 5,00,000.", 10, 15),
        ("body", "1.3 Standard Coverage: Inpatient hospitalization for minimum 24 continuous hours at network hospitals in India, subject to the sub-limits, co-pay, and exclusions specified below.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "2. Sub-Limits & Proportionate Deduction", 12, 18),
        ("body", "2.1 Room Rent Cap: Hospital room rent (including nursing charges) is capped strictly at 1 percent of Sum Insured (INR 5,000 per day), and ICU charges at 2 percent (INR 10,000 per day).", 10, 15),
        ("body", "2.2 Proportionate Deduction Clause: If the Insured occupies a room category exceeding INR 5,000 per day, ALL associated hospital bills — including surgeon fees, OT charges, diagnostics, and doctor consultations — shall be reduced proportionately across the entire claim, not merely the room-rent difference.", 10, 15),
        ("body", "2.3 Disease Sub-Limits: Cataract surgery is capped at INR 25,000 per eye, knee replacement at INR 1,50,000 per knee, and modern robotic treatments are capped at 25 percent of Sum Insured.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "3. Waiting Periods", 12, 18),
        ("body", "3.1 Initial Waiting Period: Claims arising within 30 days of policy inception are excluded, except for accidental injuries.", 10, 15),
        ("body", "3.2 Pre-Existing Diseases (PED): Any condition diagnosed, treated, or exhibiting symptoms within 48 months prior to inception carries a mandatory forty-eight (48) month waiting period before coverage begins.", 10, 15),
        ("body", "3.3 Specified Illness Waiting Period: Hernia, joint replacement, kidney stones, thyroid disorders, and ENT surgeries carry a 24-month waiting period.", 10, 15),
    ]
    p2 = [
        ("h2", "4. Co-Payment, Deductible & Exclusions", 12, 18),
        ("body", "4.1 Mandatory Senior Co-Pay: For any insured member aged 60 years or above at claim time, a mandatory 25 percent co-payment applies to EVERY admissible claim in addition to a per-claim deductible of INR 25,000.", 10, 15),
        ("body", "4.2 Non-Payable Exclusions: Consumables (gloves, syringes, PPE kits, administrative fees), OPD consultations, dental treatment, cosmetic procedures, mental health outpatient therapy, and unapproved alternative therapies are permanently excluded.", 10, 15),
        ("gap", "", 0, 12),
        ("h2", "5. Claim Intimation & Conflicting Day-Care Terms", 12, 18),
        ("body", "5.1 Strict Intimation Deadline: Emergency hospitalizations must be intimated to the TPA within twelve (12) hours of admission, and planned hospitalizations seven (7) days prior. Failure to meet this window grants the Insurer discretion to reject the claim entirely.", 10, 15),
        ("body", "5.2 Day-Care Procedures (General): Section 1.3 requires minimum 24-hour hospitalization, whereas Annexure B lists 140 day-care procedures payable without 24-hour stay, without specifying whether sub-limits or co-pay override Annexure B.", 10, 15),
        ("body", "5.3 Missing Disclosures: The policy schedule omits the complete list of empanelled network hospitals, claim reimbursement turnaround SLA, and Insurance Ombudsman grievance redressal contact details.", 10, 15),
        ("gap", "", 0, 18),
        ("rule", "", 0, 14),
        ("body", "AUTHORIZED SIGNATORY: Arogya Shield Health Care Ltd. (Synthetic Sample Policy)", 9, 14),
    ]
    out = OUT_DIR / "synthetic-health-insurance.pdf"
    write_pdf([p1, p2], out)
    print(f"Generated {out} ({out.stat().st_size} bytes, 2 pages)")


def build_loan_agreement() -> None:
    p1 = [
        ("title", "PERSONAL TERM LOAN AGREEMENT", 17, 25),
        ("muted", "Apex FinServe NBFC Ltd. (Synthetic)  |  Loan Account: AFL-BL-2026-4412  |  Principal: INR 10,00,000", 9, 14),
        ("rule", "", 0, 12),
        ("h2", "1. Parties, Principal & Tenure", 12, 18),
        ("body", "1.1 Lender: Apex FinServe NBFC Ltd., Mumbai (synthetic). Borrower: Mr. Rohan Verma, Bengaluru (synthetic).", 10, 15),
        ("body", "1.2 Loan Amount & Tenure: Principal INR 10,00,000 repayable over 36 monthly EMIs via NACH auto-debit starting 05 March 2026.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "2. Interest Rate & Unilateral Reset", 12, 18),
        ("body", "2.1 Quoted Interest Rate: Initial floating rate of 14.5 percent per annum on reducing balance.", 10, 15),
        ("body", "2.2 Unilateral Rate Revision: The Lender may revise the floating interest rate and spread upwards at its sole discretion at any time based on internal cost assessments, without cap, external benchmark linkage, or Borrower consent.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "3. Fees & Upfront Deductions", 12, 18),
        ("body", "3.1 Processing & Documentation Fees: A non-refundable processing fee of 4 percent (INR 40,000), documentation fee of INR 12,500, and mandatory bundled credit-shield insurance premium of INR 28,000 shall be deducted upfront from disbursement, resulting in net disbursement of INR 9,19,500 while interest accrues on the full INR 10,00,000.", 10, 15),
        ("body", "3.2 Missing Key Facts Statement: Total Annual Percentage Rate (APR), total interest payable over tenure, and a cooling-off / look-up cancellation period are omitted from this Agreement.", 10, 15),
    ]
    p2 = [
        ("h2", "4. Late Payment, Penal Interest & Foreclosure", 12, 18),
        ("body", "4.1 Penal Interest: Any overdue EMI or fee attracts penal interest of 3.5 percent per month (42 percent annualized), compounded monthly on the entire overdue balance, plus INR 1,200 per bounced NACH mandate.", 10, 15),
        ("body", "4.2 Lock-In & Foreclosure Penalty: No prepayment or foreclosure is allowed during the first 12 months. Thereafter, foreclosure attracts a flat penalty of 5 percent of the original sanctioned principal (INR 50,000) rather than outstanding balance, plus GST.", 10, 15),
        ("gap", "", 0, 12),
        ("h2", "5. Cross-Default, Recall & Recovery", 12, 18),
        ("body", "5.1 Cross-Default & Immediate Recall: Any delay of even 1 day on any other credit card, loan, or obligation owed by the Borrower to ANY third-party lender constitutes an Event of Default, allowing the Lender to recall 100 percent of the outstanding loan payable within 48 hours.", 10, 15),
        ("body", "5.2 Recovery Consent: The Borrower authorizes recovery agents appointed by the Lender to contact family members, references, and the Borrower's employer in the event of a 15-day overdue instalment.", 10, 15),
        ("body", "5.3 Dispute Venue: All disputes are subject to sole-arbitrator arbitration appointed exclusively by the Lender in Mumbai, with no option for local court filing.", 10, 15),
        ("gap", "", 0, 18),
        ("rule", "", 0, 14),
        ("body", "LENDER: Apex FinServe NBFC Ltd.              BORROWER: Mr. Rohan Verma (Synthetic)", 9, 14),
    ]
    out = OUT_DIR / "synthetic-loan-agreement.pdf"
    write_pdf([p1, p2], out)
    print(f"Generated {out} ({out.stat().st_size} bytes, 2 pages)")


def build_govt_notification() -> None:
    p1 = [
        ("title", "STATE MSME CLEAN-ENERGY SUBSIDY NOTICE", 16, 24),
        ("muted", "Department of Industrial Development (Synthetic)  |  Ref: DID/SOLAR/2026/104  |  FY 2026-27", 9, 14),
        ("rule", "", 0, 12),
        ("h2", "1. Scheme Overview & Eligibility", 12, 18),
        ("body", "1.1 Subsidy Grant: Eligible micro and small manufacturing units may claim a capital subsidy of 25 percent (up to INR 5,00,000) for rooftop solar installations commissioned after 01 April 2026.", 10, 15),
        ("body", "1.2 Strict Disqualifiers: Applicants whose Udyam registration certificate is older than 5 years, who have received ANY prior state or central energy incentive in the last 10 years, or who fail to maintain 75 percent state-domicile workforce records are permanently disqualified.", 10, 15),
        ("gap", "", 0, 10),
        ("h2", "2. Mandatory Documents & Fees", 12, 18),
        ("body", "2.1 Mandatory Attachments: (a) Udyam Certificate, (b) Last 3 years audited balance sheets, (c) Notarized ownership/lease deed with at least 10 years remaining validity, (d) Electrical Inspector safety approval, and (e) Chartered Accountant expenditure certificate. Omission of ANY single attachment results in automatic summary rejection without cure window.", 10, 15),
        ("body", "2.2 Non-Refundable Application Fee: INR 7,500 payable via treasury challan prior to portal upload. Fee is strictly non-refundable even if the portal quota closes or the application is rejected for technical deficiency.", 10, 15),
    ]
    p2 = [
        ("h2", "3. Deadlines & Conflicting Cutoff Dates", 12, 18),
        ("body", "3.1 Portal Submission Deadline: Complete applications must be submitted online on or before 31 May 2026 at 5:00 PM IST. No late submissions or grace periods are permitted.", 10, 15),
        ("body", "3.2 Physical Hard-Copy Requirement: Section 3.1 specifies online submission by 31 May 2026, whereas Clause 4.2 states that stamped hard copies must reach the District Industries Centre by 25 May 2026 (six days earlier than the online deadline), failing which the online application is void.", 10, 15),
        ("gap", "", 0, 12),
        ("h2", "4. Verification, Disbursement & Missing Safeguards", 12, 18),
        ("body", "4.1 Clawback Condition: If the unit reduces electricity consumption, shifts premises, or sells machinery within 7 years of grant receipt, the entire subsidy must be repaid with 18 percent annual interest.", 10, 15),
        ("body", "4.2 Hard-Copy Cutoff: Physical dossiers must arrive by 25 May 2026 regardless of postal delays.", 10, 15),
        ("body", "4.3 Missing Information: This notification does not state the disbursement timeline, inspection scheduling notice, appeal procedure for wrongful rejection, or grievance officer name/email.", 10, 15),
        ("gap", "", 0, 18),
        ("rule", "", 0, 14),
        ("body", "ISSUED BY: Director, Dept. of Industrial Development (Synthetic Government Notification)", 9, 14),
    ]
    out = OUT_DIR / "synthetic-govt-notification.pdf"
    write_pdf([p1, p2], out)
    print(f"Generated {out} ({out.stat().st_size} bytes, 2 pages)")


if __name__ == "__main__":
    build_clean_rental()
    build_health_insurance()
    build_loan_agreement()
    build_govt_notification()
