/**
 * The rent rules.
 *
 * These tests are about the arithmetic of rent collection: when a period falls
 * due, what a late fee is, what a lease owes, and what a landlord is left
 * with. They are pure — no database, no agency, no permissions — because the
 * rules have to be right on their own before they are worth protecting.
 *
 * Every figure is anchored to a fixed date so that the tests do not drift
 * when they are run on a different day.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  applyPaymentToInvoice,
  buildRentPeriods,
  computeArrears,
  computeDueDate,
  computeLateFee,
  computeNetIncome,
  daysLate,
  defaultRentSchedule,
  deriveInvoiceStatus,
  graceEndDate,
  landlordShareOfPayment,
  leaseExpiryStatus,
  planReminders,
  renewalTerms,
  settleDeposit,
  type RentPayment,
  type RentSchedule,
} from '@webinfo-net/business-logic';

/** 1 January 2024, midnight UTC. */
const JAN_2024 = Date.UTC(2024, 0, 1);
/** 1 February 2024, midnight UTC. */
const FEB_2024 = Date.UTC(2024, 1, 1);
/** 1 March 2024, midnight UTC. */
const MAR_2024 = Date.UTC(2024, 2, 1);
const DAY = 24 * 60 * 60 * 1000;

/** A monthly schedule of UGX 1,500,000 due on the first, with no late fee. */
function schedule(overrides: Partial<RentSchedule> = {}): RentSchedule {
  return defaultRentSchedule(1_500_000, 'monthly', JAN_2024, 'UGX', overrides);
}

describe('billing periods', () => {
  test('a monthly lease produces one period a month', () => {
    const periods = buildRentPeriods(JAN_2024, Date.UTC(2024, 12, 1), 1_500_000, 'monthly');

    assert.equal(periods.length, 12);
    assert.equal(periods[0]?.key, '2024-01');
    assert.equal(periods[11]?.key, '2024-12');
    assert.equal(periods[0]?.amount, 1_500_000);
  });

  test('a quarterly lease produces one period a quarter', () => {
    const periods = buildRentPeriods(JAN_2024, Date.UTC(2025, 0, 1), 4_500_000, 'quarterly');

    assert.equal(periods.length, 4);
    assert.equal(periods[0]?.key, '2024-01');
    assert.equal(periods[3]?.key, '2024-10');
    assert.equal(periods[0]?.amount, 4_500_000);
  });

  test('a lease that ends part way through a period is charged pro rata', () => {
    const periods = buildRentPeriods(JAN_2024, Date.UTC(2024, 2, 15), 1_500_000, 'monthly');

    // January, February, and the first fortnight of March.
    assert.equal(periods.length, 3);
    assert.equal(periods[2]?.end, Date.UTC(2024, 2, 15));
    assert.equal(periods[0]?.amount, 1_500_000);
    assert.equal(periods[1]?.amount, 1_500_000);

    // Fourteen days of a thirty-one day month.
    const march = periods[2]!.amount;
    assert.equal(march, Math.round((1_500_000 * 14) / 31));
  });

  test('a lease that ends before it starts has no periods', () => {
    assert.equal(buildRentPeriods(JAN_2024, JAN_2024, 1_500_000, 'monthly').length, 0);
  });
});

describe('when rent falls due', () => {
  test('rent due on the first is due on the first', () => {
    assert.equal(computeDueDate(JAN_2024, schedule({ dueDayOfMonth: 1 })), JAN_2024);
  });

  test('a lease starting on the fifteenth bills on the fifteenth', () => {
    const start = Date.UTC(2024, 0, 15);

    assert.equal(computeDueDate(start, schedule({ dueDayOfMonth: 15 })), start);
  });

  test('a lease starting after the due day is billed on that day next month', () => {
    // The rent for January cannot fall due on the 15th of January, because
    // the tenancy does not begin until the 20th. It falls due on the 15th of
    // the following month instead.
    const start = Date.UTC(2024, 0, 20);

    assert.equal(computeDueDate(start, schedule({ dueDayOfMonth: 15 })), Date.UTC(2024, 1, 15));
  });

  test('a due day beyond the length of the month is clamped', () => {
    // February 2024 has 29 days, so a schedule due on the 31st falls on the
    // 29th rather than running into March.
    const due = computeDueDate(FEB_2024, schedule({ dueDayOfMonth: 31 }));

    assert.equal(new Date(due).getUTCDate(), 29);
    assert.equal(new Date(due).getUTCMonth(), 1);
  });
});

