import type { PageGuide } from "../index";

/** Guides for Operations and Admin: payroll, reports, compliance, platform, settings. */
export const OPERATIONS_GUIDES: Record<string, PageGuide> = {
  "/payroll": {
    summary:
      "Compute, check, approve & lock, then publish a month's pay. Claims are paid apart from salary, in the reimbursement runs below. Nothing is locked without a second person's sign-off.",
    tasks: [
      {
        title: "Run payroll for a month",
        steps: [
          "Make sure attendance for the month is locked (Attendance → Shifts & rosters → Periods & payroll lock → Lock for payroll).",
          "Press New run, choose the month and legal entity, and open it.",
          "Press Compute. If something is missing (a salary, a rule set, the attendance lock) it says what; fix it and compute again.",
          "Check the payslips and the variances against last month. Download → Salary register (Excel) gives every person's earnings, deductions and net pay.",
          "Acknowledge each variance you accept. A second admin presses Approve & lock; then publish payslips to employees.",
        ],
      },
      {
        title: "Delete a run",
        steps: [
          "Open the ⋯ menu on the run's row (or open the run) and choose Delete run.",
          "Only a run that is not locked can be deleted: Draft, Computed · not locked, Failed or Cancelled. Its payslips go with it and the month can be run again.",
        ],
      },
      {
        title: "Download a month's payroll data",
        steps: [
          "Open the ⋯ menu on the run's row, or the Download button on the run.",
          "Salary register (Excel) has one row per person with every wage type, deduction, net pay and employer cost; a second sheet lists overtime, adjustments, arrears and recoveries.",
        ],
      },
      {
        title: "Pay the month's claims (reimbursement run)",
        steps: [
          "Under Reimbursement runs, below the payroll runs, press New reimbursement run and choose the company and month.",
          "Open it and press Collect claims. It reads every approved claim not yet paid: salary reimbursements (fuel, phone…), expense claims, Expense Genie claims, and trip balances over an advance.",
          "Check who is paid what. A second admin presses Approve & lock; every claim on it is then recorded as paid by that run.",
          "Download the reimbursement sheet (Excel) for the bank transfer, and press Mark paid once the money has gone.",
        ],
      },
    ],
    tips: [
      "Approve & lock is the lock: a locked run cannot be recomputed or deleted. An admin can Unlock it to fix it until its payslips are published, it is marked paid, or a bank file, journal or return uses it; after that a correction is an arrears or off-cycle run.",
      "The person who computes a run cannot also approve and lock it.",
      "Claims are never on a payslip, in the salary register or in a payroll run's net pay: only a reimbursement run pays them.",
      "Statutory rates come from the approved rule set in force on the run's date.",
      "A month marked Imported (· factoHR, or · the payroll sheets it came from) was paid on your previous payroll and read from its register or sheet: its figures are as paid there, locked, and never recomputed, published or paid again.",
    ],
    related: [
      { label: "Salary master", href: "/payroll/salaries" },
      { label: "Adjustments", href: "/payroll/adjustments" },
      { label: "Bank files", href: "/payroll/disbursements" },
    ],
  },

  "/payroll/payslips": {
    summary:
      "Download or email anybody's payslips — working here or left — for the last month, 3 months, 6 months or 12 months.",
    tasks: [
      {
        title: "Download one person's payslips",
        steps: [
          "Pick the period (Last month, Last 3 months, Last 6 months or Last 12 months). It counts back from the latest approved payroll month; change Up to for an earlier month.",
          "Find the person (search by name, code or email) and press Download on their row.",
          "One payslip downloads as a PDF; more come as a ZIP with one PDF per month.",
        ],
      },
      {
        title: "Download or email payslips for many people",
        steps: [
          "Tick the people (or the box at the top to tick everybody in the list), then press Download payslips or Email payslips in the bar above the table.",
          "For email, choose Work email or Personal email (the work email is used where there is no personal one) and press Email.",
          "A window shows the progress. You can close it; the work carries on and shows under Recent requests.",
        ],
      },
    ],
    tips: [
      "Email sends only payslips already released (published) to employees. Months approved but not yet released can be downloaded, not emailed.",
      "Each person gets one email with all their payslips for the period attached. When payslip passwords are on (Payroll runs), the PDFs open with the employee's password.",
      "A download is kept for a day under Recent requests, then removed.",
      "Every download and every email is recorded in the audit log.",
    ],
    related: [
      { label: "Payroll runs", href: "/payroll" },
      { label: "Email settings", href: "/settings/notifications" },
    ],
  },

  "/payroll/accounts": {
    summary:
      "Each client account's P&L: what you billed it against the payroll cost of the people working on it and its other direct costs, month by month.",
    tasks: [
      {
        title: "Set up an account",
        steps: [
          "Open Accounts and press Add account. Give it a short code (like ACC-001) and a name.",
          "Mark an account inactive when the engagement ends; one with history cannot be deleted.",
        ],
      },
      {
        title: "Say who works on it",
        steps: [
          "Open People on accounts and press Map a person: pick the person, the account, their share of time (for example 50%) and the date it starts.",
          "A person's shares add up to at most 100% on any day. To change a share or move someone, press End on the old mapping and map them again from the next day.",
          "Their payroll cost is shared by the days each mapping covers, so a move in mid-month is split, not rounded.",
        ],
      },
      {
        title: "Record billing and costs",
        steps: [
          "Open Billing & costs and press Add billing for an invoice, or Add cost for a direct cost (travel, software, a subcontractor).",
          "A credit note is billing with “This is a credit note” switched on.",
          "Many at once: press Upload Excel, then Download template, fill one row per invoice or cost, and Check file. Save is possible only when no row has an error.",
        ],
      },
      {
        title: "Read the P&L",
        steps: [
          "Open P&L and pick the months. Each account shows billed, people cost, other cost, margin and margin %.",
          "Click an account for its months, a chart, and the people whose cost is on it.",
          "“Payroll cost on no account” is the cost of people, or parts of their month, not mapped to any account.",
        ],
      },
    ],
    tips: [
      "People cost is what payroll paid: each payslip's cost to company, all runs of the month that were not cancelled. A month whose payroll is not approved yet may still change.",
      "Months imported from your previous payroll (factoHR or your payroll sheets) count as well; the P&L opens on this financial year, so pick earlier months to see them.",
      "Ask Miraa can answer “P&L for <account> this year” from the same figures.",
    ],
    related: [
      { label: "Payroll runs", href: "/payroll" },
      { label: "Salary master", href: "/payroll/salaries" },
      { label: "Ask Miraa", href: "/ask-mira" },
    ],
  },

  "/payroll/runs/[id]": {
    summary: "One payroll run: its status, payslips, totals and variances against the previous month.",
    tasks: [
      {
        title: "Check and lock the run",
        steps: [
          "Check totals and open payslips that look unusual. Download → Salary register (Excel) gives the whole month in one sheet.",
          "Acknowledge each variance with a note on why it is right. Recompute after any change to salaries, attendance or inputs.",
          "When it is right, someone other than whoever computed it presses Approve & lock.",
        ],
      },
      {
        title: "Unlock a locked run to fix it",
        steps: [
          "An admin presses Unlock on the locked run, writes why it is being unlocked, and confirms with their password.",
          "It goes back to Computed · not locked. Every loan EMI, adjustment, arrear, bonus and overtime it had marked as paid is due again until it is locked again.",
          "Make the fix (a missing salary in Salary master, an attendance mark), press Recompute, check the numbers, and someone other than whoever recomputed it presses Approve & lock.",
          "Unlock is off, with the reason shown, once payslips are published, the run is marked paid, a bank file, journal or return uses it, or a later month is locked. Unlock the later month first, latest first.",
        ],
      },
      {
        title: "Start the month again",
        steps: ["While the run is not locked, press Delete run. Its payslips go with it; open a new run for the month."],
      },
    ],
    tips: [
      "A locked run cannot be recomputed or deleted. Until its payslips are published or it is paid, an admin can unlock it; after that a correction is an arrears or off-cycle run.",
      "Every unlock is kept on the run (who, when, why, how many times) and in the audit log.",
      "After locking, prepare the salary file under Bank files and the returns under Return filings.",
      "A run marked Imported (· factoHR, or · your payroll sheets) shows the register's figures as paid there. Variances and other sources were not checked, and it has no Publish, Mark paid or Journal: it was paid and posted outside AskMiraa.",
    ],
  },

  "/payroll/reimbursement-runs/[id]": {
    summary:
      "One reimbursement run: the month's approved claims for one company, paid apart from salary, with who is paid what and where.",
    tasks: [
      {
        title: "Collect, check and lock",
        steps: [
          "Press Collect claims. Each source says what it found, and anything left out says why.",
          "Collect again after a claim is approved, changed or settled; nothing is marked paid until the run is locked.",
          "Someone other than whoever collected it presses Approve & lock. Every claim on it is then recorded as paid, so no other run or full and final settlement pays it again.",
        ],
      },
      {
        title: "Pay it",
        steps: [
          "Press Reimbursement sheet for the Excel: one row per person with their total and salary account, and every claim on a second sheet.",
          "Once the money has gone, press Mark paid and give the payment date (from the 1st of the month to today).",
        ],
      },
      {
        title: "Start again",
        steps: ["While the run is not locked, press Delete run. Nothing on it was paid; open a new run for the month."],
      },
    ],
    tips: [
      "None of this is in the month's payroll run, a payslip or the salary register.",
      "A claim approved after the run is locked is paid in the next month's run.",
    ],
    related: [{ label: "Payroll runs", href: "/payroll" }],
  },

  "/payroll/runs/[id]/payslips/[payslipId]": {
    summary: "One payslip in a run: every line, the rule version behind it, and the income tax working.",
    tasks: [
      {
        title: "Check a payslip",
        steps: ["Read each line and the rule version it used; check the tax working at the bottom."],
      },
    ],
    tips: [
      "An imported payslip (Imported from factoHR, or from your payroll sheets) shows each line as paid there, with the file and row it came from. “From the register” lists the register's own adjustment and rounding; TDS is what was deducted there.",
    ],
  },

  "/payroll/salaries": {
    summary:
      "One person's salary revisions, newest first. Add a revision, type the amount of any wage type, or correct a revision payroll has not paid yet.",
    tasks: [
      {
        title: "Find a person's salary",
        steps: [
          "Type a name or employee code in the search box; the dot on each photo is their status. Use the dropdown beside it to show only active, exited or other people.",
          "Or pick them from the List of employees.",
          "Each card is one revision: the date it applies from, CTC and gross a month, basic, and any attached file.",
        ],
      },
      {
        title: "Add a revision",
        steps: [
          "Press New revision. It starts from the latest revision's amounts. Pick the effective date.",
          "Type CTC TOTAL and every amount by hand, each with its Pay Basis (Yearly, Monthly, Weekly, Daily or Hourly). What you type is saved exactly; a wage type left empty is not paid. The yearly figures, sub-totals and monthly gross fill in as you type.",
          "The CTC TOTAL remark is the reason for the revision. Attach the increment letter if you have one, then SAVE.",
        ],
      },
      {
        title: "Fill a salary from the CTC with a salary structure",
        steps: [
          "In the editor, pick the Salary structure and type CTC TOTAL with its Pay Basis.",
          "Press Calculate: every wage type of the structure is filled in (Basic, HRA, Special allowance, gratuity, Professional Tax by slab…), in the CTC's Pay Basis. Wage types inside the CTC that the structure does not use are cleared; deductions and reimbursements outside it are kept.",
          "Review the annexure and change any amount you need; nothing is saved until you press SAVE.",
          "Employer PF and ESIC kept inside the CTC are shown under the grid. They are not wage types: payroll works them out each month.",
        ],
      },
      {
        title: "Add a sales incentive (variable pay)",
        steps: [
          "Type CTC TOTAL as the whole CTC, fixed salary plus incentive (for example 16,00,000 a year).",
          "Under Variable earning, type SALES INCENTIVE with Pay Basis Yearly (for example 4,00,000). Then press Calculate: the structure splits only the fixed part, CTC TOTAL less the incentive.",
          "The incentive counts in CTC TOTAL only. It is not in monthly gross, take home or the payslip; the card shows the fixed CTC a month and the incentive a year.",
          "Payroll runs on the fixed salary only. The salary register's Monthly CTC and Earned CTC are the fixed CTC, and the payslip shows the incentive as paid when earned.",
          "An increment or a promotion keeps the incentive as it was: the new CTC less the incentive becomes the new fixed salary. To change the incentive, edit the revision here.",
          "When the incentive is earned, pay it through Payroll → Adjustments (category Incentive).",
        ],
      },
      {
        title: "Correct or delete a revision",
        steps: [
          "Press the pencil on a card to edit it, or the bin to delete it.",
          "Save & update future revisions carries the wage types you changed into every later revision too.",
        ],
      },
      {
        title: "Upload many salaries from Excel",
        steps: [
          "Press Bulk upload, then Download template: the Employee Salary Master sheet (Employee Code, WEF, Pay Basis, Replace all future salary revisions, CTC TOTAL, MONTHLY GROSS and a column per wage type).",
          "Fill the rows you want to change. A sheet exported from your old system uploads as it is.",
          "Check file shows every row as Ready, Error or Skipped, with notes to check. Save is possible only when no row has an error, and saves them all at once.",
        ],
      },
      {
        title: "Export present salaries",
        steps: [
          "In the List of employees, tick the people you want. Ticks stay when you go to the next page or search again; Select all ticks everyone in the list.",
          "Press Export: the Employee Salary Master sheet with each person's present salary, every wage type in its own column. Nothing ticked exports everyone the list shows.",
          "To revise many salaries at once, change WEF and the amounts in that sheet and upload it with Bulk upload.",
        ],
      },
      {
        title: "See who changed a salary",
        steps: ["Open the person and choose Change history: every change, who made it, when, and what moved."],
      },
    ],
    tips: [
      "A revision that an approved or paid payroll used is locked: payroll history stays as it was paid. Add a new revision and raise arrears instead.",
      "Revisions whose reason starts “factoHR payroll register” (or the name of your payroll sheet) were dated from your previous payroll's registers. An imported month locks the revision it was paid on, like any paid month.",
      "Dating a revision into a month already paid creates arrears, paid through Arrears.",
      "PF, ESIC, PT, LWF and TDS are typed in one place: under Statutory Contributions, beside what payroll works out (their MANUAL wage types are not listed again in the groups above). An amount there is used instead of payroll's for that person. Leave it empty and payroll works it out as usual.",
      "Employer PF is 13% of PF wages up to the PF ceiling: the 12% contribution plus 1% admin and EDLI charges, so ₹3,250 at most at a ₹25,000 ceiling, while the employee pays 12% (₹3,000 at most). The PF return files the 12% alone.",
      "These are full-month figures. Paid for part of a month, PF is on the same share of the ceiling: 20 of 30 days caps PF wages at ₹16,666.67, so PF is ₹2,000 and employer PF ₹2,167, worked out by payroll from the payable days. A PF typed here is pro-rated the same way, so it never needs changing for a short month.",
      "A week is 1/52 of a year; a month has 26 working days of 8 hours, for Weekly, Daily and Hourly amounts.",
    ],
  },

  "/payroll/adjustments": {
    summary: "Earnings and deductions outside the salary structure: incentives, bonuses, recoveries and court attachments.",
    tasks: [
      {
        title: "Add an adjustment",
        steps: [
          "Press New adjustment, choose the person, the component and the month.",
          "Enter the amount and reason, then save.",
        ],
      },
      {
        title: "Import many adjustments",
        steps: ["Press Import CSV, download the template, fill it and upload it."],
      },
    ],
  },

  "/payroll/setup": {
    summary: "Payroll's set-up pages in one place: structures, statutory rules, accounting and the pay programmes.",
    tasks: [
      {
        title: "Open a set-up page",
        steps: [
          "Pick a card: Statutory, Rule sets, Accounting, Gratuity & encashment, Benefits, Contractors, Earned wage access or Stock options. Salary structures is in the Payroll menu, under Salary master.",
          "While you are on one, Payroll setup stays highlighted in the menu.",
        ],
      },
      {
        title: "Leave Expense Genie claims to finance",
        steps: [
          "Under Paid in reimbursement runs, switch off Pay approved Expense Genie claims in reimbursement runs. Only an admin can change it.",
          "Off, reimbursement runs leave Expense Genie claims out; finance pays them from Expense Genie. Claims are never paid with salary either way.",
          "An open reimbursement run picks up the change when you press Collect again on it.",
        ],
      },
    ],
    tips: ["The monthly work (runs, salaries, adjustments, filings, bank files) stays in the Payroll menu."],
    related: [{ label: "Payroll runs", href: "/payroll" }],
  },

  "/payroll/structures": {
    summary:
      "CTC templates: the share of the CTC each wage type gets. Set them once, then fill any salary from its CTC on the Salary master.",
    tasks: [
      {
        title: "Create a salary structure",
        steps: [
          "Press New structure. It opens in the Salary Master's layout with the usual split filled in: Basic 50% of CTC, HRA 40% of Basic, gratuity 4.81% of Basic, Special allowance the balance.",
          "For each wage type pick Percentage (of CTC, gross, PF or ESI wages, or another line), Fixed amount, Balance of CTC or Slabs.",
          "Exactly one earning takes the balance, so the structure adds up to the CTC.",
          "Type a CTC under Try it to see every amount before you save.",
        ],
      },
      {
        title: "Keep employer PF and ESIC inside the CTC",
        steps: [
          "Under 6 Company contribution, set EMPLOYER PF CONTRIBUTION, e.g. 13% of PF wages with the base up to ₹25,000 (Limits).",
          "Set EMPLOYER ESIC CONTRIBUTION, e.g. 3.25% of ESI wages, applied only while ESI wages are up to ₹21,000, rounded up.",
          "Pick Not in CTC to have payroll add them on top instead. Payroll still works out what is contributed each month.",
        ],
      },
      {
        title: "Charge a tax only above an amount",
        steps: [
          "On PROF. TAX MANUAL pick Slabs, e.g. ₹0 up to ₹15,000 of gross, ₹200 above.",
          "Or give any line a condition under Limits: apply only while a figure is up to, or above, an amount.",
          "Leave TDS on Payroll works it out: payroll projects it from the tax regime and declarations.",
        ],
      },
      {
        title: "Change, copy or retire a structure",
        steps: [
          "Click a structure to edit it. Salaries already saved keep their amounts.",
          "Use ⋯ → Make a copy for a variant, Switch off to take it out of the Salary master's list, or Delete one nobody uses.",
        ],
      },
    ],
    tips: [
      "Wage types lists what structures are built from; press New component for another.",
      "Grades and bands sets the salary range for each grade; press Add a grade.",
    ],
    related: [{ label: "Salary master", href: "/payroll/salaries" }],
  },

  "/payroll/statutory": {
    summary: "PF elections, ESI coverage, work locations for PT and LWF, statutory bonus and registers.",
    tasks: [
      {
        title: "Record a PF election",
        steps: ["Open PF elections and press Record election for the person."],
      },
      {
        title: "Record a work-location posting",
        steps: ["Open Work locations and press Record posting, so PT and LWF follow the state."],
      },
      {
        title: "Compute and pay statutory bonus",
        steps: ["Open Bonus, press Compute, approve the amounts and then Pay."],
      },
    ],
  },

  "/payroll/rule-sets": {
    summary: "Versioned statutory rules, effective-dated by jurisdiction. Payroll computes only against approved versions.",
    tasks: [
      {
        title: "Enter a new rate",
        steps: [
          "Press New version for the rule set (for example PF or a state's PT).",
          "Enter the new values and the date they take effect, then submit it for approval.",
        ],
      },
      {
        title: "Pay bonus, gratuity and typed PF/ESIC by days worked",
        steps: [
          "Nothing to set up: from 1 Nov 2026 every workspace is on the standard. A short month pays bonus, gratuity, their provisions and typed PF/ESIC their share for the days paid, rounded as the salary structure rounds (usually whole rupees). Earlier months recompute exactly as they were paid.",
          "To change it, press New version, pick Pay pro-rating (unpaid days) and press Start from the current version. Edit the wage types, give the month it starts from, cite the source and enter it. Another admin approves it before payroll uses it.",
          "To turn the standard off, enter a version with an empty pro_rate_codes list and paise rounding.",
        ],
      },
      {
        title: "Pro-rate the PF wage ceiling in a part month",
        steps: [
          "Nothing to set up: from 1 Nov 2026 every workspace pro-rates it. PF is capped at the ceiling's share for the days paid: 20 of 30 days of ₹25,000 is ₹16,666.67, so PF is ₹2,000 and employer PF ₹2,167. Payslips, the register and the ECR all use it.",
          "To keep the full ceiling in a part month, start a new Provident Fund version from the current one and switch off Pro-rate the wage ceiling in a part month. To never go below a floor (₹15,000, say), add statutory_wage_ceiling to its rules.",
        ],
      },
    ],
    tips: [
      "An entered version that is not yet approved stops payroll computing the months it covers, so have it approved before you compute.",
      "A rule set is never edited in place: a change is a new version, so past runs keep the rates they used.",
      "Publish a statutory notice to tell people about a change.",
    ],
  },

  "/payroll/filings": {
    summary: "PF ECR, PF arrear ECR, ESIC, PT and TDS 24Q return files, TDS challans and Form 16 Part A.",
    tasks: [
      {
        title: "Prepare a return file",
        steps: ["In Returns, choose the return, legal entity, month and year, and press Validate and generate; open it to download the file."],
      },
      {
        title: "File PF on arrears",
        steps: [
          "After a month's payroll pays salary arrears, choose PF arrear ECR for that month.",
          "Upload it on the EPFO portal as an arrear ECR, separately from the month's regular ECR.",
        ],
      },
      {
        title: "Record a TDS challan",
        steps: [
          "Open TDS challans and press Record a challan with its BSR code, date and amount.",
          "Map the quarter's TDS to the challan.",
        ],
      },
    ],
  },

  "/payroll/disbursements": {
    summary: "Salary bank files with maker-checker.",
    tasks: [
      {
        title: "Prepare a salary file",
        steps: [
          "Set up a bank profile first (Bank profiles → Add bank profile).",
          "Press Prepare salary file for an approved run.",
          "A second person checks it; then download it for the bank.",
        ],
      },
      {
        title: "Pay everyone when one person has no bank account yet",
        steps: [
          "Open the blocked file and press Hold these, pay the rest; say why the salaries are held.",
          "Once their accounts are in, open the sent file and press Pay held salaries.",
        ],
      },
    ],
    tips: [
      "Employee accounts lists each person's bank account.",
      "A run has one salary file. Credits the bank returns are paid again from a supplementary batch, to the account on the employee's profile then.",
    ],
  },

  "/payroll/accounting": {
    summary: "Map payslip lines to your ledgers, then export any approved run as a journal.",
    tasks: [
      {
        title: "Export a payroll journal",
        steps: [
          "Map each payslip component to a ledger account and press Save mapping.",
          "Choose an approved run and export the journal for Tally, Zoho Books or your accounting system.",
        ],
      },
    ],
  },

  "/payroll/arrears": {
    summary: "Retrospective salary revisions and the arrears runs that pay them.",
    tasks: [
      {
        title: "Pay arrears",
        steps: [
          "Open New revision, press Add employee and enter the backdated change.",
          "Press Preview arrears, then approve the batch; it is paid in the chosen month.",
        ],
      },
    ],
    tips: ["Section 89(1) relief works out the tax relief on arrears for earlier years."],
  },

  "/payroll/loans": {
    summary: "Loan schemes, applications, disbursal and recovery, and reimbursement claims against bills.",
    tasks: [
      {
        title: "Set up a loan scheme",
        steps: ["Open Schemes and press New scheme: limits, interest and repayment months."],
      },
      {
        title: "Approve and disburse a loan",
        steps: ["Open Applications & loans, press Review on an application to approve it, then mark it disbursed. Apply on behalf applies for someone."],
      },
      {
        title: "Verify reimbursement claims",
        steps: ["Open Reimbursement claims and press Verify on each one after checking the bills."],
      },
    ],
  },

  "/payroll/settlements": {
    summary: "Full and final settlements for people who leave: holds, approvals and payment.",
    tasks: [
      {
        title: "Settle someone who left",
        steps: [
          "Open Awaiting settlement and press Compute.",
          "Check earnings and recoveries, get it approved, then record the payment.",
        ],
      },
    ],
  },

  "/payroll/gratuity": {
    summary: "Gratuity accrual and liability, payouts at exit, the rules behind them, and leave encashment.",
    tasks: [
      {
        title: "Review the gratuity liability",
        steps: ["Open Liability; press Run accrual in Accruals if it has not run this month."],
      },
      {
        title: "Set encashment policies",
        steps: ["Open Encashment and press New policy (or edit one) to set which leave can be encashed and how much."],
      },
    ],
  },

  "/payroll/tax-proofs": {
    summary: "Investment proof verification and the declaration and proof windows.",
    tasks: [
      {
        title: "Verify proofs",
        steps: ["Choose the financial year, check each proof (Download) and press Verify, or reject it with a reason."],
      },
      {
        title: "Open or close the proof window",
        steps: ["Set the window dates (tick Allow late submissions if needed) and press Save window. Send reminders now nudges people who have not submitted."],
      },
    ],
  },

  "/payroll/benefits": {
    summary: "Group plans, who is covered, changes to approve, and files for the insurer.",
    tasks: [
      {
        title: "Create a plan",
        steps: ["Press New plan with its cover, premium and who is eligible."],
      },
      {
        title: "Approve cover changes",
        steps: ["Approve or reject each life-event change waiting in the list."],
      },
    ],
  },

  "/payroll/contractors": {
    summary: "Consultants and vendors paid against invoices, with TDS under 194C and 194J worked out.",
    tasks: [
      {
        title: "Pay a contractor",
        steps: [
          "In Contractors, press Add a contractor with their PAN and TDS section.",
          "Press Enter an invoice; the TDS is worked out from the rule set.",
        ],
      },
    ],
    tips: ["The 26Q tab builds the quarterly TDS statement for contractors."],
  },

  "/payroll/ewa": {
    summary: "Advances on pay already earned this month, recovered in the same month's payroll.",
    tasks: [
      {
        title: "Switch earned wage access on or off",
        steps: ["Tick “People may draw earned pay early”, set the limit, and press Save policy."],
      },
    ],
  },

  "/payroll/esop": {
    summary: "Stock option plans, grants, fair values and exercises.",
    tasks: [
      {
        title: "Create a plan and grant options",
        steps: [
          "Press New plan with its pool and vesting schedule.",
          "Choose a person and use Grant to give them options.",
        ],
      },
      {
        title: "Record fair value or an exercise",
        steps: ["Use Fair value to enter the latest value, and Record an exercise when someone exercises."],
      },
    ],
  },

  "/reports": {
    summary: "Ready-made reports, your saved reports, a builder for your own, and scheduled delivery.",
    tasks: [
      {
        title: "Run a ready-made report",
        steps: ["Open the Library and press Use this on a report; run it and download the result if you need it."],
      },
      {
        title: "Ask a question in words",
        steps: ["Open the Ask tab, type a question like “headcount by department” and press Ask; check how it was read."],
      },
      {
        title: "Build, save and schedule a report",
        steps: [
          "Open Build, choose the data, then Add a column and Add filter; press Preview.",
          "Press Save report. In Saved reports, use Run, CSV, Pin or Schedule (to have it emailed).",
        ],
      },
    ],
    tips: ["You only see data your role allows, in every report."],
  },

  "/reports/dashboard": {
    summary: "Headcount, attrition and leave over time, and the patterns worth a conversation.",
    tasks: [
      {
        title: "Read the trends",
        steps: ["Switch between Workforce, Leave and absence, and Performance; change the period at the top."],
      },
    ],
    tips: ["In Pinned reports, choose a saved report and press Pin to keep it on this page."],
  },

  "/reports/bi": {
    summary: "What your BI tool may read, where it goes, and the record of every export.",
    tasks: [
      {
        title: "Connect a BI tool",
        steps: ["Press New connection, choose the datasets it may read, and copy its credentials."],
      },
    ],
  },

  "/compliance/privacy": {
    summary: "What AskMiraa holds about you, why, what you agreed to, and your rights over it.",
    tasks: [
      {
        title: "Give or withdraw consent",
        steps: [
          "Open My choices.",
          "Switch a purpose on to agree, or off to withdraw; the page tells you what changes.",
        ],
      },
      {
        title: "Exercise a right",
        steps: [
          "Open My rights: View or Download everything held about you, or press Correct, Request, Grievance or Nominate.",
        ],
      },
    ],
    tips: ["Ask Miraa and the AI assistant need your consent to “AI assistant” here."],
  },

  "/compliance": {
    summary: "Data protection under the DPDP Act: rights requests, breaches, consent and the record of processing.",
    tasks: [
      {
        title: "Handle a rights request",
        steps: ["Open Rights requests, open a request and update it until it is completed."],
      },
      {
        title: "Report a breach",
        steps: ["Open Breaches and press Report a breach; tick “This is a rehearsal” for a drill."],
      },
    ],
  },

  "/compliance/retention": {
    summary: "How long each kind of data is kept, what freezes it, and every deletion carried out.",
    tasks: [
      {
        title: "Set a retention period",
        steps: ["Open Policies and press Edit on a data kind to set how long it is kept."],
      },
      {
        title: "Freeze data for a dispute",
        steps: ["Open Legal holds and press Place a hold; press Release when the matter is over."],
      },
      {
        title: "Approve a deletion run",
        steps: ["Open Runs: press Dry run over our records to see what would go, then Plan a real run; approve and execute it, or reject it."],
      },
    ],
  },

  "/compliance/security": {
    summary: "Sessions, access policy, recovery drills, penetration testing and SIEM delivery.",
    tasks: [
      {
        title: "Set the session policy",
        steps: ["Open Access policy, set the idle timeout, maximum session length and concurrent sessions, and press Save policy."],
      },
      {
        title: "Record a restore drill or pen-test finding",
        steps: ["Press Record a drill in Recovery drills, or Record a finding in Penetration testing."],
      },
    ],
  },

  "/compliance/ai": {
    summary: "What Miraa's agents may do on their own, what they proposed, and how they are tested.",
    tasks: [
      {
        title: "Review agent proposals",
        steps: ["Open Proposals and accept or reject each proposed action. Revert one if needed."],
      },
      {
        title: "Change how much an agent may do",
        steps: ["Open Autonomy settings and press Change on the agent."],
      },
    ],
    tips: [
      "Transparency lists every AI feature, what it sends out and where.",
      "In Evaluation, Register the standard suites and Run them to test each agent.",
    ],
  },

  "/platform": {
    summary: "The platform at a glance: organisations, people, tool health and what needs you, all from live data.",
    tasks: [
      {
        title: "Work through what needs you",
        steps: [
          "Needs attention lists admins who never signed in, suspended organisations, tool keys missing or refused, failed people syncs, waiting demo requests and data about to be purged.",
          "Each line opens the place to fix it.",
        ],
      },
      {
        title: "Start a new organisation",
        steps: ["Press New organisation; it opens Organisations with the form ready."],
      },
    ],
  },
  "/platform/organisations": {
    summary: "Every organisation on AskMiraa. Only the platform owner creates them; each admin then sets up their own.",
    tasks: [
      {
        title: "Create an organisation",
        steps: ["Press New organisation, fill in the company and its first admin, and tick the tools it uses."],
      },
      {
        title: "Add an admin, reset a password or fix an email",
        steps: [
          "Open the row's menu: each admin has Reset password and Change email; Add admin gives another admin a login.",
          "A changed email gets a new welcome email and temporary password; links sent to the old address stop working.",
        ],
      },
      {
        title: "Suspend or delete an organisation",
        steps: [
          "Suspend stops sign-ins and keeps everything; Reactivate undoes it.",
          "Delete organisation asks for a reason and the address typed out. Its data is kept 90 days under Deleted organisations, then purged.",
        ],
      },
    ],
  },
  "/platform/tools": {
    summary: "The platform key for each of our tools, and which organisation is connected to which tool.",
    tasks: [
      {
        title: "Set a tool's platform key",
        steps: [
          "Generate a key (or paste one) and set the same value on the tool as ASKMIRA_PLATFORM_SECRET.",
          "Press Check to confirm the tool accepts it.",
        ],
      },
      {
        title: "Connect an organisation to a tool",
        steps: [
          "Click the organisation's row in the grid and press Connect next to the tool, or Link existing for an organisation the tool already has.",
          "A failed people sync shows in red; Sync now retries it.",
        ],
      },
    ],
  },
  "/platform/statutory": {
    summary: "Changes in PF, ESI, Professional Tax, LWF and income tax, published to every organisation with a location in the jurisdiction.",
    tasks: [
      {
        title: "Publish a change",
        steps: [
          "Press Publish a notice, give the jurisdiction, the date it takes effect and the notification it comes from.",
          "Add reviewed rules only after statutory review: each organisation's admins can draft a rule set from them.",
        ],
      },
      {
        title: "Withdraw a notice",
        steps: ["Withdraw one published in error; organisations stop seeing it. It stays here, marked Withdrawn."],
      },
    ],
  },
  "/platform/deleted": {
    summary: "Organisations you deleted. Their data is kept 90 days so it can be handed back, then purged.",
    tasks: [
      {
        title: "Hand a company its data",
        steps: ["Press Download data before the purge date and send the file to the company."],
      },
    ],
  },
  "/platform/demo-requests": {
    summary: "Requests sent from the AskMiraa website's demo and contact forms. Only the platform team sees them.",
    tasks: [
      {
        title: "Follow up a new request",
        steps: [
          "Filter by New to see who is waiting, then click a row to open it.",
          "Email or call them from the links at the top, then set the status to Contacted.",
        ],
      },
      {
        title: "Keep notes",
        steps: [
          "Write what you learned in Notes and save. Only the platform team sees notes.",
          "Every status change and note change is recorded in the audit log.",
        ],
      },
      {
        title: "Turn a request into a workspace",
        steps: ["When they sign up, create their organisation under Organisations and set the request to Closed."],
      },
    ],
  },
  "/platform/showcase": {
    summary:
      "One QR code per workspace, for good: print it once. A scan opens the workspace's Ask Miraa chat, answering as the admin you pick, over its real records. Answers, tables and charts appear in the chat.",
    tasks: [
      {
        title: "Make a link for an event",
        steps: [
          "Press New showcase link. Name the event, pick the workspace, and pick the admin the chat answers as: visitors see what that admin sees.",
          "Give it a stand PIN so only your team can open the chat on a visitor's phone, and set how many messages a day it may answer.",
          "Set when the link starts and ends, then press Create link.",
        ],
      },
      {
        title: "Print the QR code",
        steps: [
          "Press QR on the link's row. Download SVG for print (it stays sharp at any size) or PNG for slides.",
          "Scan it with a phone before you print to check it opens the chat.",
        ],
      },
      {
        title: "Switch a link off",
        steps: [
          "Turn off the switch on the link's row. Pages already open stop at their next message and say the link is switched off.",
          "Turn it on again to reopen it, or change the end time to stretch the window. Every change is recorded in the audit log.",
        ],
      },
      {
        title: "Keep the same QR code",
        steps: [
          "Each workspace has one QR code, and its code never changes. Change the event, admin, PIN, daily cap or dates on the same link: the printed QR keeps working.",
          "Delete a link and its QR shows that it is switched off. Make a link for the same workspace again and the same printed QR works again.",
        ],
      },
      {
        title: "What a visitor can do",
        steps: [
          "Ask anything Ask Miraa answers for that admin: people, payroll, hiring, sales, purchases, expenses and IT, across the connected products.",
          "Anything it offers to do (book an order, open a job, raise a ticket) happens for real only when the visitor presses Confirm, and is recorded as that admin.",
          "Each visitor has a chat of their own; the conversations also appear in that admin's Ask Miraa history.",
        ],
      },
    ],
  },

  "/operator": {
    summary: "Clients who granted you access to run their payroll, and what each is waiting on this month.",
    tasks: [
      {
        title: "Work in a client's workspace",
        steps: ["Pick the client; you act there with the access they granted, and a banner says so."],
      },
    ],
  },

  "/launch/[product]": {
    summary: "Opens a separate product your company uses, signed in as you.",
    tasks: [
      {
        title: "Open the product",
        steps: ["Wait a moment: you are taken there and signed in. If it cannot open, the page says why."],
      },
    ],
  },

  "/settings": {
    summary: "Workspace configuration, permissions, approval rules, custom fields, integrations, AI, operators, the audit trail and background jobs.",
    tasks: [
      {
        title: "Change workspace basics",
        steps: ["Open Workspace, change the name, financial year, week start or timezone, and press Save changes."],
      },
      {
        title: "Set who approves what",
        steps: ["Open Approval rules and press New rule for a request type: the approvers and their order."],
      },
      {
        title: "Switch AI features and Ask Miraa on",
        steps: [
          "Open the AI tab. Under Who answers, choose the AI provider: Anthropic (Claude), OpenAI (ChatGPT), Google Gemini, or an Ollama server you run.",
          "Choose a model (or leave it empty for the provider's default) and press Save. For your own account, paste its API key and press Save key; for Ollama, give your server's public https address.",
          "Press Test connection to check it answers.",
          "Turn on “AI features for this workspace” and the features you want, such as Ask Miraa chat, and press Save.",
          "Set up Ask Miraa's name, greeting, tools and limits in the same tab.",
        ],
      },
      {
        title: "Add custom fields",
        steps: ["Open Custom fields and press Add a field (or Add a table): its type and which profile tab it appears on."],
      },
    ],
    tips: [
      "Permissions is the matrix of what each role may do; press Save after changing it.",
      "Integrations is where API keys (New key) and webhooks (New webhook) are made.",
      "An AI provider's key is stored encrypted and never shown again — only its last four characters. Every AI request is logged under Compliance → Privacy with the provider that received it.",
      "Audit trail shows every change made in the workspace and by whom; Background jobs shows whether scheduled work ran, and Run starts one now.",
    ],
  },

  "/settings/organisation": {
    summary: "Legal entities, projects, work locations and departments: the structures every other module uses.",
    tasks: [
      {
        title: "Add a legal entity, location or department",
        steps: ["Open the tab and press Add entity, Add location or Add department (or Edit on one), then save."],
      },
      {
        title: "Add each company of your group",
        steps: [
          "Add one legal entity per company your people work for: your own, a sister company, or a client whose staff you employ.",
          "In its dialog press Upload under Logo (PNG or JPEG within the upload limit; it is resized for you). Its people see that logo at the top of the portal and on the app's Home after they sign in.",
          "The People column counts each company's current staff; press the number to see them.",
        ],
      },
      {
        title: "Set up projects (client projects and Internal)",
        steps: [
          "Open the Projects tab. A project is where somebody works: a client's (DXC INET, JK Paper…) or Internal for your own staff. Your company still employs and pays them.",
          "Add each one with Add project. Put a person on a project from their profile (Edit → Project), or tick several in People and use Move to project. Departments like Internal and External that stood in for projects: Move them to Projects (on either tab) makes each a project, moves its people onto it and removes the department. Delete removes a project nobody has been on; close one that has a history.",
          "The People number shows who is on each project now; press it to see them.",
        ],
      },
      {
        title: "Put people in a company",
        steps: [
          "Go to Employees → Directory, filter (by department, say), tick the people or Select all, and press Move to company.",
          "For a move on a later date, raise a Transfer with a New company under Employees → Lifecycle events, dated the 1st of a month.",
        ],
      },
    ],
    tips: [
      "Payroll, statutory filings and attendance all depend on these being right.",
      "Each company has its own payroll run. A month is paid by the company somebody belongs to on its last day; it is never split between two.",
      "Somebody with no company is paid by none; the page warns when anyone has none.",
    ],
  },

  "/settings/users": {
    summary: "Who can sign in to this workspace, and what their role lets them reach.",
    tasks: [
      {
        title: "Give someone a login",
        steps: [
          "Press Add login, pick their employee record (it fills in their work email), and choose a role.",
          "Leave Email them their sign-in details ticked: they get their sign-in page, a link to set their own password and their onboarding checklist at that work email.",
          "If the email did not go, copy the one-time password and send it to them securely.",
        ],
      },
      {
        title: "Resend a welcome email",
        steps: ["Someone marked Password not set has not chosen a password yet. Press Resend welcome; the new link replaces the old one."],
      },
      {
        title: "Change a role or reset a password",
        steps: ["Use Role to change the role, Password to issue a new one, Relink to change the employee record, and Disable or Enable to stop or allow sign-in."],
      },
      {
        title: "Free an email for another login",
        steps: [
          "One email is one login across AskMiraa. If a login has the wrong email or is in the wrong workspace, press Delete and give a reason.",
          "The email can then be used for a login here or in another workspace, and the employee record can be given a new login.",
        ],
      },
    ],
    tips: [
      "A manager is not a role: anybody with direct reports gets the manager's pages.",
      "Welcome emails need a mail relay, set under Settings → Notifications.",
    ],
  },

  "/settings/modules": {
    summary: "Which parts of AskMiraa this workspace has switched on.",
    tasks: [
      {
        title: "Switch a module on or off",
        steps: ["Turn the module's switch on or off; its pages appear or disappear from the menu."],
      },
    ],
  },

  "/settings/sso": {
    summary: "Identity providers, the break-glass account, and directory sync tokens.",
    tasks: [
      {
        title: "Set up single sign-on",
        steps: [
          "In Identity providers, press Add provider.",
          "Copy the values from Endpoints for your IdP into your provider.",
        ],
      },
      {
        title: "Sync your directory",
        steps: ["Open Directory sync and press New token for your provider."],
      },
    ],
  },

  "/settings/connectors": {
    summary:
      "Connect the other products your company uses — AnytimeHire for hiring, ExpenseGenie for expenses, CGB Helpdesk for IT tickets and assets — with one click. Each connection belongs to this workspace alone.",
    tasks: [
      {
        title: "Connect a product",
        steps: [
          "Press Connect on the product.",
          "Sign in to the product as an admin of your organisation there, check the request names your AskMiraa workspace, and press Allow. In CGB Helpdesk, also choose which company it is.",
          "You come back here connected; your people are sent across at once.",
        ],
      },
      {
        title: "Keep people in step",
        steps: [
          "People are sent across every night. Press Sync people now after a big change.",
          "Anyone skipped is listed with the reason (for example, their email belongs to another organisation there, or — in CGB Helpdesk — is not on the company's email domain).",
        ],
      },
      {
        title: "Disconnect",
        steps: [
          "Press Disconnect and confirm. The product forgets this workspace's key; nothing is deleted on either side.",
        ],
      },
      {
        title: "If a product moves to a new domain",
        steps: [
          "Press Change address on the product and enter its new web address and server (API) address.",
          "AskMiraa checks the server address answers as that product before saving. A connection keeps working; you do not need to connect again.",
          "Use the standard address puts it back on the product's usual address.",
        ],
      },
    ],
    tips: [
      "The key a product issues reaches only your organisation there, never another company's.",
      "Once connected, Expenses, Hiring, Helpdesk and Assets show the product's records, and Ask Miraa can answer from them.",
      "AskMiraa never changes anyone's role in CGB Helpdesk: its IT team decides who are engineers and admins. HR see their own company's tickets and assets here, and leavers can no longer sign in there.",
    ],
  },

  "/settings/connectors/callback": {
    summary: "Finishing a connection after you pressed Allow in the product. You are taken back to Connectors.",
    tasks: [
      {
        title: "If it says not connected",
        steps: ["Go back to Connectors and press Connect again; a connect link is good for 15 minutes."],
      },
    ],
  },

  "/settings/integrations": {
    summary:
      "Every outside system AskMiraa exchanges data with — banks, books, statutory portals, devices, sign-in, job boards, calendars, messaging, chat, eSign, AI assistants, BI and the API — and where this workspace stands with each.",
    tasks: [
      {
        title: "See how an integration works",
        steps: [
          "Click a row for which way the data goes, how often, how it signs in and its limits.",
          "The This workspace column says In use, Ready, Set up needed or Platform set-up needed; Open goes to where it is set up.",
        ],
      },
      {
        title: "Connect your Digio account for Aadhaar eSign",
        steps: [
          "In the Digio card choose Sandbox or Production and enter the client id and secret from your Digio dashboard.",
          "Press Check and connect: Digio is asked first, and nothing is kept if it refuses.",
          "Optionally add the webhook secret and paste the webhook address into Digio, so letters turn Signed at once.",
        ],
      },
      {
        title: "Connect Zoho Books",
        steps: [
          "In the Zoho API Console add a Self Client, generate a code with the scopes shown (10 minutes).",
          "Choose the data centre, paste the client id, secret and code, and press Connect Zoho Books.",
          "If the login reaches several organisations, choose the one payroll posts to.",
        ],
      },
    ],
  },

  "/settings/devices": {
    summary: "Biometric and attendance devices, what they have sent, and punches that need a person attached.",
    tasks: [
      {
        title: "Register a device",
        steps: [
          "Press Register device: its ID, vendor, name, work location and clock timezone.",
          "Copy the push token or server address into the device, then save. Rotate token issues a new one.",
        ],
      },
      {
        title: "Resolve punches with no person",
        steps: ["Open Exceptions and press Resolve to attach each punch to the right person."],
      },
    ],
  },

  "/settings/notifications": {
    summary: "Which channels deliver, when people may be disturbed, and what the messages say.",
    tasks: [
      {
        title: "Set quiet hours",
        steps: ["Open Quiet hours & limits, set when messages are held back, and press Save policy."],
      },
      {
        title: "Use your own mail server or WhatsApp account",
        steps: ["Open Mail relay (Save relay, then Send a test to myself) or WhatsApp, and enter the account details."],
      },
      {
        title: "Put your logo and colours on every email",
        steps: [
          "Open Email design and upload the company logo.",
          "Pick the brand colour, and write a sign-off and a footer (address, HR contact).",
          "Watch the preview, press Send me a test, then Save design.",
        ],
      },
      {
        title: "Change what an email says",
        steps: [
          "Open Emails & messages and find the message by searching or by area.",
          "Press Edit, change the subject and message, and insert values such as {employee_name}.",
          "Check the preview, send yourself a test, and press Save new version. Use the built-in wording undoes it.",
        ],
      },
      {
        title: "Let managers approve from the email",
        steps: [
          "Open Email design and keep Approve or reject from the email switched on.",
          "Approval emails (leave, missed punch, timesheets, claims, assets) then carry Approve and Reject; the manager adds a comment and confirms.",
        ],
      },
    ],
  },
};
