Here is the complete UI/UX documentation formatted as a clean, highly scannable Markdown (`.md`) file. It uses simple, clear English words to ensure that any developer or product teammate can understand the layout rules, button behaviors, and user goals instantly.

Where the interface handles complex financial steps, **Tooltip Triggers** are explicitly mapped out to explain the system to the user right when they need it.

---

```markdown
# Assist NG UI/UX Design & Interface Documentation

## 1. Global System Language & Tone
* **Simple Words First:** We use clear, everyday English words. We avoid heavy banking jargon. Instead of saying "Execute automated collection mechanism," we say "The system takes the money from your wallet."
* **Absolute Transparency:** The app must tell users exactly what will happen before they click a button.
* **Help Everywhere (Tooltips):** For every complex rule or security check, we place a small help icon `(?)`. Tapping or hovering over this icon shows a short explanation (a tooltip).

---

## 2. Core Color & Status Tokens
To keep the design clean and clear, we use specific colors for different states across both the Web Admin and Mobile App:

| Visual State | Color Code | What it Means |
| :--- | :--- | :--- |
| **Primary Base** | `#0A2540` (Deep Navy) | Structural layout headers, text, and main action buttons. |
| **Success / Verified** | `#00D4B2` (Mint Green) | Successful actions, verified profiles, and on-time payments. |
| **Attention Required**| `#FF9F43` (Muted Orange) | Inside a grace period or a vote is currently open. |
| **Alert / Restricted** | `#FF4D4D` (Soft Red) | Failed payments, account defaults, or a paused cycle. |
| **Neutral Muted** | `#637381` (Slate Grey) | Secondary text, tooltips, and disabled buttons. |

---

## 3. Mobile App: User Flows & Wireframe Layouts

### Flow A: Group Discovery & The "Restricted" Join Button
This view shows how a user browses a group and how the app stops them from joining if they do not meet the security requirements.

#### Screen Layout: Group Detail View
```text
+-------------------------------------------------------------+
| [<- Back]            GROUP DETAILS              [Share Icon] |
+-------------------------------------------------------------+
|                                                             |
|  (Badge) TIER 3: PREMIUM TRUST [?]                          |
|  Alpha Swift Rotational Cycle                               |
|                                                             |
|  +-------------------------------------------------------+  |
|  | [₦50,000 / Mo]   |  [ 8 / 12 ]       | [ Random Draw ]|  |
|  |  Contribution    |   Members Cap     |  Payout Method |  |
|  +-------------------------------------------------------+  |
|                                                             |
|  GROUP RULES                                                |
|  ---------------------------------------------------------  |
|  • Late Rule: STRICT (No extra time, immediate penalty) [?] |
|  • Platform Fee: Up to 3.0% taken at payout [?]             |
|  • Backup Rule: Automated bank debit if you default [?]     |
|                                                             |
|  YOUR SECURITY CHECKLIST                                    |
|  ---------------------------------------------------------  |
|  [✓] Level 1: Identity Verified                             |
|  [X] Level 2: Financial Profile Verified                    |
|  [X] Backup Bank Debit Signed                               |
|                                                             |
|  +-------------------------------------------------------+  |
|  | [ ] I agree to the Group Tier, verification rules,    |  |
|  |     and backup recovery setups for this group.        |  |
|  +-------------------------------------------------------+  |
|                                                             |
|  +-------------------------------------------------------+  |
|  |            [ LOCKED: UPGRADE TO JOIN ]                |  |
|  +-------------------------------------------------------+  |
+-------------------------------------------------------------+

```

#### Tooltip Copy for Group Detail View:

* 
**`[?]` next to Tier 3 Premium Trust:** > *Tooltip:* "This group requires a high level of security. Members must share financial profiles and sign a backup debit mandate before entering." 


* 
**`[?]` next to STRICT Late Rule:** > *Tooltip:* "There is no extra grace time. If you miss the payment deadline, your trust score drops instantly and the cycle pauses." 


* 
**`[?]` next to Backup Rule:** > *Tooltip:* "If you already received your payout and stop paying, our system will automatically attempt to pull the missed amount directly from your connected bank." 



#### Button Rules:

* The primary action button at the bottom stays visually disabled (Grey color: `#E0E6ED`) because the user has not completed Level 2 verification.


* Clicking the disabled button opens the **Upgrade Gateway Bottom-Sheet**.

---

### Flow B: Level 2 Financial Verification (Mono Integration)