describe('late payment', () => {
  test('rent inside the grace period is not late', () => {
    const terms = schedule({ gracePeriodDays: 5 });

    assert.equal(daysLate(JAN_2024, terms.gracePeriodDays, JAN_2024 + 4 * DAY), 0);
    assert.equal(daysLate(JAN_2024, terms.gracePeriodDays, JAN_2024 + 5 * DAY), 0);
  });

  test('rent past the grace period is late by the days it is late', () => {
    const terms = schedule({ gracePeriodDays: 5 });

    assert.equal(daysLate(JAN_2024, terms.gracePeriodDays, JAN_2024 + 8 * DAY), 3);
  });

  test('the grace period runs from the due date', () => {
    assert.equal(graceEndDate(JAN_2024, 5), JAN_2024 + 5 * DAY);
  });

  test('a percentage late fee is worked out on what is outstanding', () => {
    const terms = schedule({ lateFeeType: 'percent', lateFeeValue: 10 });

    assert.equal(computeLateFee(1_000_000, terms, 5), 100_000);
  });

  test('a flat late fee is charged once however long the rent is late', () => {
    const terms = schedule({ lateFeeType: 'flat', lateFeeValue: 50_000 });

    assert.equal(computeLateFee(1_000_000, terms, 1), 50_000);
    assert.equal(computeLateFee(1_000_000, terms, 30), 50_000);
  });

  test('no late fee is charged when the schedule has none', () => {
    assert.equal(computeLateFee(1_000_000, schedule(), 30), 0);
  });

  test('no late fee is charged while the rent is not yet late', () => {
    const terms = schedule({ lateFeeType: 'percent', lateFeeValue: 10 });

    assert.equal(computeLateFee(1_000_000, terms, 0), 0);
  });
});

describe('invoice status', () => {
  const base = {
    amount: 1_500_000,
    dueDate: JAN_2024,
    gracePeriodDays: 0,
    now: JAN_2024,
  };

  test('an unpaid invoice that is not due yet is issued', () => {
    assert.equal(deriveInvoiceStatus({ ...base, amountPaid: 0 }), 'issued');
  });

  test('an unpaid invoice past its due date is overdue', () => {
    assert.equal(deriveInvoiceStatus({ ...base, amountPaid: 0, now: JAN_2024 + DAY }), 'overdue');
  });

  test('a partly paid invoice is part-paid, however late it is', () => {
    assert.equal(
      deriveInvoiceStatus({ ...base, amountPaid: 500_000, now: JAN_2024 + 30 * DAY }),
      'part-paid',
    );
  });

  test('a settled invoice is paid', () => {
    assert.equal(deriveInvoiceStatus({ ...base, amountPaid: 1_500_000 }), 'paid');
  });

  test('a voided invoice stays void', () => {
    assert.equal(deriveInvoiceStatus({ ...base, amountPaid: 1_500_000, voided: true }), 'void');
  });

  test('the grace period keeps an invoice out of overdue', () => {
    assert.equal(
      deriveInvoiceStatus({ ...base, gracePeriodDays: 7, amountPaid: 0, now: JAN_2024 + 3 * DAY }),
      'issued',
    );
  });
});

describe('applying a payment', () => {
  test('a part payment leaves the rest owing', () => {
    const result = applyPaymentToInvoice({ amount: 1_500_000, amountPaid: 0 }, 500_000);

    assert.equal(result.amountPaid, 500_000);
    assert.equal(result.balance, 1_000_000);
    assert.equal(result.status, 'part-paid');
    assert.equal(result.settled, false);
  });

  test('a full payment settles the invoice', () => {
    const result = applyPaymentToInvoice({ amount: 1_500_000, amountPaid: 500_000 }, 1_000_000);

    assert.equal(result.balance, 0);
    assert.equal(result.status, 'paid');
    assert.equal(result.settled, true);
  });

  test('an overpayment never drives the balance below zero', () => {
    const result = applyPaymentToInvoice({ amount: 1_500_000, amountPaid: 0 }, 2_000_000);

    assert.equal(result.balance, 0);
    assert.equal(result.amountPaid, 2_000_000);
  });
});

