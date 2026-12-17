import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CreditCard,
  FolderPlus,
  Loader2,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useI18n } from "../context/I18nContext";
import { adminApi, ApiError } from "../lib/api";
import type { AdminPaymentMethodItem, PaymentGroup, SavePaymentMethodConfigItem } from "../types/admin";

const UNGROUPED_KEY = "__other__";

export function PaymentsPage() {
  const { t } = useI18n();
  const [methods, setMethods] = useState<AdminPaymentMethodItem[]>([]);
  const [groups, setGroups] = useState<PaymentGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Add group state
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Edit group name state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState("");

  // Batch min payment input per group
  const [batchMinByGroup, setBatchMinByGroup] = useState<Record<string, string>>({});

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSavedMsg(null);
    try {
      const [items, grpList] = await Promise.all([
        adminApi.listPayments(),
        adminApi.listPaymentGroups(),
      ]);
      setMethods(items ?? []);
      setGroups(grpList ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load payment methods");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newGroupName.trim();
    if (!name) return;
    setCreatingGroup(true);
    setError(null);
    setSavedMsg(null);
    try {
      const created = await adminApi.createPaymentGroup(name, groups.length + 1);
      setGroups((prev) => [...prev, created]);
      setNewGroupName("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create payment group");
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleRenameGroup = async (group: PaymentGroup) => {
    const name = editingGroupName.trim();
    if (!name) return;
    setBusyGroupId(group.id);
    setError(null);
    try {
      const updated = await adminApi.updatePaymentGroup(group.id, name, group.sort_order);
      setGroups((prev) => prev.map((g) => (g.id === group.id ? updated : g)));
      setMethods((prev) =>
        prev.map((m) => (m.group_id === group.id ? { ...m, group_name: updated.name } : m)),
      );
      setEditingGroupId(null);
      setEditingGroupName("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to rename payment group");
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    setBusyGroupId(groupId);
    setError(null);
    setSavedMsg(null);
    try {
      await adminApi.deletePaymentGroup(groupId);
      setGroups((prev) => prev.filter((g) => g.id !== groupId));
      setMethods((prev) =>
        prev.map((m) =>
          m.group_id === groupId ? { ...m, group_id: null, group_name: "" } : m,
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete payment group");
    } finally {
      setBusyGroupId(null);
    }
  };

  const moveGroup = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= groups.length) return;
    const reordered = [...groups];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIndex, 0, moved);
    const withSort = reordered.map((g, idx) => ({ ...g, sort_order: idx + 1 }));
    setGroups(withSort);
    setError(null);
    try {
      const updated = await adminApi.reorderPaymentGroups(withSort.map((g) => g.id));
      setGroups(updated);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to reorder payment groups");
    }
  };

  const toggleActive = (code: string) => {
    setSavedMsg(null);
    setMethods((prev) =>
      prev.map((m) => (m.payment_method === code ? { ...m, is_active: !m.is_active } : m)),
    );
  };

  const toggleGroupActive = (groupKey: string, allSelected: boolean) => {
    setSavedMsg(null);
    setMethods((prev) =>
      prev.map((m) => {
        const mKey = m.group_id || UNGROUPED_KEY;
        if (mKey !== groupKey) return m;
        return { ...m, is_active: !allSelected };
      }),
    );
  };

  const updateMethodMinAmount = (code: string, rawVal: string) => {
    setSavedMsg(null);
    const parsed = Math.max(0, parseInt(rawVal || "0", 10) || 0);
    setMethods((prev) =>
      prev.map((m) => (m.payment_method === code ? { ...m, min_amount: parsed } : m)),
    );
  };

  const assignMethodGroup = (code: string, groupId: string) => {
    setSavedMsg(null);
    const targetGroupId = groupId === UNGROUPED_KEY ? null : groupId;
    const targetGroup = groups.find((g) => g.id === targetGroupId);

    setMethods((prev) => {
      const maxSortInTarget = prev
        .filter((m) => (m.group_id || null) === targetGroupId)
        .reduce((max, m) => Math.max(max, m.sort_order || 0), 0);

      return prev.map((m) =>
        m.payment_method === code
          ? {
              ...m,
              group_id: targetGroupId,
              group_name: targetGroup?.name ?? "",
              sort_order: maxSortInTarget + 1,
            }
          : m,
      );
    });
  };

  const applyBatchMinToGroup = (groupKey: string) => {
    const rawVal = batchMinByGroup[groupKey] ?? "";
    const parsed = Math.max(0, parseInt(rawVal || "0", 10) || 0);
    setSavedMsg(null);
    setMethods((prev) =>
      prev.map((m) => {
        const mKey = m.group_id || UNGROUPED_KEY;
        if (mKey !== groupKey) return m;
        return { ...m, min_amount: parsed };
      }),
    );
  };

  const moveMethodInGroup = (groupKey: string, code: string, direction: -1 | 1) => {
    setSavedMsg(null);
    const groupItems = methods
      .filter((m) => (m.group_id || UNGROUPED_KEY) === groupKey)
      .sort((a, b) => a.sort_order - b.sort_order || a.payment_name.localeCompare(b.payment_name));

    const idx = groupItems.findIndex((m) => m.payment_method === code);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= groupItems.length) return;

    const reordered = [...groupItems];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const newOrderByCode = new Map<string, number>();
    reordered.forEach((m, i) => newOrderByCode.set(m.payment_method, i + 1));

    setMethods((prev) =>
      prev.map((m) => {
        const nextOrder = newOrderByCode.get(m.payment_method);
        return nextOrder !== undefined ? { ...m, sort_order: nextOrder } : m;
      }),
    );
  };

  const sections = useMemo(() => {
    const byGroup = new Map<string, AdminPaymentMethodItem[]>();
    for (const m of methods) {
      const key = m.group_id && groups.some((g) => g.id === m.group_id) ? m.group_id : UNGROUPED_KEY;
      const list = byGroup.get(key) ?? [];
      list.push(m);
      byGroup.set(key, list);
    }

    const sortItems = (list: AdminPaymentMethodItem[]) =>
      [...list].sort((a, b) => a.sort_order - b.sort_order || a.payment_name.localeCompare(b.payment_name));

    const result: Array<{
      key: string;
      group: PaymentGroup | null;
      title: string;
      items: AdminPaymentMethodItem[];
    }> = groups.map((g) => ({
      key: g.id,
      group: g,
      title: g.name,
      items: sortItems(byGroup.get(g.id) ?? []),
    }));

    const ungrouped = sortItems(byGroup.get(UNGROUPED_KEY) ?? []);
    result.push({
      key: UNGROUPED_KEY,
      group: null,
      title: "Other (Ungrouped)",
      items: ungrouped,
    });

    return result;
  }, [methods, groups]);

  const activeCount = useMemo(() => methods.filter((m) => m.is_active).length, [methods]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      // Normalize sort_order within each section before saving
      const payload: SavePaymentMethodConfigItem[] = [];
      for (const sec of sections) {
        sec.items.forEach((m, idx) => {
          payload.push({
            code: m.payment_method,
            provider: m.provider || "duitku",
            name: m.payment_name,
            is_enabled: m.is_active,
            min_amount: Math.max(0, m.min_amount || 0),
            sort_order: idx + 1,
            group_id: sec.group ? sec.group.id : null,
          });
        });
      }
      const updated = await adminApi.savePaymentConfigs(payload);
      setMethods(updated ?? []);
      setSavedMsg(t("payments.saved"));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save payment configs");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t("payments.title")}</h1>
          <p className="mt-1 text-sm text-slate-500">{t("payments.subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadPayments()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </button>
          <button
            type="button"
            disabled={saving || loading || methods.length === 0}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {t("payments.saveActive", { count: activeCount })}
          </button>
        </div>
      </div>

      {/* Create Group Bar */}
      <form
        onSubmit={(e) => void handleCreateGroup(e)}
        className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-2">
          <FolderPlus className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            value={newGroupName}
            onChange={(e) => setNewGroupName(e.target.value)}
            placeholder="New payment group name (e.g. QRIS, Virtual Account, E-Wallet)..."
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={creatingGroup || !newGroupName.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {creatingGroup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FolderPlus className="h-3.5 w-3.5" />}
          Add Group
        </button>
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {savedMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {savedMsg}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
        </div>
      ) : methods.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <CreditCard className="mb-3 h-8 w-8 text-slate-300" />
          <p className="text-sm font-medium text-slate-700">No payment methods returned</p>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map((section) => {
            const activeInGroup = section.items.filter((m) => m.is_active).length;
            const allSelected = section.items.length > 0 && activeInGroup === section.items.length;
            const groupIdx = section.group ? groups.findIndex((g) => g.id === section.group?.id) : -1;
            const isEditing = section.group && editingGroupId === section.group.id;

            return (
              <section
                key={section.key}
                className="space-y-4 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 sm:p-5"
              >
                {/* Section Header */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    {section.group && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={groupIdx <= 0}
                          onClick={() => void moveGroup(groupIdx, -1)}
                          title="Move group up"
                          className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={groupIdx < 0 || groupIdx >= groups.length - 1}
                          onClick={() => void moveGroup(groupIdx, 1)}
                          title="Move group down"
                          className="rounded border border-slate-200 bg-white p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {isEditing && section.group ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={editingGroupName}
                          onChange={(e) => setEditingGroupName(e.target.value)}
                          className="rounded-lg border border-blue-400 bg-white px-2.5 py-1 text-sm font-semibold text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={busyGroupId === section.group.id}
                          onClick={() => void handleRenameGroup(section.group!)}
                          className="rounded-lg bg-blue-600 p-1.5 text-white hover:bg-blue-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGroupId(null);
                            setEditingGroupName("");
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-slate-900">{section.title}</h2>
                        {section.group && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupId(section.group!.id);
                                setEditingGroupName(section.group!.name);
                              }}
                              title="Rename group"
                              className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyGroupId === section.group.id}
                              onClick={() => void handleDeleteGroup(section.group!.id)}
                              title="Delete group"
                              className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                      {activeInGroup}/{section.items.length} active
                    </span>
                  </div>

                  {/* Batch Min Payment + Select All */}
                  <div className="flex flex-wrap items-center gap-2">
                    {section.items.length > 0 && (
                      <>
                        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1">
                          <span className="text-[11px] font-medium text-slate-500">Batch Min (Rp):</span>
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            placeholder="0"
                            value={batchMinByGroup[section.key] ?? ""}
                            onChange={(e) =>
                              setBatchMinByGroup((prev) => ({
                                ...prev,
                                [section.key]: e.target.value,
                              }))
                            }
                            className="w-24 rounded border border-slate-200 px-2 py-0.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => applyBatchMinToGroup(section.key)}
                            className="rounded bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-slate-700"
                          >
                            Apply
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleGroupActive(section.key, allSelected)}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        >
                          {allSelected ? "Unselect all" : "Select all"}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Payment Method Cards */}
                {section.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-4 text-center text-xs text-slate-400">
                    No payment methods in this group yet. Assign one using the group selector on any payment card.
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {section.items.map((m, idx) => {
                      const active = m.is_active;
                      return (
                        <div
                          key={m.payment_method}
                          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 transition ${
                            active
                              ? "border-blue-500 bg-white ring-1 ring-blue-500/20"
                              : "border-slate-200 bg-white/80"
                          }`}
                        >
                          {/* Top Row: Logo, Name, Active Toggle */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-3">
                              {m.payment_image ? (
                                <img
                                  src={m.payment_image}
                                  alt={m.payment_name}
                                  className="h-8 w-12 shrink-0 rounded border border-slate-100 bg-white object-contain p-1"
                                />
                              ) : (
                                <div className="flex h-8 w-12 shrink-0 items-center justify-center rounded bg-slate-100 text-xs font-medium text-slate-500">
                                  {m.payment_method}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-sm font-medium text-slate-900">
                                  {m.payment_name}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {m.provider ? <span className="uppercase font-medium text-slate-600">{m.provider}</span> : null}
                                  {m.provider ? " · " : ""}
                                  {m.payment_method} · Fee Rp {Number(m.total_fee || 0).toLocaleString("id-ID")}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleActive(m.payment_method)}
                              title={active ? "Disable payment method" : "Enable payment method"}
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition ${
                                active
                                  ? "border-blue-600 bg-blue-600 text-white"
                                  : "border-slate-300 bg-white text-transparent hover:border-slate-400"
                              }`}
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* Controls Row: Group Selector, Individual Min Amount, Sort Order */}
                          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5">
                            <div>
                              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                                Group
                              </label>
                              <select
                                value={section.group ? section.group.id : UNGROUPED_KEY}
                                onChange={(e) => assignMethodGroup(m.payment_method, e.target.value)}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 focus:border-blue-500 focus:outline-none"
                              >
                                <option value={UNGROUPED_KEY}>Other (Ungrouped)</option>
                                {groups.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                                Min Payment (Rp)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={1000}
                                value={m.min_amount ?? 0}
                                onChange={(e) => updateMethodMinAmount(m.payment_method, e.target.value)}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                              />
                            </div>
                          </div>

                          {/* Sort within group */}
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>Order #{idx + 1}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveMethodInGroup(section.key, m.payment_method, -1)}
                                title="Move earlier"
                                className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                              >
                                <ArrowLeft className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === section.items.length - 1}
                                onClick={() => moveMethodInGroup(section.key, m.payment_method, 1)}
                                title="Move later"
                                className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                              >
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
