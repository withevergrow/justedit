/* Payslip and salary slip (India): employer, employee, period, earnings and deductions with the net pay added up. */
'use strict';
const L = require('./_lib');

module.exports = {
  kind: 'shots',
  timeout: 150000,
  viewport: { w: 1280, h: 1100 },
  async run(p, base, t) {
    await L.open(p, base, 'kind=payslip&country=IN', 'full');
    await L.fillSeller(p, { address: '12 Maple Street\nPune, Maharashtra 411001', phone: '+91 20 5550 0000' }, { gstin: '27AAAAA0000A1Z2', pan: 'AAAAA0000A' });
    await L.put(p, 'employee.name', 'Asha Rao');
    await L.put(p, 'employee.id', 'E-0001');
    await L.put(p, 'employee.title', 'Pastry chef');
    await L.put(p, 'employee.department', 'Kitchen');
    await L.put(p, 'employee.days', '30');
    await L.put(p, 'period', '2026-11');
    await L.put(p, 'payDate', '2026-11-30');
    const earn = [['Basic salary', '30,000.00'], ['House rent allowance (HRA)', '12,000.00'], ['Special allowance', '5,000.00'], ['Conveyance allowance', '1,600.00']];
    for (let i = 0; i < earn.length; i++) { await L.putLine(p, i, 'label', earn[i][0], 0); await L.putLine(p, i, 'amount', earn[i][1], 0); }
    const ded = [['Provident fund (EPF)', '3,600.00'], ['Professional tax', '200.00'], ['Income tax (TDS)', '2,000.00']];
    for (let i = 0; i < ded.length; i++) { await L.putLine(p, i, 'label', ded[i][0], 1); await L.putLine(p, i, 'amount', ded[i][1], 1); }
    await L.fillEnd(p, { 'sign.name': 'Ben Carter', 'sign.title': 'Owner' });
    await L.settle(p, 2000);
    await L.scrollTop(p);
    await t.shot('payslip-type', { ring: '[data-le-help="docs-kind"]', ringPad: 6 });
    await L.section(p, 'Employee', 8);
    await L.fold(p, 'Ids, bank');
    await t.shot('payslip-employee', { ring: ['[data-path="employee.name"]', '[data-path="employee.id"]'], ringPad: 5 });
    await L.section(p, 'Details', 8);
    await t.shot('payslip-period', { ring: ['[data-path="period"]', '[data-path="payDate"]'], ringPad: 5 });
    await L.section(p, 'Earnings and deductions', 8);
    await t.shot('payslip-earnings', { ring: '.pdm-sec[data-le-help="docs-payslip"] .pdm-sum', ringPad: 6 });
    await L.scrollTop(p);
    await t.shot('payslip-document', { el: '.pdm-page', pad: 10 });
  }
};
