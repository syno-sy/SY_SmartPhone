-- Invoices, VAT, commissions and recurring taxes.

Config.Billing = {
    OverdueDate = 2, -- Days from issue or installment release. Double once.
    MaxInstallments = 12,
    MaxInstallmentIntervalDays = 30,
    TaxRate = 0.15, -- VAT excluded from commissions and vault credits.
    DisableTaxesJobs = { 'police', 'ambulance', 'news' },
    CommissionSystem = {
        enabled = true,
        jobs = { police = 10, ambulance = 15, mechanic = 25, lawyer = 30 },
    },
    DefaultTaxes = {
        VehicleTax = true,
        VehicleTaxAmount = 50,
        VehicleTaxHours = 24,
        VehicleTaxMinutes = 0,
        DisableVehicleModal = {
            joaat('police'), joaat('police1'), joaat('police2'), joaat('police3'),
            joaat('police4'), joaat('policeb'), joaat('policet'), joaat('ambulance'),
        },
        PropertyTax = true,
        PropertyTaxAmount = 100,
        PropertyTaxHours = 24,
        PropertyTaxMinutes = 0,
    },
}
