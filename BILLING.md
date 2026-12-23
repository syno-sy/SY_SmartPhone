# Bills app guide

Bills handles personal invoices, business collections, employee commissions and recurring taxes in SY_SmartPhone. This guide describes the [ESX, QBCore and Qbox integrations](FRAMEWORKS.md) and the defaults in [Billing.lua](config/Billing.lua).

**To pay a bill**, open **Bills → Unpaid**, select the invoice, review the total, tap **Pay**, then **Confirm & Pay**. For a personal tax, start in **Taxes**. For a business tax, use **Business → Taxes**.

## Contents

- [Find your workspace](#find-your-workspace)
- [Pay and review bills](#pay-and-review-bills)
- [Create an invoice](#create-an-invoice)
- [Track and cancel invoices](#track-and-cancel-invoices)
- [Understand the amounts](#understand-the-amounts)
- [Claim earnings and manage the vault](#claim-earnings-and-manage-the-vault)
- [Manage permissions](#manage-permissions)
- [Set up recurring taxes](#set-up-recurring-taxes)
- [Install and configure](#install-and-configure)
- [Issue a bill from another resource](#issue-a-bill-from-another-resource)
- [Storage and recovery](#storage-and-recovery)
- [Troubleshooting](#troubleshooting)
- [Test before going live](#test-before-going-live)

## Find your workspace

Open **Bills** from the phone home screen. The buttons at the top depend on your current character, active job, saved permissions and outstanding earnings.

| Entry | Who sees it | What it does |
| --- | --- | --- |
| Unpaid, Paid, Taxes | Everyone with a loaded character | Pay personal charges and review receipts |
| Person icon · Individual billing | Authorized individual issuers and anyone with earnings to claim | Issue personal invoices when authorized, or collect earnings |
| Briefcase icon · Business | Job bosses and employees authorized for their current job | Issue invoices for the job and review its collections |
| Shield icon · Administration | Players with the `sy_phone.billing.admin` ACE | Review state revenue, grant individual billing rights and manage tax templates |

A person icon can appear solely because you have earnings. In that case you can claim the money without permission to issue new bills. An administrator needs separate business access to manage a job vault.

## Pay and review bills

| Screen | Included charges | Payment source |
| --- | --- | --- |
| Unpaid | Released personal invoices, including invoices from businesses | Your bank |
| Taxes | Outstanding citizen, vehicle, property and other personal tax bills | Your bank |
| Paid | Settled personal invoices and taxes grouped by month, newest first | Receipt history |
| Business → Taxes | Taxes issued to your job | Job vault, controlled by the boss |

1. Use the search button in the bottom bar to find an issuer, reason or amount. Amount search uses the charge before VAT. Clear the search to see the full list.
2. Check **Overdue**, **Due this week** and **Upcoming**. The summary shows the total including VAT. The colored meter represents the overdue share of the total.
3. Open a bill to check its number, issuer, reason, dates, charge, any late surcharge, VAT and final total.
4. Tap the payment button and verify the funding account and balance in the payment drawer. Close it to leave the bill unpaid, or choose **Confirm & Pay**.
5. Check **Paid** for the receipt. A business tax stays in the business workspace.

**Pay all** submits the displayed group of bills on the current personal tab together. Clear search first to include the entire tab. Paying all ordinary invoices leaves personal taxes outstanding. Future installments cannot be paid before release. The server checks ownership, unpaid status, release time, available funds and the quoted total. It accepts up to 1,000 IDs per payment.

If a deadline passes while the payment drawer is open, the quoted total can become stale. Close the drawer, reopen Bills and review the new amount before confirming again.

## Create an invoice

Choose **Business** to bill on behalf of your job or **Individual billing** to bill in your own name. This choice determines who receives the money.

1. Tap **New invoice**. Search for an online recipient and check both their character name and server ID. You cannot invoice yourself. Use **Change** if you picked the wrong person.
2. Enter a **Reason** and whole-dollar **Amount**. Use **Add charge** for more lines. Remove unwanted lines before continuing.
3. Tap **Finalize invoice**. Review every charge and enter the discount percentage.
4. Under **Payment terms**, choose the number of installments. For multiple installments, choose **Days apart**.
5. Check the discounted amount, VAT and total. Choose **Create invoice** and confirm.
6. Open **Awaiting payment** to verify the issued bills. Creating an invoice does not withdraw money from the recipient.

| Input | Current limit |
| --- | --- |
| Charges | 1 to 10 lines |
| Reason | Required on each line. The server limits each reason to 90 bytes and shortens the combined description for storage. |
| Amount | $1 to $10,000,000 per line, whole dollars |
| Discount | 0 to 99%, whole percentages |
| Installments | 1 to 12 by default. The discounted principal must cover at least $1 per installment. |
| Days apart | 1 to 30 days by default |

The server adds the lines, applies the discount and rounds the discounted principal to the nearest dollar. It distributes any leftover dollars to the earliest installments. Each installment has its own invoice ID, release, deadline, VAT calculation and payment status. The combined reason includes a part number such as **(2/3)**. Keep your own itemized records if you need the original line prices and discount after submission.

### Example payment schedule

A $100 invoice split into three installments seven days apart produces the following schedule with the default two-day overdue period. Day 0 is the time of creation.

| Part | Released | Doubles if unpaid at | Principal | VAT before deadline | On-time total |
| --- | --- | --- | ---: | ---: | ---: |
| 1/3 | Day 0 | Day 2 | $34 | $5 | $39 |
| 2/3 | Day 7 | Day 9 | $33 | $5 | $38 |
| 3/3 | Day 14 | Day 16 | $33 | $5 | $38 |

The sender can see all three parts immediately. The recipient initially sees only part one. If part one is late, its principal becomes $68 and VAT becomes $10, for a total of $78. Parts two and three keep their own schedules.

## Track and cancel invoices

- **Awaiting payment** includes issued, unpaid installments, even those scheduled for later. Search by customer, employee, reason or amount.
- **Paid invoices** records settled amounts and payment dates. The issuer view can also show the staff earnings on a payment.
- **Statistics** shows collected principal before VAT, paid invoice count and top employees by collected amount. Daily, Weekly and Monthly use rolling 1, 7 and 30 day windows based on payment time. All time includes the full history.
- **Cancel** removes one unpaid invoice after confirmation. An individual issuer can cancel their own individual invoices. Authorized employees can cancel their own job invoices. A boss can cancel any unpaid invoice for that job.

Cancellation deletes the selected unpaid record. To stop a split invoice, cancel each remaining part. There is no in-app refund or undo for a settled payment. To correct an unpaid amount, cancel the affected bill and issue a corrected replacement.

## Understand the amounts

The stored amount is the principal before VAT. At the deadline the unpaid principal doubles once. The server computes this from the original amount, so reopening the app or restarting the server cannot compound the late charge. The original principal remains in the database.

1. **Chargeable principal** equals the original principal, doubled if overdue.
2. **VAT** equals chargeable principal multiplied by `TaxRate`, rounded to the nearest whole dollar per bill.
3. **Customer debit** equals chargeable principal plus VAT.
4. **Employee commission** equals chargeable principal multiplied by the job percentage, rounded down to a whole dollar.
5. **Vault credit** equals chargeable principal minus commission.

VAT never contributes to employee or business earnings. The app uses live rates when a bill is settled. The settled VAT, late flag and commission are saved. Changing rates can affect outstanding bills. Changing the default deadline does not rewrite previously stored deadlines.

### Example business payout

For a $500 mechanic bill at 15% VAT and 25% commission, compare these two payment times.

| Destination | On time | Overdue |
| --- | ---: | ---: |
| Customer bank debit | $575 | $1,150 |
| State VAT | $75 | $150 |
| Mechanic's claimable earnings | $125 | $250 |
| Business vault | $375 | $750 |

The three credits add up to the debit. **Collected before VAT** includes the employee share, so it can be higher than the available vault balance.

An authorized individual issuer receives the full chargeable principal as earnings. A job with no configured commission sends the full principal to its vault. System charges created through the export have no employee or vault beneficiary.

## Claim earnings and manage the vault

### Employees and individual issuers

Open the person icon or the business overview and choose **Earnings → Claim**. This transfers the entire available earnings balance to your personal bank. The same character's individual income and job commissions share that balance.

You do not need to be online when the customer pays. Earnings remain linked to the issuer's character identifier after a job change. Claiming is a separate action from collecting a customer's payment.

### Business owners

Open **Business → Vault**, enter a positive whole-dollar amount, then choose a destination and confirm.

| Action | Funds move from | Funds move to |
| --- | --- | --- |
| Deposit | Boss's personal bank | Job vault |
| To bank | Job vault | Boss's personal bank |
| To company | Job vault | ESX `society_<job>` or QB job account |
| Business → Taxes → Pay | Job vault | State tax ledger |

**To company** uses `esx_addonaccount` on ESX or `qb-banking` on QBCore and Qbox. The provider must be running with a registered job account. The Bills vault has its own balance. Vault activity combines invoice credits after commission with the latest 100 movement records. Search the activity by actor or action.

## Manage permissions

### Give an employee business access

1. Sign in as a character with an active job other than `unemployed` and ESX grade name `boss` or QB job flag `isboss`.
2. Open **Business → Permissions**.
3. Under **Grant access**, find an online employee of the same job. Verify the name and server ID, then select **Add**.
4. Use **Authorized users → Remove** to revoke the saved grant.

A grant lets staff issue invoices and review the job's invoices and statistics. The boss retains exclusive control of vault transfers, business tax payments and employee grants. Grants are saved per job and character. Changing jobs makes the old grant inactive. Remove it explicitly if the employee should lose access permanently.

### Authorize an individual issuer

Open **Administration → Permissions**, find the online character and select **Add**. Use **Remove** to revoke individual issuing privileges. This changes neither the character's job nor previously earned income.

## Set up recurring taxes

### Administrator templates

1. Open **Administration → Tax templates** and tap **+**.
2. Select **Citizen** or **Business**, enter the reason and base charge, then choose the repeat interval.
3. Use a preset of 60, 1,440, 10,080 or 43,200 minutes, or enter 1 to 525,600 minutes. The 43,200-minute preset is exactly 30 days.
4. Save the template. Open an existing template to edit or delete it.

**Check the interval before saving.** A one-minute template can issue a new charge to every eligible recipient every minute. Use a staging database for accelerated tests.

| Tax | Recipient and source | Exemptions |
| --- | --- | --- |
| Citizen template | Every ESX `users.identifier` or QB `players.citizenid`, including offline characters | No job exemptions |
| Business template | Each registered framework job, billed once per job | Skips `unemployed` and `DisableTaxesJobs` |
| Vehicle | One combined bill per owner for eligible vehicles in `owned_vehicles` or `player_vehicles` | Configured model hashes |
| Property | One combined bill per owner for homes returned by the housing adapter | Only exact owner matches count. Keyholders are excluded. |

Vehicle and property charges are configured in Lua and do not appear as editable admin templates. Separate schedules can bill the same recipient. Check for overlapping templates before enabling additional taxes.

The scheduler checks about once per minute. The first charge runs after one full interval. Saving changes to an admin template restarts its interval. Deleting it stops future charges and leaves existing bills payable. After downtime, a due schedule runs once and schedules the next run from that time. It does not replay every missed period.

The administration dashboard reports **State revenue · VAT and taxes**. This is settled VAT from all bills plus the settled principal of tax bills, including applicable late charges. It is a reporting total. The app does not transfer cash to an external treasury account.

## Install and configure

1. Back up the database before the first start or upgrade. Review recurring charges before enabling the resource on a live server. Vehicle tax is enabled by default.
2. Start `oxmysql`, `ox_lib` and the selected core before `SY_SmartPhone`. For society transfers, also start the matching banking provider.
3. Review [Billing.lua](config/Billing.lua) and confirm the framework job names, data sources and tax settings below.
4. Grant the administration ACE to your intended administrator group in `server.cfg`. For example, if your admins belong to `group.admin`, use the following line.

```cfg
add_ace group.admin sy_phone.billing.admin allow
```

5. Apply the ACE configuration. Start the phone with `ensure SY_SmartPhone`, or use `restart SY_SmartPhone` after Lua changes when there are no payments in progress. Restarting only the phone does not reload edits to `server.cfg`.
6. Check the server console for database errors. Open Bills as both an admin and an ordinary player to verify access. The browser preview simulates roles and data, so it cannot verify your live ACE configuration.

### Config.Billing reference

All paths below are relative to `Config.Billing`. Use framework job keys such as `mechanic`, not display labels.

| Setting | Default | Effect |
| --- | --- | --- |
| `OverdueDate` | 2 | Days after release until the unpaid amount doubles once |
| `MaxInstallments` | 12 | Maximum number of parts per manual invoice |
| `MaxInstallmentIntervalDays` | 30 | Maximum days between releases |
| `TaxRate` | 0.15 | VAT fraction applied on top of each charge, including taxes |
| `DisableTaxesJobs` | police, ambulance, news | Business template exemptions only |
| `CommissionSystem.enabled` | true | Set false to send all job principal to the job vault |
| `CommissionSystem.jobs` | police 10, ambulance 15, mechanic 25, lawyer 30 | Whole percentage points per job, from 0 to 100 |
| `DefaultTaxes.VehicleTax` | true | Enable recurring vehicle charges |
| `DefaultTaxes.VehicleTaxAmount` | 50 | Base dollars per eligible vehicle |
| `DefaultTaxes.VehicleTaxHours` | 24 | Whole hours in the vehicle interval |
| `DefaultTaxes.VehicleTaxMinutes` | 0 | Additional minutes in the vehicle interval |
| `DefaultTaxes.DisableVehicleModal` | See below | Excluded vehicle model hashes. Preserve this exact spelling. |
| `DefaultTaxes.PropertyTax` | true | Enable property charges when the housing integration is available |
| `DefaultTaxes.PropertyTaxAmount` | 100 | Base dollars per owned property |
| `DefaultTaxes.PropertyTaxHours` | 24 | Whole hours in the property interval |
| `DefaultTaxes.PropertyTaxMinutes` | 0 | Additional minutes in the property interval |

**Rate units matter.** Use `TaxRate = 0.15` for 15% VAT and `mechanic = 25` for 25% commission. Each recurring interval equals hours × 60 plus minutes. A disabled system tax, an interval below one minute or an amount below one dollar removes its schedule. Re-enabling it starts a fresh interval.

**Vehicles.** The default excluded model names are `police`, `police1`, `police2`, `police3`, `police4`, `policeb`, `policet` and `ambulance`. Add model hashes using the existing `joaat('modelname')` format. The ESX reader expects the vehicle JSON to contain a model. It skips records without a usable model. The alternate vehicle reader uses `player_vehicles.citizenid` and `hash`.

**Housing.** The supplied fallback is `Config.Home.enable = false`. Property billing requires both that flag and `DefaultTaxes.PropertyTax` to be true. Load a server-side `HousingService:getHomes(identifier)` adapter into this resource before the scheduler runs. It must support offline lookups and return a list of homes with an `owner` field matching the ESX character identifier or QB citizenid. Enabling the flag alone does not supply a housing adapter.

## Issue a bill from another resource

Call the server-only export after the phone database is ready. Pass the character identifier on ESX or citizenid on QBCore and Qbox. The example uses an existing ESX player object and applies the configured deadline.

```lua
local billId = exports['SY_SmartPhone']:IssueBill(
    xPlayer.identifier,
    'City Hall',
    'Permit renewal',
    200,
    nil,
    false
)

if not billId then
    print('Permit bill was not issued')
end
```

| Argument | Contract |
| --- | --- |
| `identifier` | Persistent character identifier up to 100 bytes. Never pass a temporary server ID. |
| `issuer` | Required display string, limited to 70 bytes |
| `reason` | Required description, limited to 160 bytes |
| `amount` | Whole-dollar principal from 1 to 100,000,000 before VAT |
| `deadline` | Unix timestamp in seconds, or `nil` for the configured overdue interval |
| `tax` | Boolean `true` places the charge under Taxes. Use `false` for Unpaid. |

The example produces a $230 on-time charge at the default VAT rate. The export returns the inserted bill ID on success. Validation or database readiness checks can return `nil`. A database exception can also interrupt the call. Check for an existing bill before retrying an uncertain result. Repeating a successful call creates another bill.

The issuer string is a label only. This export does not link a creator or business for payouts. To pay a job vault and employee commission, issue through **Business → New invoice**.

## Storage and recovery

On startup the resource creates or extends the following tables. The database user needs schema creation and alteration rights for initial setup or migrations, plus normal read and write access.

| Table | Purpose |
| --- | --- |
| `sy_phone_bills` | Personal and business invoices, principal, release and deadline, creator, payment time, late flag, VAT, commission and recurring cycle key |
| `sy_phone_bill_access` | Character grants scoped to an individual or a job |
| `sy_phone_bill_movements` | Vault deposits, withdrawals, business tax debits and earnings claims |
| `sy_phone_bill_schedules` | Admin templates and configured system schedules with their next run times |

**Keep paid records.** The server derives vault balances and personal earnings from paid bills plus movements. Deleting paid history can change available balances. Back up and restore all four tables together. Existing paid records retain their stored values. Existing unpaid bills retain their deadlines and use current payment rules.

If the server stops during a transfer, record the invoice ID, timestamp, job, character and amount. Compare the bank or society transaction with the paid bill and movement records before retrying or correcting a balance. Framework account changes and SQL writes do not share a single atomic transaction.

### Source map

- [Bills UI](web/src/components/Apps/Bills/Bills.tsx) covers tabs, search, invoice details and personal payments.
- [Administration UI](web/src/components/Apps/Bills/Administration.tsx) covers invoice creation, permissions, statistics, vaults and templates.
- [Shared payment drawer](web/src/components/PaymentDrawer/PaymentDrawer.tsx) displays the payment source and confirmation.
- [Client bridge](client/apps/bills.lua) forwards the list, payment and management callbacks.
- [Server billing](server/apps/bills.lua) enforces permissions, calculates amounts, posts payouts and exposes the server export.
- [Tax scheduler](server/apps/billingTaxes.lua) selects recipients, applies exclusions and schedules recurring charges.
- [App registration](config/DefaultPhoneData.json) and [English labels](locales/en.json) control the app entry and displayed text.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Missing shield icon | Verify the player's ACE group and `sy_phone.billing.admin`. Apply the server configuration and reopen Bills. |
| Missing briefcase icon | Check the current job, exact `boss` grade name or employee grant for this job. |
| Person icon shows only Claim | The character has outstanding earnings but no individual issuing permission. |
| Recipient missing | The recipient must be online and different from the issuer. Employee grants also require the same job. |
| Invoice missing from Unpaid | Check Taxes, Paid, the search filter, the recipient's character and the installment release time. |
| Payment rejected | Check the correct balance, ownership and current total. Refresh after a deadline change or a payment from another session. |
| Vault differs from collections | Compare staff shares, deposits, withdrawals and business tax payments. VAT is excluded from collections. |
| To company missing or failing | Check ESX `esx_addonaccount` and `society_<job>` or QB `qb-banking` and the job account. |
| Property tax missing | Verify both flags, the housing adapter, ownership identifiers and next scheduled run. |
| Exempt employee received tax | Job exemptions apply only to business templates. Personal taxes remain payable. |
| Unexpected recurring charges | Check overlapping templates, intervals in minutes, active system taxes and the next run times. Removing a schedule leaves issued charges intact. |
| Bills fails to load | Check phone connectivity, framework startup, SQL permissions and server logs for billing or schedule errors. |

## Test before going live

Use a staging server with a boss, employee, customer and administrator. Browser preview alone cannot validate bank debits or persistence.

- [ ] Verify a normal player cannot open administration or move vault funds.
- [ ] Grant an employee access, create a $500 mechanic invoice and verify the $575 payment example.
- [ ] Repeat with a separate overdue invoice. Refresh twice and verify the debit stays at $1,150.
- [ ] Split $100 into three installments. Verify the $34, $33 and $33 principal amounts and separate release dates.
- [ ] Try an insufficient balance and a duplicate payment. Verify no extra debit or credit.
- [ ] Pay while the issuer is offline. Reconnect and claim once. Check that the same earnings cannot be claimed again.
- [ ] Test deposits, withdrawals and a business tax payment against the vault ledger.
- [ ] Test an exempt job, a citizen, an excluded vehicle, a property owner and a keyholder.
- [ ] Restart the resource and check that balances, permissions and schedules survive without duplicate charges.
