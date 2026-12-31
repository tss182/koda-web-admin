import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  LuCheck,
  LuCreditCard,
  LuFolderPlus,
  LuGripVertical,
  LuLoaderCircle,
  LuPencil,
  LuRefreshCw,
  LuTrash2,
  LuX,
} from "react-icons/lu";
import { useI18n } from "../context/I18nContext";
import { Button, Card, Input, Select } from "../components/ui";
import { adminApi, ApiError } from "../lib/api";
import type { AdminPaymentMethodItem, PaymentGroup, SavePaymentMethodConfigItem } from "../types/admin";

const UNGROUPED_KEY = "__other__";
const AUTO_SAVE_DEBOUNCE_MS = 600;

interface PaymentSection {
  key: string;
  group: PaymentGroup | null;
  title: string;
  items: AdminPaymentMethodItem[];
}

function buildSections(methods: AdminPaymentMethodItem[], groups: PaymentGroup[]): PaymentSection[] {
  const byGroup = new Map<string, AdminPaymentMethodItem[]>();
  for (const m of methods) {
    const key = m.group_id && groups.some((g) => g.id === m.group_id) ? m.group_id : UNGROUPED_KEY;
    const list = byGroup.get(key) ?? [];
    list.push(m);
    byGroup.set(key, list);
  }

  const sortItems = (list: AdminPaymentMethodItem[]) =>
    [...list].sort((a, b) => a.sort_order - b.sort_order || a.payment_name.localeCompare(b.payment_name));

  const result: PaymentSection[] = groups.map((g) => ({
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
}

function buildConfigPayload(
  methods: AdminPaymentMethodItem[],
  groups: PaymentGroup[],
): SavePaymentMethodConfigItem[] {
  const payload: SavePaymentMethodConfigItem[] = [];
  for (const sec of buildSections(methods, groups)) {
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
  return payload;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

export function PaymentsPage() {
  const { t } = useI18n();
  const [methods, setMethods] = useState<AdminPaymentMethodItem[]>([]);
  const [groups, setGroups] = useState<PaymentGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [busyGroupId, setBusyGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Refs for race-free auto-save
  const methodsRef = useRef<AdminPaymentMethodItem[]>([]);
  const groupsRef = useRef<PaymentGroup[]>([]);
  const debounceTimerRef = useRef<number | null>(null);
  const saveVersionRef = useRef(0);
  const savedVersionRef = useRef(0);
  const inFlightRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, []);

  const flushSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    if (inFlightRef.current) return;
    if (methodsRef.current.length === 0) return;
    if (saveVersionRef.current <= savedVersionRef.current) return;

    inFlightRef.current = true;
    if (mountedRef.current) {
      setSaveStatus("saving");
      setError(null);
    }

    try {
      while (saveVersionRef.current > savedVersionRef.current) {
        const targetVersion = saveVersionRef.current;
        const payload = buildConfigPayload(methodsRef.current, groupsRef.current);
        await adminApi.savePaymentConfigs(payload);
        savedVersionRef.current = targetVersion;
      }
      if (mountedRef.current) {
        setSaveStatus("saved");
      }
    } catch (err) {
      if (mountedRef.current) {
        setSaveStatus("error");
        setError(err instanceof ApiError ? err.message : "Failed to save payment configs");
      }
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  const scheduleSave = useCallback(
    (immediate: boolean) => {
      saveVersionRef.current += 1;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (immediate) {
        void flushSave();
      } else {
        setSaveStatus((prev) => (prev === "error" ? "idle" : prev));
        debounceTimerRef.current = window.setTimeout(() => {
          debounceTimerRef.current = null;
          void flushSave();
        }, AUTO_SAVE_DEBOUNCE_MS);
      }
    },
    [flushSave],
  );

  const applyMethodsUpdate = useCallback(
    (updater: (prev: AdminPaymentMethodItem[]) => AdminPaymentMethodItem[], immediate: boolean) => {
      const next = updater(methodsRef.current);
      if (next === methodsRef.current) return;
      methodsRef.current = next;
      setMethods(next);
      scheduleSave(immediate);
    },
    [scheduleSave],
  );

  // Add group state
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Edit group name state
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState("");

  // Batch min payment input per group
  const [batchMinByGroup, setBatchMinByGroup] = useState<Record<string, string>>({});

  // Drag and drop state
  const [groupDragHandleId, setGroupDragHandleId] = useState<string | null>(null);
  const [draggedGroupId, setDraggedGroupId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);
  const [draggedMethodCode, setDraggedMethodCode] = useState<string | null>(null);
  const [dragOverMethodCode, setDragOverMethodCode] = useState<string | null>(null);
  const [dragOverSectionKey, setDragOverSectionKey] = useState<string | null>(null);

  const resetDragState = useCallback(() => {
    setGroupDragHandleId(null);
    setDraggedGroupId(null);
    setDragOverGroupId(null);
    setDraggedMethodCode(null);
    setDragOverMethodCode(null);
    setDragOverSectionKey(null);
  }, []);

  const loadPayments = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    setLoading(true);
    setError(null);
    setSaveStatus("idle");
    try {
      const [items, grpList] = await Promise.all([
        adminApi.listPayments(),
        adminApi.listPaymentGroups(),
      ]);
      const nextItems = items ?? [];
      const nextGroups = grpList ?? [];
      methodsRef.current = nextItems;
      groupsRef.current = nextGroups;
      savedVersionRef.current = saveVersionRef.current;
      setMethods(nextItems);
      setGroups(nextGroups);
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
    try {
      const created = await adminApi.createPaymentGroup(name, groupsRef.current.length + 1);
      const nextGroups = [...groupsRef.current, created];
      groupsRef.current = nextGroups;
      setGroups(nextGroups);
      setNewGroupName("");
      setSaveStatus("saved");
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
      const nextGroups = groupsRef.current.map((g) => (g.id === group.id ? updated : g));
      const nextMethods = methodsRef.current.map((m) =>
        m.group_id === group.id ? { ...m, group_name: updated.name } : m,
      );
      groupsRef.current = nextGroups;
      methodsRef.current = nextMethods;
      setGroups(nextGroups);
      setMethods(nextMethods);
      setEditingGroupId(null);
      setEditingGroupName("");
      setSaveStatus("saved");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to rename payment group");
    } finally {
      setBusyGroupId(null);
    }
  };

  const handleDeleteGroup = async (groupId: string) => {
    setBusyGroupId(groupId);
    setError(null);
    try {
      await adminApi.deletePaymentGroup(groupId);
      const nextGroups = groupsRef.current.filter((g) => g.id !== groupId);
      const nextMethods = methodsRef.current.map((m) =>
        m.group_id === groupId ? { ...m, group_id: null, group_name: "" } : m,
      );
      groupsRef.current = nextGroups;
      methodsRef.current = nextMethods;
      setGroups(nextGroups);
      setMethods(nextMethods);
      setSaveStatus("saved");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete payment group");
    } finally {
      setBusyGroupId(null);
    }
  };

  const reorderGroupsById = async (sourceGroupId: string, targetGroupId: string) => {
    const currentGroups = groupsRef.current;
    const sourceIndex = currentGroups.findIndex((g) => g.id === sourceGroupId);
    const targetIndex = currentGroups.findIndex((g) => g.id === targetGroupId);
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return;
    const reordered = [...currentGroups];
    const [moved] = reordered.splice(sourceIndex, 1);
    reordered.splice(targetIndex, 0, moved);
    const withSort = reordered.map((g, idx) => ({ ...g, sort_order: idx + 1 }));
    groupsRef.current = withSort;
    setGroups(withSort);
    setSaveStatus("saving");
    setError(null);
    try {
      const updated = await adminApi.reorderPaymentGroups(withSort.map((g) => g.id));
      groupsRef.current = updated;
      setGroups(updated);
      setSaveStatus("saved");
    } catch (err) {
      setSaveStatus("error");
      setError(err instanceof ApiError ? err.message : "Failed to reorder payment groups");
    }
  };

  const toggleActive = (code: string) => {
    applyMethodsUpdate(
      (prev) => prev.map((m) => (m.payment_method === code ? { ...m, is_active: !m.is_active } : m)),
      true,
    );
  };

  const toggleGroupActive = (groupKey: string, allSelected: boolean) => {
    applyMethodsUpdate(
      (prev) =>
        prev.map((m) => {
          const mKey = m.group_id || UNGROUPED_KEY;
          if (mKey !== groupKey) return m;
          return { ...m, is_active: !allSelected };
        }),
      true,
    );
  };

  const updateMethodMinAmount = (code: string, rawVal: string) => {
    const parsed = Math.max(0, parseInt(rawVal || "0", 10) || 0);
    applyMethodsUpdate(
      (prev) => prev.map((m) => (m.payment_method === code ? { ...m, min_amount: parsed } : m)),
      false,
    );
  };

  const assignMethodGroup = (code: string, groupId: string) => {
    const targetGroupId = groupId === UNGROUPED_KEY ? null : groupId;
    const targetGroup = groupsRef.current.find((g) => g.id === targetGroupId);

    applyMethodsUpdate((prev) => {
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
    }, true);
  };

  const applyBatchMinToGroup = (groupKey: string) => {
    const rawVal = batchMinByGroup[groupKey] ?? "";
    const parsed = Math.max(0, parseInt(rawVal || "0", 10) || 0);
    applyMethodsUpdate(
      (prev) =>
        prev.map((m) => {
          const mKey = m.group_id || UNGROUPED_KEY;
          if (mKey !== groupKey) return m;
          return { ...m, min_amount: parsed };
        }),
      true,
    );
  };

  const moveMethodToTarget = (
    sourceCode: string,
    targetGroupKey: string,
    targetMethodCode?: string,
  ) => {
    const currentGroups = groupsRef.current;
    const targetGroupId = targetGroupKey === UNGROUPED_KEY ? null : targetGroupKey;
    const targetGroup = currentGroups.find((g) => g.id === targetGroupId);

    applyMethodsUpdate((prev) => {
      const sourceItem = prev.find((m) => m.payment_method === sourceCode);
      if (!sourceItem) return prev;

      const sourceGroupKey =
        sourceItem.group_id && currentGroups.some((g) => g.id === sourceItem.group_id)
          ? sourceItem.group_id
          : UNGROUPED_KEY;

      const sortList = (list: AdminPaymentMethodItem[]) =>
        [...list].sort((a, b) => a.sort_order - b.sort_order || a.payment_name.localeCompare(b.payment_name));

      const currentTargetFull = sortList(
        prev.filter((m) => {
          const mKey =
            m.group_id && currentGroups.some((g) => g.id === m.group_id) ? m.group_id : UNGROUPED_KEY;
          return mKey === targetGroupKey;
        }),
      );

      const sourceIdxInTarget =
        sourceGroupKey === targetGroupKey
          ? currentTargetFull.findIndex((m) => m.payment_method === sourceCode)
          : -1;
      const targetIdxInFull = targetMethodCode
        ? currentTargetFull.findIndex((m) => m.payment_method === targetMethodCode)
        : -1;

      const targetItems = currentTargetFull.filter((m) => m.payment_method !== sourceCode);
      const updatedSource: AdminPaymentMethodItem = {
        ...sourceItem,
        group_id: targetGroupId,
        group_name: targetGroup?.name ?? "",
      };

      if (targetMethodCode) {
        const idxWithoutSource = targetItems.findIndex((m) => m.payment_method === targetMethodCode);
        if (idxWithoutSource >= 0) {
          const insertIdx =
            sourceIdxInTarget >= 0 && targetIdxInFull > sourceIdxInTarget
              ? idxWithoutSource + 1
              : idxWithoutSource;
          targetItems.splice(insertIdx, 0, updatedSource);
        } else {
          targetItems.push(updatedSource);
        }
      } else {
        targetItems.push(updatedSource);
      }

      const newOrderByCode = new Map<string, number>();
      targetItems.forEach((m, i) => newOrderByCode.set(m.payment_method, i + 1));

      return prev.map((m) => {
        if (m.payment_method === sourceCode) {
          return {
            ...updatedSource,
            sort_order: newOrderByCode.get(sourceCode) ?? m.sort_order,
          };
        }
        const nextOrder = newOrderByCode.get(m.payment_method);
        return nextOrder !== undefined ? { ...m, sort_order: nextOrder } : m;
      });
    }, true);
  };

  const sections = useMemo(() => buildSections(methods, groups), [methods, groups]);

  const activeCount = useMemo(() => methods.filter((m) => m.is_active).length, [methods]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">{t("payments.title")}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t("payments.subtitle")}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-400">
            {t("payments.activeCount", { count: activeCount })}
          </span>

          {saveStatus === "saving" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 dark:border-blue-800/60 dark:bg-blue-500/15 dark:text-blue-300">
              <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
              {t("payments.saving")}
            </span>
          )}

          {saveStatus === "saved" && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-500/15 dark:text-emerald-300">
              <LuCheck className="h-3.5 w-3.5" />
              {t("payments.autoSaved")}
            </span>
          )}

          {saveStatus === "error" && (
            <Button
              variant="outline"
              size="xs"
              onClick={() => void flushSave()}
              className="gap-1.5 rounded-full border-rose-200 bg-rose-50 px-2.5 text-rose-700 hover:bg-rose-100 dark:border-rose-800/60 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
            >
              {t("payments.retrySave")}
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadPayments()}
            className="gap-1.5 py-2"
          >
            <LuRefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {t("common.refresh")}
          </Button>
        </div>
      </div>

      {/* Create Group Bar */}
      <Card padded={false} className="p-4">
        <form
          onSubmit={(e) => void handleCreateGroup(e)}
          className="flex flex-col gap-2 sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 items-center gap-2">
            <LuFolderPlus className="h-4 w-4 shrink-0 text-slate-400" />
            <Input
              type="text"
              inputSize="sm"
              value={newGroupName}
              onChange={(e) => setNewGroupName(e.target.value)}
              placeholder="New payment group name (e.g. QRIS, Virtual Account, E-Wallet)..."
              className="border-slate-200 dark:border-slate-700 px-3 text-sm"
            />
          </div>
          <Button
            type="submit"
            size="sm"
            disabled={creatingGroup || !newGroupName.trim()}
            className="gap-1.5 bg-slate-900 px-4 hover:bg-slate-800 dark:bg-primary dark:text-white dark:hover:bg-blue-600"
          >
            {creatingGroup ? <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" /> : <LuFolderPlus className="h-3.5 w-3.5" />}
            Add Group
          </Button>
        </form>
      </Card>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <Card padded={false} className="flex items-center justify-center rounded-xl p-12">
          <LuLoaderCircle className="h-6 w-6 animate-spin text-primary" />
        </Card>
      ) : methods.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <LuCreditCard className="mb-3 h-8 w-8 text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No payment methods returned</p>
        </div>
      ) : (
        <div className="space-y-4">
          {sections.map((section) => {
            const activeInGroup = section.items.filter((m) => m.is_active).length;
            const allSelected = section.items.length > 0 && activeInGroup === section.items.length;
            const isEditing = section.group && editingGroupId === section.group.id;
            const isGroupDragging = Boolean(section.group && draggedGroupId === section.group.id);
            const isGroupDropTarget = Boolean(
              (section.group && dragOverGroupId === section.group.id) ||
                (draggedMethodCode && dragOverSectionKey === section.key && !dragOverMethodCode),
            );

            return (
              <section
                key={section.key}
                draggable={Boolean(section.group && groupDragHandleId === section.group.id)}
                onDragStart={(e) => {
                  if (!section.group || groupDragHandleId !== section.group.id) return;
                  setDraggedGroupId(section.group.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", `group:${section.group.id}`);
                }}
                onDragOver={(e) => {
                  if (draggedGroupId && section.group && draggedGroupId !== section.group.id) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDragOverGroupId(section.group.id);
                  } else if (draggedMethodCode) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    setDragOverSectionKey(section.key);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    if (section.group && dragOverGroupId === section.group.id) {
                      setDragOverGroupId(null);
                    }
                    if (dragOverSectionKey === section.key) {
                      setDragOverSectionKey(null);
                    }
                  }
                }}
                onDrop={(e) => {
                  if (draggedGroupId && section.group && draggedGroupId !== section.group.id) {
                    e.preventDefault();
                    void reorderGroupsById(draggedGroupId, section.group.id);
                    resetDragState();
                  } else if (draggedMethodCode) {
                    e.preventDefault();
                    moveMethodToTarget(draggedMethodCode, section.key);
                    resetDragState();
                  }
                }}
                onDragEnd={resetDragState}
                className={`space-y-2.5 rounded-xl border p-3 transition sm:p-3.5 ${
                  isGroupDragging
                    ? "border-blue-300 bg-slate-50/50 opacity-60 dark:border-blue-700/70 dark:bg-slate-900/40"
                    : isGroupDropTarget
                      ? "border-blue-400 bg-blue-50/30 ring-2 ring-blue-400/40 dark:border-blue-500 dark:bg-blue-500/10 dark:ring-blue-500/40"
                      : "border-slate-200/80 bg-slate-50/50 dark:border-slate-800/80 dark:bg-slate-900/40"
                }`}
              >
                {/* Section Header */}
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    {section.group && (
                      <span
                        onMouseDown={() => setGroupDragHandleId(section.group!.id)}
                        onMouseUp={() => setGroupDragHandleId(null)}
                        title="Drag to reorder group"
                        className="cursor-grab rounded p-1 text-slate-400 hover:bg-white hover:text-slate-600 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200"
                      >
                        <LuGripVertical className="h-4 w-4" />
                      </span>
                    )}

                    {isEditing && section.group ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="text"
                          inputSize="sm"
                          value={editingGroupName}
                          onChange={(e) => setEditingGroupName(e.target.value)}
                          className="w-auto border-blue-400 py-1 text-sm font-semibold"
                        />
                        <button
                          type="button"
                          disabled={busyGroupId === section.group.id}
                          onClick={() => void handleRenameGroup(section.group!)}
                          className="rounded-lg bg-primary p-1.5 text-white hover:bg-blue-700"
                        >
                          <LuCheck className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGroupId(null);
                            setEditingGroupName("");
                          }}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                        >
                          <LuX className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{section.title}</h2>
                        {section.group && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingGroupId(section.group!.id);
                                setEditingGroupName(section.group!.name);
                              }}
                              title="Rename group"
                              className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            >
                              <LuPencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busyGroupId === section.group.id}
                              onClick={() => void handleDeleteGroup(section.group!.id)}
                              title="Delete group"
                              className="rounded p-1 text-slate-400 hover:bg-white hover:text-rose-600 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                            >
                              <LuTrash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    <span className="rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-0.5 text-micro font-medium text-slate-600 dark:text-slate-400">
                      {activeInGroup}/{section.items.length} active
                    </span>
                  </div>

                  {/* Batch Min Payment + Select All */}
                  <div className="flex flex-wrap items-center gap-2">
                    {section.items.length > 0 && (
                      <>
                        <div className="flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1">
                          <span className="text-micro font-medium text-slate-500 dark:text-slate-400">Batch Min (Rp):</span>
                          <Input
                            type="number"
                            inputSize="sm"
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
                            className="w-24 rounded border-slate-200 dark:border-slate-700 px-2 py-0.5"
                          />
                          <Button
                            size="xs"
                            onClick={() => applyBatchMinToGroup(section.key)}
                            className="rounded bg-slate-800 px-2 py-0.5 text-micro hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600"
                          >
                            Apply
                          </Button>
                        </div>

                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => toggleGroupActive(section.key, allSelected)}
                          className="px-2.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                        >
                          {allSelected ? "Unselect all" : "Select all"}
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Payment Method Cards */}
                {section.items.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-white/60 p-4 text-center text-xs text-slate-400 dark:border-slate-700 dark:bg-slate-900/60">
                    No payment methods in this group yet. Assign one using the group selector on any payment card.
                  </div>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
                    {section.items.map((m) => {
                      const active = m.is_active;
                      const isDragging = draggedMethodCode === m.payment_method;
                      const isDropTarget = dragOverMethodCode === m.payment_method;
                      return (
                        <div
                          key={m.payment_method}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            const target = e.target as HTMLElement;
                            if (target.closest("input, select, button")) {
                              e.preventDefault();
                              return;
                            }
                            setDraggedMethodCode(m.payment_method);
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", `method:${m.payment_method}`);
                          }}
                          onDragOver={(e) => {
                            if (!draggedMethodCode || draggedMethodCode === m.payment_method) return;
                            e.preventDefault();
                            e.stopPropagation();
                            e.dataTransfer.dropEffect = "move";
                            setDragOverMethodCode(m.payment_method);
                            setDragOverSectionKey(section.key);
                          }}
                          onDragLeave={(e) => {
                            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                              if (dragOverMethodCode === m.payment_method) {
                                setDragOverMethodCode(null);
                              }
                            }
                          }}
                          onDrop={(e) => {
                            if (!draggedMethodCode) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (draggedMethodCode !== m.payment_method) {
                              moveMethodToTarget(draggedMethodCode, section.key, m.payment_method);
                            }
                            resetDragState();
                          }}
                          onDragEnd={resetDragState}
                          className={`flex cursor-grab select-none flex-col justify-between gap-2 rounded-lg border p-2.5 transition active:cursor-grabbing ${
                            isDragging
                              ? "scale-[0.98] opacity-50"
                              : isDropTarget
                                ? "border-blue-500 bg-blue-50/40 ring-2 ring-blue-500/40 dark:bg-blue-500/10"
                                : active
                                  ? "border-blue-500 bg-white ring-1 ring-blue-500/20 dark:border-blue-500/80 dark:bg-slate-900/95 dark:ring-blue-500/25"
                                  : "border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60"
                          }`}
                        >
                          {/* Top Row: Logo, Name, Active Toggle */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              {m.payment_image ? (
                                <img
                                  src={m.payment_image}
                                  alt={m.payment_name}
                                  draggable={false}
                                  className="h-6 w-9 shrink-0 rounded border border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 object-contain p-0.5 pointer-events-none"
                                />
                              ) : (
                                <div className="flex h-6 w-9 shrink-0 items-center justify-center rounded bg-slate-100 dark:bg-slate-800 text-nano font-medium text-slate-500 dark:text-slate-400">
                                  {m.payment_method}
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="truncate text-xs font-medium leading-tight text-slate-900 dark:text-slate-100">
                                  {m.payment_name}
                                </div>
                                <div className="truncate text-nano leading-tight text-slate-500 dark:text-slate-400">
                                  {m.provider ? <span className="font-medium uppercase text-slate-600 dark:text-slate-400">{m.provider}</span> : null}
                                  {m.provider ? " · " : ""}
                                  {m.payment_method} · Rp {Number(m.total_fee || 0).toLocaleString("id-ID")}
                                </div>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => toggleActive(m.payment_method)}
                              title={active ? "Disable payment method" : "Enable payment method"}
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                                active
                                  ? "border-primary bg-primary text-white"
                                  : "border-slate-300 bg-white text-transparent hover:border-slate-400 dark:border-slate-600 dark:bg-slate-800 dark:hover:border-slate-500"
                              }`}
                            >
                              <LuCheck className="h-3 w-3" />
                            </button>
                          </div>

                          {/* Controls Row: Group Selector, Individual Min Amount, Sort Order */}
                          <div className="grid grid-cols-2 gap-1.5 border-t border-slate-100 dark:border-slate-800 pt-2">
                            <div>
                              <label className="mb-0.5 block text-nano font-medium uppercase tracking-wider text-slate-400">
                                Group
                              </label>
                              <Select
                                selectSize="sm"
                                value={section.group ? section.group.id : UNGROUPED_KEY}
                                onChange={(e) => assignMethodGroup(m.payment_method, e.target.value)}
                                className="w-full rounded-md px-1.5 py-0.5 text-micro"
                              >
                                <option value={UNGROUPED_KEY}>Other (Ungrouped)</option>
                                {groups.map((g) => (
                                  <option key={g.id} value={g.id}>
                                    {g.name}
                                  </option>
                                ))}
                              </Select>
                            </div>

                            <div>
                              <label className="mb-0.5 block text-nano font-medium uppercase tracking-wider text-slate-400">
                                Min (Rp)
                              </label>
                              <Input
                                type="number"
                                inputSize="sm"
                                min={0}
                                step={1000}
                                value={m.min_amount ?? 0}
                                onChange={(e) => updateMethodMinAmount(m.payment_method, e.target.value)}
                                onBlur={() => {
                                  if (saveVersionRef.current > savedVersionRef.current) {
                                    void flushSave();
                                  }
                                }}
                                className="rounded-md border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-micro"
                              />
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