This is the step-by-step wizard when a user clicks to upgrade their verification profile.

#### Step 1: Bank Connection Consent

```text
+-------------------------------------------------------------+
| [X] Cancel              STEP 1 OF 2             [Help Icon] |
+-------------------------------------------------------------+
|                                                             |
|  Connect Financial Profile                                  |
|  Assist NG uses Mono to safely look at your income profile. |
|  This helps build your Trust Score.                         |
|                                                             |
|  +-------------------------------------------------------+  |
|  |  PRIVACY PROMISE:                                     |  |
|  |  We only check trend numbers (like how long your account| |
|  |  has been open and consistency). We NEVER save your    |  |
|  |  raw bank statements.                                 |  |
|  +-------------------------------------------------------+  |
|                                                             |
|  [ ] I give consent for statement trend analysis. [?]       |
|                                                             |
|  +-------------------------------------------------------+  |
|  |               SECURELY CONNECT BANK                   |  |
|  +-------------------------------------------------------+  |
+-------------------------------------------------------------+

```

* 
**`[?]` next to Consent:** > *Tooltip:* "We need your official permission before Mono can share your information with us. You can cancel this link at any time." 



#### Step 2: Direct Debit Authorization (For Tier 3 Groups)

```text
+-------------------------------------------------------------+
| [<- Back]               STEP 2 OF 2             [Help Icon] |
+-------------------------------------------------------------+
|                                                             |
|  Sign Backup Debit Mandate                                  |
|  To protect everyone's money in this group, you must set    |
|  up an automatic backup plan.                               |
|                                                             |
|  SAFETY LIMITS:                                             |
|  • This can ONLY be used if you have already received a     |
|    payout from this group and have missed a turn. [?]       |
|  • Only our automated computer system can trigger this.     |
|  • Human admins and other group members CANNOT take money.  |
|                                                             |
|  [ ] I authorize the automated backup debit mandate.        |
|                                                             |
|  +-------------------------------------------------------+  |
|  |               AUTHORIZE & COMPLETE                    |  |
|  +-------------------------------------------------------+  |
+-------------------------------------------------------------+

```

* 
**`[?]` next to Missed a Turn:** > *Tooltip:* "If you have not received a payout yet, the system will never pull money from your personal bank account. This mandate is only a safety net against defaults." 



---

## 4. Web Admin App: Layouts & Constraints

The Web app is optimized for dense data tracking, separating what **Group Admins** can do versus what **Platform Admins** control.

### View A: Group Creation Wizard (Group Admin view)

```text
+-------------------------------------------------------------------------+
| [Assist NG Logo] Dashboard | Create Group | Audit Logs | Admin Profile |
+-------------------------------------------------------------------------+
|  CREATE A NEW CONTRIBUTION GROUP                                        |
|                                                                         |
|  Group Name:             [ Enter group name                  ]          |
|  Contribution Amount:    [ ₦ 50,000                          ]          |
|  Max Members (Cap):      [ 12 ]                                         |
|                                                                         |
|  Select Security Level (Trust Tier):                                    |
|  ( ) Tier 1: Standard (Level 1 Verification required) [?]               |
|  ( ) Tier 2: Enhanced (Level 2 Verification required) [?]               |
|  (•) Tier 3: Premium Trust (Level 2 + Debit Mandate required) [?]       |
|                                                                         |
|  Select Late Penalty Mode (Enforcement):                                |
|  ( ) Lenient (24-hour extra time, no late fee)                          |
|  (•) Standard (24-hour extra time, flat late fee)                        |
|  ( ) Strict (No extra time, immediate default penalty)                  |
|                                                                         |
|  +-------------------------------------------------------------------+  |
|  | ⚠️ SYSTEM LOCK WARNING                                              |  |
|  | Once you start this group, these rules are locked forever.         |  |
|  | As a Group Admin, you CANNOT manually force payouts, override      |  |
|  | trust scores, or alter these settings later.                      |  |
|  +-------------------------------------------------------------------+  |
|                                                                         |
|                      [ CREATE & LOCK GROUP ]                            |
+-------------------------------------------------------------------------+

```

* 
**`[?]` next to Tier 3 Premium Trust:** > *Tooltip:* "Highest security level. Best for larger money cycles where members do not know each other personally." 



---

### View B: Immutable System Audit Log Ledger (Platform Admin view)

This screen provides complete operational transparency for the platform team. It uses a clean, rows-and-columns design.