describe('arrears', () => {
  const terms = schedule({ dueDayOfMonth: 1 });

  /** A completed payment against a period. */
  function paid(key: string, amount: number): RentPayment {
    return { amount, periodKey: key, status: 'completed', kind: 'rent' };
  }

  test('an unpaid lease owes every period', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    const summary = computeArrears(periods, [], terms, JAN_2024);

    assert.equal(summary.totalOutstanding, 3_000_000);
    assert.equal(summary.periodsInArrears, 0);
    assert.equal(summary.oldestUnpaidPeriod, '2024-01');
  });

  test('rent that is late is arrears, and rent that is not yet late is not', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    // 1 February: January's rent is a month late. February's rent falls due
    // on the first and so is not late yet.
    const summary = computeArrears(periods, [], terms, FEB_2024);

    assert.equal(summary.periodsInArrears, 1);
    assert.equal(summary.totalArrears, 1_500_000);
    assert.equal(summary.totalOutstanding, 3_000_000);
  });

  test('a completed payment settles the period it names', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    const summary = computeArrears(periods, [paid('2024-01', 1_500_000)], terms, FEB_2024);

    assert.equal(summary.totalOutstanding, 1_500_000);
    assert.equal(summary.totalArrears, 0);
  });

  test('a pending payment does not settle anything', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    const summary = computeArrears(
      periods,
      [{ amount: 1_500_000, periodKey: '2024-01', status: 'pending', kind: 'rent' }],
      terms,
      FEB_2024,
    );

    assert.equal(summary.totalOutstanding, 3_000_000);
    assert.equal(summary.periodsInArrears, 1);
  });

  test('a reversed payment does not settle anything', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    const summary = computeArrears(
      periods,
      [{ amount: 1_500_000, periodKey: '2024-01', status: 'reversed', kind: 'rent' }],
      terms,
      FEB_2024 + DAY,
    );

    assert.equal(summary.totalOutstanding, 3_000_000);
  });

  test('a deposit does not reduce the rent owed', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    const summary = computeArrears(
      periods,
      [{ amount: 3_000_000, periodKey: '2024-01', status: 'completed', kind: 'deposit' }],
      terms,
      FEB_2024 + DAY,
    );

    assert.equal(summary.totalOutstanding, 3_000_000);
  });

  test('the oldest unpaid period is reported', () => {
    const periods = buildRentPeriods(JAN_2024, MAR_2024, 1_500_000, 'monthly');
    const summary = computeArrears(periods, [paid('2024-01', 1_500_000)], terms, FEB_2024 + DAY);

    assert.equal(summary.oldestUnpaidPeriod, '2024-02');
  });

  test('the late fee is counted once, and is part of what is owed', () => {
    const withFee = schedule({ dueDayOfMonth: 1, lateFeeType: 'percent', lateFeeValue: 10 });
    const periods = buildRentPeriods(JAN_2024, FEB_2024, 1_500_000, 'monthly');
    const summary = computeArrears(periods, [], withFee, FEB_2024 + DAY);

    // January's rent is 1,500,000 and the fee is 10% of it.
    assert.equal(summary.totalLateFees, 150_000);
    assert.equal(summary.totalArrears, 1_650_000);
  });

  test('a period that has been invoiced is billed on the invoice figure', () => {
    const periods = buildRentPeriods(JAN_2024, FEB_2024, 1_500_000, 'monthly');
    const summary = computeArrears(periods, [], terms, JAN_2024, [
      {
        periodKey: '2024-01',
        amount: 1_650_000,
        amountPaid: 0,
        lateFee: 150_000,
        dueDate: JAN_2024,
        status: 'overdue',
        invoiceId: 'invoice-1',
      },
    ]);

    // The invoice already carries the fee, so it is not added a second time.
    assert.equal(summary.totalOutstanding, 1_650_000);
    assert.equal(summary.totalLateFees, 150_000);
    assert.equal(summary.lines[0]?.invoiceId, 'invoice-1');
  });

  test('a payment against an invoice settles the period the invoice bills', () => {
    const periods = buildRentPeriods(JAN_2024, FEB_2024, 1_500_000, 'monthly');
    const summary = computeArrears(
      periods,
      [{ amount: 1_500_000, invoiceId: 'invoice-1', status: 'completed', kind: 'rent' }],
      terms,
      JAN_2024,
      [
        {
          periodKey: '2024-01',
          amount: 1_500_000,
          amountPaid: 0,
          dueDate: JAN_2024,
          status: 'issued',
          invoiceId: 'invoice-1',
        },
      ],
    );

    assert.equal(summary.totalOutstanding, 0);
  });
});

describe('lease expiry', () => {
  test('a lease with time to run is active', () => {
    assert.equal(leaseExpiryStatus(JAN_2024 + 90 * DAY, JAN_2024), 'active');
  });

  test('a lease inside the renewal window is expiring', () => {
    assert.equal(leaseExpiryStatus(JAN_2024 + 30 * DAY, JAN_2024), 'expiring');
  });

  test('a lease that has run out has expired', () => {
    assert.equal(leaseExpiryStatus(JAN_2024 - DAY, JAN_2024), 'expired');
  });

  test('the renewal window can be widened', () => {
    // A lease thirty days from its end is inside a seven day window? No — it
    // is well outside one, so it is still active.
    assert.equal(leaseExpiryStatus(JAN_2024 + 30 * DAY, JAN_2024, 7), 'active');
  });
});

