import Decimal from 'decimal.js';
import type {
  BOQAssumptions,
  BOQComputedLineItem,
  BOQComputedSummary,
  BOQLineItem,
  BOQScenarioResult,
} from '../types/domain';

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

function toDec(value: number | string | undefined | null): Decimal {
  if (value === undefined || value === null || Number.isNaN(Number(value))) {
    return new Decimal(0);
  }
  const d = new Decimal(value);
  return d.isNegative() ? new Decimal(0) : d;
}

function pctMultiplier(pct: number): Decimal {
  return toDec(pct).div(100);
}

export function computeBOQSummary(
  items: BOQLineItem[],
  assumptions: BOQAssumptions
): BOQComputedSummary {
  let totalMaterial = new Decimal(0);
  let totalLabour = new Decimal(0);
  let totalEquipment = new Decimal(0);
  let totalTransport = new Decimal(0);
  let totalDirect = new Decimal(0);

  const overheadRate = pctMultiplier(assumptions.overheadPct);
  const contingencyRate = pctMultiplier(assumptions.contingencyPct);
  const profitRate = pctMultiplier(assumptions.profitMarginPct);
  const vatRate = pctMultiplier(assumptions.vatPct);
  const aitRate = pctMultiplier(assumptions.aitPct);

  const overheadAndContingencyFactor = new Decimal(1)
    .plus(overheadRate)
    .plus(contingencyRate);
  const markupFactor = overheadAndContingencyFactor
    .times(new Decimal(1).plus(profitRate))
    .times(new Decimal(1).plus(vatRate).plus(aitRate));

  const computedLines: BOQComputedLineItem[] = items.map((item) => {
    const qty = toDec(item.quantity);
    const mat = toDec(item.materialUnitCost);
    const lab = toDec(item.labourUnitCost);
    const eqp = toDec(item.equipmentUnitCost);
    const trn = toDec(item.transportUnitCost);

    const directUnit = mat.plus(lab).plus(eqp).plus(trn);
    const directLine = directUnit.times(qty);

    totalMaterial = totalMaterial.plus(mat.times(qty));
    totalLabour = totalLabour.plus(lab.times(qty));
    totalEquipment = totalEquipment.plus(eqp.times(qty));
    totalTransport = totalTransport.plus(trn.times(qty));
    totalDirect = totalDirect.plus(directLine);

    const quotedUnit = directUnit.times(markupFactor);
    const quotedLine = quotedUnit.times(qty);

    return {
      ...item,
      directUnitCost: directUnit.toFixed(2),
      directTotalCost: directLine.toFixed(2),
      quotedUnitRate: quotedUnit.toFixed(2),
      quotedLineTotal: quotedLine.toFixed(2),
    };
  });

  const overheadAmount = totalDirect.times(overheadRate);
  const contingencyAmount = totalDirect.times(contingencyRate);
  const baseCostWithOverhead = totalDirect.plus(overheadAmount).plus(contingencyAmount);
  const profitAmount = baseCostWithOverhead.times(profitRate);
  const netBidBeforeTaxes = baseCostWithOverhead.plus(profitAmount);
  const vatAmount = netBidBeforeTaxes.times(vatRate);
  const aitAmount = netBidBeforeTaxes.times(aitRate);
  const finalQuotedBidPrice = netBidBeforeTaxes.plus(vatAmount).plus(aitAmount);

  const grossMarginPct = finalQuotedBidPrice.isZero()
    ? new Decimal(0)
    : profitAmount.div(finalQuotedBidPrice).times(100);

  const scenarioDefs = [
    {
      name: 'Competitive (Low Margin)',
      profitMarginPct: Decimal.max(new Decimal(2), toDec(assumptions.profitMarginPct).minus(4)),
      overheadPct: Decimal.max(new Decimal(2), toDec(assumptions.overheadPct).minus(1.5)),
      contingencyPct: Decimal.max(new Decimal(1), toDec(assumptions.contingencyPct).minus(1)),
    },
    {
      name: 'Baseline (Configured)',
      profitMarginPct: toDec(assumptions.profitMarginPct),
      overheadPct: toDec(assumptions.overheadPct),
      contingencyPct: toDec(assumptions.contingencyPct),
    },
    {
      name: 'Conservative (Risk-Buffered)',
      profitMarginPct: toDec(assumptions.profitMarginPct).plus(5),
      overheadPct: toDec(assumptions.overheadPct).plus(2),
      contingencyPct: toDec(assumptions.contingencyPct).plus(3),
    },
  ];

  const scenarios: BOQScenarioResult[] = scenarioDefs.map((sc) => {
    const scBase = totalDirect.times(
      new Decimal(1).plus(sc.overheadPct.div(100)).plus(sc.contingencyPct.div(100))
    );
    const scProfit = scBase.times(sc.profitMarginPct.div(100));
    const scNet = scBase.plus(scProfit);
    const scTaxes = scNet.times(vatRate.plus(aitRate));
    const scTotal = scNet.plus(scTaxes);
    const scMarginOnBid = scTotal.isZero() ? new Decimal(0) : scProfit.div(scTotal).times(100);

    return {
      name: sc.name,
      profitMarginPct: sc.profitMarginPct.toFixed(2),
      overheadPct: sc.overheadPct.toFixed(2),
      contingencyPct: sc.contingencyPct.toFixed(2),
      quotedBidTotal: scTotal.toFixed(2),
      netProfitAmount: scProfit.toFixed(2),
      effectiveMarginOnBidPct: scMarginOnBid.toFixed(2),
    };
  });

  const formulas = [
    'Direct Unit Cost = Material + Labour + Equipment + Transport',
    'Base Cost = Direct Cost × (1 + Overhead% + Contingency%)',
    'Net Bid (Ex-Tax) = Base Cost × (1 + Profit Margin%)',
    'Final Quoted Bid = Net Bid × (1 + VAT% + AIT%)',
    'Effective Margin on Bid = Profit Amount ÷ Final Quoted Bid × 100',
  ];

  return {
    currency: assumptions.currency,
    totalMaterialCost: totalMaterial.toFixed(2),
    totalLabourCost: totalLabour.toFixed(2),
    totalEquipmentCost: totalEquipment.toFixed(2),
    totalTransportCost: totalTransport.toFixed(2),
    totalDirectCost: totalDirect.toFixed(2),
    overheadAmount: overheadAmount.toFixed(2),
    contingencyAmount: contingencyAmount.toFixed(2),
    baseCostWithOverhead: baseCostWithOverhead.toFixed(2),
    profitAmount: profitAmount.toFixed(2),
    netBidBeforeTaxes: netBidBeforeTaxes.toFixed(2),
    vatAmount: vatAmount.toFixed(2),
    aitAmount: aitAmount.toFixed(2),
    finalQuotedBidPrice: finalQuotedBidPrice.toFixed(2),
    grossMarginPct: grossMarginPct.toFixed(2),
    lines: computedLines,
    scenarios,
    formulas,
  };
}