```text
+-------------------------------------------------------------------------+
| SEARCH LOGS: [ Search by User ID or Action...              ]  [Filter]  |
+-------------------------------------------------------------------------+
| Timestamp        | User ID   | Action Performed     | Old Value| New Value|
|------------------|-----------|----------------------|----------|----------|
| 15/06/2026 10:14 | SYS_ENG   | ATS_DEGRADATION      | 845      | 837      |
| 15/06/2026 11:02 | G_ADMIN_2 | PROP_EXCEPT_EXIT     | ACTIVE   | EX_REVIEW|
| 15/06/2026 11:15 | SYS_ENG   | AUTODEBIT_TRIGGERED  | PENDING  | SUCCESS  |
+-------------------------------------------------------------------------+
| [✓] SECURITY ALERT: These logs are un-editable and cannot be deleted.   |
+-------------------------------------------------------------------------+

```

---

## 5. Summary of UI Rules For Developers

1. 
**Disabled States:** Any button that requires verification or user consent checkboxes must stay un-clickable (`#E0E6ED`) until those items are actively satisfied.


2. **Context Bottom Sheets:** On mobile devices, do not move the user to a completely separate screen for quick alerts or warnings. Slide a card up from the bottom so they do not lose track of what they were doing.
3. 
**No Hidden Fees or Rules:** If a group has a specific fee structure (e.g., 1.5%, 2.5%, or 3% fee cap), this number must be displayed in bold text right above or inside the final action cards.



```

### View 5: Exceptional Member Exit Proposal & Voting Flow (Mobile App)

When a tragic or unavoidable event happens (such as a member's death, incapacity, or permanent inability to continue) , the group cycle enters a temporary holds-and-governance phase. This view shows how members vote on how to proceed.

#### Screen Layout: Active Proposal Vote

```text
+-------------------------------------------------------------+
| [<- Back]            GROUP GOVERNANCE           [Help Icon] |
+-------------------------------------------------------------+
|                                                             |
|  ACTIVE VOTING PROPOSAL                                     |
|  ---------------------------------------------------------  |
|  Type: Exceptional Member Exit [?]                          |
|  [cite_start]Target Member: User #048 (Incapacity) [cite: 234]                     |
|  [cite_start]Time Remaining: 34 Hours Left (48h total duration) [cite: 234]         |
|                                                             |
|  WHAT HAPPENS IF THE VOTE PASSES?                           |
|  [cite_start]• The group will continue forward without this member[cite: 234].   |
|  • The platform automatically recalculates future payment   |
[cite_start]|    schedules for remaining slots[cite: 234].                     |
|  [cite_start]• NO existing member will be forced to pay extra top-ups[cite: 234].|
|                                                             |
|  CHOOSE AN OPTION TO CAST YOUR VOTE:                        |
|                                                             |
|  ( ) [cite_start]Option A: Continue Cycle Without Member [cite: 234]               |
|      [cite_start]Recalculate slots fairly among remaining members[cite: 234].     |
|                                                             |
|  ( ) [cite_start]Option B: Terminate Group Entirely [cite: 234]                     |
|      [cite_start]Stop the collection cycles permanently[cite: 234].               |
|                                                             |
|  ---------------------------------------------------------  |
|  [?] Quorum Rule: This vote requires a majority of 50% + 1   |
[cite_start]|      of total members to participate to be valid[cite: 226].         |
|                                                             |
|  +-------------------------------------------------------+  |
|  |                  [ SUBMIT MY VOTE ]                   |  |
|  +-------------------------------------------------------+  |
+-------------------------------------------------------------+

```

#### Tooltip Copy for Governance View:

* 
**`[?]` next to Exceptional Member Exit:** > *Tooltip:* "A special emergency process started by the Group Admin because a member can no longer financially or physically participate due to structural life events."


* 
**`[?]` next to Quorum Rule:** > *Tooltip:* "More than half of all active members must cast a vote. If people don't vote in time, the timeline can extend up to 2 times maximum before failing."



#### Button Rules:

* The **`[ SUBMIT MY VOTE ]`** action button remains completely un-clickable (`Background: #E0E6ED`, `Text: #9AA6AC`) until the user actively clicks one of the circular choice buttons (Option A or Option B).
* Once an option is selected, the button lights up in **Primary Trust Blue** (`#0A2540`) to receive the submission safely.

---

## Final .md File Compilation Instructions