describe('renewal', () => {
  test('the rent is escalated and the term runs on from the old lease', () => {
    const terms = renewalTerms({
      currentRent: 1_000_000,
      escalationPercent: 10,
      currentEndDate: JAN_2024,
      termMonths: 12,
    });

    assert.equal(terms.rent, 1_100_000);
    assert.equal(terms.startDate, JAN_2024);
    assert.equal(terms.endDate, Date.UTC(2025, 0, 1));
  });

  test('a lease with no escalation renews at the same rent', () => {
    const terms = renewalTerms({
      currentRent: 1_000_000,
      escalationPercent: 0,
      currentEndDate: JAN_2024,
    });

    assert.equal(terms.rent, 1_000_000);
  });
});

describe('deposits', () => {
  const held = {
    amount: 3_000_000,
    amountHeld: 3_000_000,
    amountDeducted: 0,
    amountRefunded: 0,
    status: 'held' as const,
  };

  test('a deposit with nothing kept is returned in full', () => {
    const result = settleDeposit(held, []);

    assert.equal(result.amountRefunded, 3_000_000);
    assert.equal(result.status, 'refunded');
  });

  test('money kept for damage comes off the refund', () => {
    const result = settleDeposit(held, [{ reason: 'Broken window', amount: 500_000 }]);

    assert.equal(result.amountDeducted, 500_000);
    assert.equal(result.amountRefunded, 2_500_000);
    assert.equal(result.status, 'part-refunded');
  });

  test('the deductions and the refund cannot exceed the deposit held', () => {
    const result = settleDeposit(held, [{ reason: 'Damage', amount: 2_500_000 }], 1_000_000);

    assert.equal(result.amountDeducted + result.amountRefunded, 3_000_000);
    // Money was kept, so the deposit was not returned in full.
    assert.equal(result.status, 'part-refunded');
  });

  test('a deposit that is owed is not refunded', () => {
    const result = settleDeposit({ ...held, amountHeld: 0, status: 'owed' }, []);

    assert.equal(result.amountRefunded, 0);
    assert.equal(result.status, 'owed');
  });
});

describe('the landlord’s share', () => {
  test('the agency takes its fee first, then the owner takes their share', () => {
    const result = landlordShareOfPayment({
      grossAmount: 1_000_000,
      managementFeePercent: 5,
      ownerSharePercent: 100,
    });

    assert.equal(result.managementFee, 50_000);
    assert.equal(result.landlordAmount, 950_000);
    assert.equal(result.ownerAmount, 950_000);
  });

  test('a co-owned property splits what is left between the owners', () => {
    const result = landlordShareOfPayment({
      grossAmount: 1_000_000,
      managementFeePercent: 5,
      ownerSharePercent: 50,
    });

    // The fee is charged once, on the whole rent.
    assert.equal(result.managementFee, 50_000);
    assert.equal(result.ownerAmount, 475_000);
  });

  test('a landlord whose property costs more than it earns is left with a loss', () => {
    const result = computeNetIncome({
      grossIncome: 500_000,
      expenses: 700_000,
      managementFee: 50_000,
    });

    assert.equal(result.netIncome, -250_000);
  });
});

describe('reminders', () => {
  /** A lease that starts on the fifteenth and is due on the fifteenth. */
  const midMonth = schedule({ dueDayOfMonth: 15 });
  const periods = buildRentPeriods(
    Date.UTC(2024, 0, 15),
    Date.UTC(2024, 1, 15),
    1_500_000,
    'monthly',
  );

  test('rent that is not yet due is not chased', () => {
    const reminders = planReminders(periods, [], midMonth, Date.UTC(2024, 0, 5), { leadDays: 3 });

    assert.equal(reminders.length, 0);
  });

  test('rent that is about to fall due is reminded about before it does', () => {
    const reminders = planReminders(periods, [], midMonth, Date.UTC(2024, 0, 12), { leadDays: 3 });

    assert.equal(reminders.length, 1);
    assert.equal(reminders[0]?.kind, 'due-soon');
    assert.equal(reminders[0]?.periodKey, '2024-01');
  });

  test('rent that has been paid is not chased', () => {
    const reminders = planReminders(
      periods,
      [{ amount: 1_500_000, periodKey: '2024-01', status: 'completed', kind: 'rent' }],
      midMonth,
      Date.UTC(2024, 0, 24),
    );

    assert.equal(reminders.length, 0);
  });

  test('overdue rent is chased, and escalating once it is a week late', () => {
    const overdue = planReminders(periods, [], midMonth, Date.UTC(2024, 0, 17));
    assert.equal(overdue[0]?.kind, 'overdue');
    assert.equal(overdue[0]?.daysLate, 2);

    const escalating = planReminders(periods, [], midMonth, Date.UTC(2024, 0, 24));
    assert.equal(escalating[0]?.kind, 'escalation');
    assert.equal(escalating[0]?.daysLate, 9);
  });
});
