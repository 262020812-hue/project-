import React, { useEffect, useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { Calculator, Download, Plus, Save, Search, Trash2, Upload } from 'lucide-react';
import { apiFetch, downloadAuthorizedFile, uploadFileWithProgress } from '../api/client';
import { computeBOQSummary } from '../core/boqEngine';
import {
  AlertBanner,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  MetricCard,
  PageHeader,
  SectionHeader,
  Select,
  Skeleton,
  Tooltip as InfoTooltip,
  useToast,
} from './ui';
import type { BOQAssumptions, BOQLineItem, Tender } from '../types/domain';

interface BOQCalculatorViewProps {
  tender: Tender;
}

export const BOQCalculatorView: React.FC<BOQCalculatorViewProps> = ({ tender }) => {
  const { pushToast } = useToast();
  const [items, setItems] = useState<BOQLineItem[]>([]);
  const [assumptions, setAssumptions] = useState<BOQAssumptions>({
    currency: 'BDT',
    overheadPct: 6.5,
    contingencyPct: 3.0,
    vatPct: 7.5,
    aitPct: 5.0,
    profitMarginPct: 10.0,
  });
  const [itemSearch, setItemSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<{ assumptions: BOQAssumptions; items: BOQLineItem[] }>(`/api/tenders/${tender.id}/boq`)
      .then((res) => {
        if (!active) return;
        setAssumptions(res.assumptions);
        setItems(res.items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tender.id]);

  // Deterministic Decimal.js calculation live on client + verified server-side on save
  const summary = useMemo(() => computeBOQSummary(items, assumptions), [items, assumptions]);

  const filteredLines = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    if (!q) return summary.lines;
    return summary.lines.filter(
      (line) =>
        line.itemNo.toLowerCase().includes(q) ||
        line.description.toLowerCase().includes(q) ||
        line.unit.toLowerCase().includes(q)
    );
  }, [summary.lines, itemSearch]);

  const costChartData = [
    { name: 'Material', amount: Number(summary.totalMaterialCost) },
    { name: 'Labour', amount: Number(summary.totalLabourCost) },
    { name: 'Equipment', amount: Number(summary.totalEquipmentCost) },
    { name: 'Transport', amount: Number(summary.totalTransportCost) },
    {
      name: 'Overhead+Cont.',
      amount: Number(summary.overheadAmount) + Number(summary.contingencyAmount),
    },
    { name: 'Profit', amount: Number(summary.profitAmount) },
  ];

  const handleAddRow = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `boq_${Date.now()}`,
        itemNo: `${prev.length + 1}.01`,
        description: 'New BOQ Line Item',
        unit: 'sqm',
        quantity: 100,
        materialUnitCost: 500,
        labourUnitCost: 100,
        equipmentUnitCost: 50,
        transportUnitCost: 25,
        supplierQuoteRef: '',
      },
    ]);
  };

  const updateRow = (id: string, field: keyof BOQLineItem, val: string | number) => {
    setItems((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: val } : row))
    );
  };

  const removeRow = (id: string) => {
    setItems((prev) => prev.filter((r) => r.id !== id));
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/api/tenders/${tender.id}/boq`, {
        method: 'PUT',
        body: JSON.stringify({ items, assumptions }),
      });
      pushToast({
        tone: 'success',
        title: 'BOQ Model Saved',
        description: `Persisted ${items.length} line items and Decimal.js margin scenarios.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save BOQ model';
      setError(msg);
      pushToast({ tone: 'error', title: 'Save Failed', description: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleImportSpreadsheet = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await uploadFileWithProgress<{
        assumptions: BOQAssumptions;
        items: BOQLineItem[];
        importedCount: number;
      }>(`/api/tenders/${tender.id}/boq/import`, fd);
      setAssumptions(res.assumptions);
      setItems(res.items);
      pushToast({
        tone: 'success',
        title: 'BOQ Schedule Imported',
        description: `Loaded ${res.importedCount} line items from "${file.name}".`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to import BOQ spreadsheet';
      setError(msg);
      pushToast({ tone: 'error', title: 'Import Failed', description: msg });
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`${tender.tenderRef} · Zero-Float Decimal.js Arithmetic`}
        title="BOQ & Financial Costing Engine"
        description="Upload Excel (.xlsx/.xls) or CSV schedules, edit unit rates inline, and compare deterministic VAT, AIT, and margin scenarios."
        actions={
          <>
            <label className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[#0B192C]/15 bg-white text-xs font-semibold rounded-lg hover:bg-[#FAF9F6] cursor-pointer whitespace-nowrap shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <span>{importing ? 'Importing...' : 'Import BOQ (.xlsx/.csv)'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportSpreadsheet}
                disabled={importing}
                className="sr-only"
              />
            </label>
            <Button
              variant="secondary"
              size="md"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() =>
                downloadAuthorizedFile(
                  `/api/tenders/${tender.id}/boq/export?format=csv`,
                  `BOQ_${tender.id}.csv`
                )
              }
            >
              Export CSV
            </Button>
            <Button
              variant="secondary"
              size="md"
              leftIcon={<Download className="w-3.5 h-3.5" />}
              onClick={() =>
                downloadAuthorizedFile(
                  `/api/tenders/${tender.id}/boq/export?format=xlsx`,
                  `BOQ_${tender.id}.xlsx`
                )
              }
            >
              Export Excel
            </Button>
            <Button
              variant="accent"
              size="md"
              loading={saving}
              leftIcon={<Save className="w-3.5 h-3.5" />}
              onClick={handleSave}
            >
              {saving ? 'Saving...' : 'Save BOQ Model'}
            </Button>
          </>
        }
      />

      {error && <AlertBanner variant="error">{error}</AlertBanner>}

      {/* Executive Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Direct Cost"
          value={`${summary.currency} ${Number(summary.totalDirectCost).toLocaleString()}`}
          helper={`${items.length} schedule line item(s)`}
        />
        <MetricCard
          label="Overhead + Contingency"
          value={`${summary.currency} ${(
            Number(summary.overheadAmount) + Number(summary.contingencyAmount)
          ).toLocaleString()}`}
          helper={`${assumptions.overheadPct}% OH + ${assumptions.contingencyPct}% Cont.`}
        />
        <MetricCard
          label="Estimated Net Profit"
          value={`${summary.currency} ${Number(summary.profitAmount).toLocaleString()}`}
          tone="success"
          helper={`Effective gross margin: ${summary.grossMarginPct}%`}
        />
        <MetricCard
          label="Final Quoted Bid (Incl. VAT/AIT)"
          value={`${summary.currency} ${Number(summary.finalQuotedBidPrice).toLocaleString()}`}
          tone="navy"
          helper={`VAT ${assumptions.vatPct}% · AIT ${assumptions.aitPct}%`}
          icon={<Calculator className="w-4 h-4" />}
        />
      </div>

      {/* Assumptions & Cost Breakdown Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 space-y-4">
          <SectionHeader
            title="Financial Assumptions & Taxes"
            subtitle="Live recalculation across all BOQ line items"
            actions={
              <InfoTooltip
                label="VAT, AIT, and Decimal.js Arithmetic Rules"
                content="Calculated deterministically with Decimal.js to prevent IEEE-754 float drift. Overhead & Contingency apply to direct costs; Profit applies on subtotal; VAT and AIT apply to the pre-tax bid total."
              />
            }
          />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Overhead %" htmlFor="boq-oh">
              <Input
                id="boq-oh"
                compact
                mono
                type="number"
                step="0.5"
                value={assumptions.overheadPct}
                onChange={(e) =>
                  setAssumptions((a) => ({ ...a, overheadPct: Number(e.target.value) }))
                }
              />
            </Field>
            <Field label="Contingency %" htmlFor="boq-cont">
              <Input
                id="boq-cont"
                compact
                mono
                type="number"
                step="0.5"
                value={assumptions.contingencyPct}
                onChange={(e) =>
                  setAssumptions((a) => ({ ...a, contingencyPct: Number(e.target.value) }))
                }
              />
            </Field>
            <Field label="VAT %" htmlFor="boq-vat">
              <Input
                id="boq-vat"
                compact
                mono
                type="number"
                step="0.5"
                value={assumptions.vatPct}
                onChange={(e) =>
                  setAssumptions((a) => ({ ...a, vatPct: Number(e.target.value) }))
                }
              />
            </Field>
            <Field label="AIT (Income Tax) %" htmlFor="boq-ait">
              <Input
                id="boq-ait"
                compact
                mono
                type="number"
                step="0.5"
                value={assumptions.aitPct}
                onChange={(e) =>
                  setAssumptions((a) => ({ ...a, aitPct: Number(e.target.value) }))
                }
              />
            </Field>
            <Field label="Target Profit Markup %" htmlFor="boq-profit">
              <Input
                id="boq-profit"
                compact
                mono
                type="number"
                step="0.5"
                value={assumptions.profitMarginPct}
                onChange={(e) =>
                  setAssumptions((a) => ({ ...a, profitMarginPct: Number(e.target.value) }))
                }
              />
            </Field>
            <Field label="Currency" htmlFor="boq-curr">
              <Select
                id="boq-curr"
                compact
                value={assumptions.currency}
                onChange={(e) =>
                  setAssumptions((a) => ({
                    ...a,
                    currency: e.target.value === 'USD' ? 'USD' : 'BDT',
                  }))
                }
              >
                <option value="BDT">BDT (৳)</option>
                <option value="USD">USD ($)</option>
              </Select>
            </Field>
          </div>

          <div className="pt-3 border-t border-[#0B192C]/10 text-xs text-[#0B192C]/65 space-y-1">
            <p className="font-semibold text-[#0B192C]">Transparent Formulas:</p>
            {summary.formulas.map((f) => (
              <p key={f} className="font-mono text-[11px] leading-relaxed">
                {f}
              </p>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-7 space-y-4">
          <SectionHeader
            title="Cost Structure Breakdown"
            subtitle="Proportional split across direct cost heads, overhead, and target profit"
          />
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height={248}>
              <BarChart data={costChartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis
                  width={54}
                  tick={{ fontSize: 11, fill: '#334155' }}
                  tickFormatter={(v) => {
                    const num = Number(v ?? 0);
                    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(0)}M`;
                    if (num >= 1_000) return `${(num / 1_000).toFixed(0)}k`;
                    return String(num);
                  }}
                />
                <Tooltip
                  formatter={(v) => `${summary.currency} ${Number(v ?? 0).toLocaleString()}`}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px' }}
                />
                <Bar
                  dataKey="amount"
                  fill="#D95D16"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Spreadsheet-Style BOQ Line Item Editor */}
      <Card padded={false} className="overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[#0B192C]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#0B192C]">
              Item-Wise BOQ & Supplier Cost Schedule ({items.length} items)
            </h2>
            <p className="text-xs text-[#0B192C]/60">
              Edit quantities and unit cost heads directly inside grid cells
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="w-full sm:w-56">
              <Input
                compact
                type="search"
                aria-label="Filter BOQ line items"
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                placeholder="Filter item or description..."
                leftIcon={<Search className="w-3.5 h-3.5" />}
              />
            </div>
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={handleAddRow}
            >
              Add Line Item
            </Button>
          </div>
        </div>

        {items.length === 0 ? (
          <EmptyState
            icon={<Calculator className="w-5 h-5" />}
            title="No BOQ line items yet"
            description="Import an Excel/CSV schedule or add your first line item to calculate deterministic bid pricing."
            action={
              <Button variant="accent" size="sm" onClick={handleAddRow}>
                Add First Line Item
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#FAF9F6] border-b border-[#0B192C]/12 text-[11px] uppercase tracking-wider text-[#0B192C]/60 font-semibold">
                  <th className="py-3 px-3">Item</th>
                  <th className="py-3 px-3 min-w-[220px]">Description</th>
                  <th className="py-3 px-3">Unit</th>
                  <th className="py-3 px-3 text-right">Qty</th>
                  <th className="py-3 px-3 text-right">Mat/u</th>
                  <th className="py-3 px-3 text-right">Lab/u</th>
                  <th className="py-3 px-3 text-right">Eqp/Other</th>
                  <th className="py-3 px-3 text-right">Trn/u</th>
                  <th className="py-3 px-3 text-right">Quoted Total</th>
                  <th className="py-3 px-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#0B192C]/10">
                {filteredLines.map((line) => (
                  <tr key={line.id} className="hover:bg-[#FAF9F6]/70 transition-colors">
                    <td className="py-2 px-3">
                      <input
                        aria-label={`Item number for ${line.description}`}
                        value={line.itemNo}
                        onChange={(e) => updateRow(line.id, 'itemNo', e.target.value)}
                        className="w-16 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md font-mono focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        aria-label={`Description for item ${line.itemNo}`}
                        value={line.description}
                        onChange={(e) => updateRow(line.id, 'description', e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#0B192C]/15 rounded-md focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3">
                      <input
                        aria-label={`Unit for item ${line.itemNo}`}
                        value={line.unit}
                        onChange={(e) => updateRow(line.id, 'unit', e.target.value)}
                        className="w-16 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Quantity for item ${line.itemNo}`}
                        value={line.quantity}
                        onChange={(e) => updateRow(line.id, 'quantity', Number(e.target.value))}
                        className="w-20 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md text-right font-mono tabular-nums focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Material cost for item ${line.itemNo}`}
                        value={line.materialUnitCost}
                        onChange={(e) =>
                          updateRow(line.id, 'materialUnitCost', Number(e.target.value))
                        }
                        className="w-24 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md text-right font-mono tabular-nums focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Labour cost for item ${line.itemNo}`}
                        value={line.labourUnitCost}
                        onChange={(e) =>
                          updateRow(line.id, 'labourUnitCost', Number(e.target.value))
                        }
                        className="w-20 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md text-right font-mono tabular-nums focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Equipment cost for item ${line.itemNo}`}
                        value={line.equipmentUnitCost}
                        onChange={(e) =>
                          updateRow(line.id, 'equipmentUnitCost', Number(e.target.value))
                        }
                        className="w-20 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md text-right font-mono tabular-nums focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3 text-right">
                      <input
                        type="number"
                        min={0}
                        aria-label={`Transport cost for item ${line.itemNo}`}
                        value={line.transportUnitCost}
                        onChange={(e) =>
                          updateRow(line.id, 'transportUnitCost', Number(e.target.value))
                        }
                        className="w-20 px-2 py-1.5 bg-white border border-[#0B192C]/15 rounded-md text-right font-mono tabular-nums focus:outline-none focus:border-[#D95D16]"
                      />
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums text-[#0B192C] whitespace-nowrap">
                      {Number(line.quotedLineTotal).toLocaleString()}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(line.id)}
                        aria-label={`Remove item ${line.itemNo}`}
                        className="p-1.5 rounded-md text-[#0B192C]/45 hover:text-[#B91C1C] hover:bg-[#B91C1C]/8 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-[#FAF9F6] border-t border-[#0B192C]/15 text-xs font-semibold text-[#0B192C]">
                  <td colSpan={8} className="py-3 px-4 text-right">
                    Final Quoted Bid Price (Incl. Overhead, Contingency, Profit, VAT & AIT):
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-bold text-[#D95D16] tabular-nums whitespace-nowrap">
                    {summary.currency} {Number(summary.finalQuotedBidPrice).toLocaleString()}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </Card>

      {/* Scenario Comparison */}
      <Card padded={false} className="overflow-hidden">
        <div className="p-4 sm:px-5 border-b border-[#0B192C]/10">
          <h2 className="font-display text-base font-bold text-[#0B192C]">
            Scenario Sensitivity Comparison
          </h2>
          <p className="text-xs text-[#0B192C]/60 mt-0.5">
            Compare competitive bidding vs. conservative risk-adjusted margin targets
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#0B192C]/10 text-[11px] uppercase tracking-wider font-semibold text-[#0B192C]/60">
                <th className="py-3 px-4">Scenario</th>
                <th className="py-3 px-4 text-right">Overhead %</th>
                <th className="py-3 px-4 text-right">Contingency %</th>
                <th className="py-3 px-4 text-right">Markup %</th>
                <th className="py-3 px-4 text-right">Net Profit</th>
                <th className="py-3 px-4 text-right">Quoted Bid Total</th>
                <th className="py-3 px-4 text-right">Effective Margin %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0B192C]/10">
              {summary.scenarios.map((sc) => (
                <tr key={sc.name} className="hover:bg-[#FAF9F6]/60">
                  <td className="py-3 px-4 font-semibold text-[#0B192C]">{sc.name}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{sc.overheadPct}%</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {sc.contingencyPct}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {sc.profitMarginPct}%
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-[#15803D]">
                    {summary.currency} {Number(sc.netProfitAmount).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums">
                    {summary.currency} {Number(sc.quotedBidTotal).toLocaleString()}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">
                    {sc.effectiveMarginOnBidPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};
