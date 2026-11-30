import { Decimal, dec, roundMoney } from '@erp/accounting-engine';

const DAY = 86_400_000;
/** Salaries are prorated on a fixed 30-day month. */
export const DAYS_IN_PAY_MONTH = 30;

export interface OpenAdvance {
  id: string;
  remaining: string;
  monthly: string;
}

export interface PayInput {
  baseSalary: string;
  allowance: string;
  absentDays: number;
  advances: OpenAdvance[];
}

export interface PayResult {
  absenceDeduction: Decimal;
  advanceDeduction: Decimal;
  socialInsurance: Decimal;
  /** Employer contribution — a company expense, never deducted from the employee's net pay. */
  employerSocialInsurance: Decimal;
  incomeTax: Decimal;
  /** Salary cost for the month: base + allowance - absence. */
  expense: Decimal;
  net: Decimal;
  repayments: { id: string; amount: string }[];
}

/** Days of unpaid leave inside the month, plus recorded absences. (ON_LEAVE days are never ABSENT, so nothing is counted twice.) */
export function absentDaysOf(
  absentRecords: number,
  unpaidLeaves: { fromDate: Date; toDate: Date }[],
  monthStart: Date,
  monthEnd: Date,
): number {
  let days = absentRecords;
  for (const l of unpaidLeaves) {
    const from = Math.max(l.fromDate.getTime(), monthStart.getTime());
    const to = Math.min(l.toDate.getTime(), monthEnd.getTime());
    if (to >= from) days += Math.round((to - from) / DAY) + 1;
  }
  return days;
}

const SI_CAP = new Decimal('10900'); // max insurable monthly wage (Egypt)
const SI_RATE = new Decimal('0.11'); // employee share
const SI_EMPLOYER_RATE = new Decimal('0.1875'); // employer share (Egypt)

/** Employer's monthly social-insurance contribution on the insurable wage. */
export function employerSocialInsurance(baseSalary: string): Decimal {
  return roundMoney(Decimal.min(dec(baseSalary), SI_CAP).times(SI_EMPLOYER_RATE));
}

export interface EndOfServiceInput {
  hireDate: Date;
  terminationDate: Date;
  /** Last monthly salary used as the gratuity base (base + allowance). */
  lastMonthlySalary: string;
}

export interface EndOfServiceResult {
  completedYears: number;
  partialDays: number;
  amount: Decimal;
}

/**
 * Egyptian end-of-service gratuity: one month of the last salary per completed year,
 * prorated for the remaining days of service (365-day year).
 */
export function endOfServiceGratuity(i: EndOfServiceInput): EndOfServiceResult {
  if (i.terminationDate < i.hireDate) throw new Error('Termination date must be after hire date');
  const years = i.terminationDate.getUTCFullYear() - i.hireDate.getUTCFullYear();
  let anniversary = new Date(Date.UTC(i.hireDate.getUTCFullYear() + years, i.hireDate.getUTCMonth(), i.hireDate.getUTCDate()));
  let completedYears = years;
  if (anniversary > i.terminationDate) {
    completedYears -= 1;
    anniversary = new Date(Date.UTC(i.hireDate.getUTCFullYear() + completedYears, i.hireDate.getUTCMonth(), i.hireDate.getUTCDate()));
  }
  const partialDays = Math.max(0, Math.round((i.terminationDate.getTime() - anniversary.getTime()) / DAY));
  const months = new Decimal(completedYears).plus(new Decimal(partialDays).div(365));
  return {
    completedYears,
    partialDays,
    amount: roundMoney(dec(i.lastMonthlySalary).times(months)),
  };
}

/** Annual Egyptian income tax (progressive brackets) converted to a monthly amount. */
function egyptianIncomeTaxMonthly(grossMonthly: Decimal): Decimal {
  const annual = grossMonthly.times(12);
  // Annual personal exemption under the current Egyptian salary-tax rules.
  const exemption = new Decimal('20000');
  let taxable = annual.minus(exemption);
  if (taxable.lte(0)) return new Decimal(0);
  // Bracket widths (not cumulative upper bounds): 0-40k, 40-55k, 55-70k,
  // 70-200k, 200-400k, 400k-1.2m; amounts above 1.2m use 27.5%.
  const brackets: Array<[Decimal, Decimal]> = [
    [new Decimal('40000'), new Decimal('0')],
    [new Decimal('15000'), new Decimal('0.10')],
    [new Decimal('15000'), new Decimal('0.15')],
    [new Decimal('130000'), new Decimal('0.20')],
    [new Decimal('200000'), new Decimal('0.225')],
    [new Decimal('800000'), new Decimal('0.25')],
  ];
  let tax = new Decimal(0);
  let prev = new Decimal(0);
  let remaining = taxable;
  for (const [limit, rate] of brackets) {
    if (remaining.lte(0)) break;
    if (limit.gte(taxable)) {
      const band = remaining;
      tax = tax.plus(band.times(rate));
      remaining = new Decimal(0);
      break;
    }
    const band = limit.minus(prev);
    if (band.gt(remaining)) {
      tax = tax.plus(remaining.times(rate));
      remaining = new Decimal(0);
      break;
    }
    tax = tax.plus(band.times(rate));
    remaining = remaining.minus(band);
    prev = limit;
  }
  if (remaining.gt(0)) tax = tax.plus(remaining.times(new Decimal('0.275')));
  return roundMoney(tax.div(12));
}

export function computePayLine(i: PayInput): PayResult {
  const base = dec(i.baseSalary);
  const gross = base.plus(i.allowance);
  const absence = Decimal.min(base, roundMoney(base.div(DAYS_IN_PAY_MONTH).times(i.absentDays)));
  const expense = gross.minus(absence);

  // Egyptian social insurance (employee share), capped at the insurable wage.
  const siBase = Decimal.min(base, SI_CAP);
  const socialInsurance = roundMoney(siBase.times(SI_RATE));
  const employerSi = employerSocialInsurance(base.toString());

  // Income tax on the (absence-adjusted) gross, annualised.
  const incomeTax = egyptianIncomeTaxMonthly(expense);

  // Advances are recovered oldest first, never beyond what is left and never taking the net below zero.
  let room = expense.minus(socialInsurance).minus(incomeTax);
  if (room.lt(0)) room = new Decimal(0);
  const repayments: { id: string; amount: string }[] = [];
  let advanceDeduction = new Decimal(0);
  for (const a of i.advances) {
    if (room.lte(0)) break;
    const take = Decimal.min(dec(a.monthly), dec(a.remaining), room);
    if (take.lte(0)) continue;
    repayments.push({ id: a.id, amount: take.toFixed(2) });
    advanceDeduction = advanceDeduction.plus(take);
    room = room.minus(take);
  }
  const net = expense.minus(socialInsurance).minus(incomeTax).minus(advanceDeduction);
  return { absenceDeduction: absence, advanceDeduction, socialInsurance, employerSocialInsurance: employerSi, incomeTax, expense, net, repayments };
}