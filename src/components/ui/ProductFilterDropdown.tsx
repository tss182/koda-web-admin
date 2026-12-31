import { useEffect, useMemo, useRef, useState } from "react";
import { LuCheck, LuChevronDown } from "react-icons/lu";
import { adminApi } from "../../lib/api";

export interface ProductFilterOption {
  id?: string;
  code: string;
  name: string;
}

let cachedProducts: ProductFilterOption[] | null = null;
let inflightLoad: Promise<ProductFilterOption[]> | null = null;

export function invalidateProductFilterCache(): void {
  cachedProducts = null;
}

export function formatProductName(code: string | undefined, products: ProductFilterOption[]): string {
  const raw = (code || "api").trim().toLowerCase();
  const normalized =
    raw === "koda-db" || raw === "koda_db" ? "db"
    : raw === "koda-term" || raw === "koda_term" ? "term"
    : raw === "koda-api" || raw === "koda_api" ? "api"
    : raw;
  const match = products.find(
    (p) =>
      (p.id && p.id.toLowerCase() === raw) ||
      p.code.toLowerCase() === normalized ||
      p.code.toLowerCase() === raw,
  );
  if (match) return match.name;
  return normalized ? normalized.toUpperCase() : "API";
}

export function useProducts(): ProductFilterOption[] {
  const [products, setProducts] = useState<ProductFilterOption[]>(() => cachedProducts ?? []);
  useEffect(() => {
    let active = true;
    void loadProductOptions().then((opts) => {
      if (active) setProducts(opts);
    });
    return () => {
      active = false;
    };
  }, []);
  return products;
}

function loadProductOptions(force = false): Promise<ProductFilterOption[]> {
  if (!force && cachedProducts) return Promise.resolve(cachedProducts);
  if (!inflightLoad) {
    inflightLoad = adminApi
      .listProducts()
      .then((rows) => {
        const mapped = Array.isArray(rows)
          ? rows.map((r) => ({ id: r.id, code: r.code, name: r.name }))
          : [];
        cachedProducts = mapped;
        return mapped;
      })
      .catch(() => [])
      .finally(() => {
        inflightLoad = null;
      });
  }
  return inflightLoad;
}

interface Props {
  selected: string[];
  onChange: (next: string[]) => void;
  options?: ProductFilterOption[];
  placeholder?: string;
}

export function ProductFilterDropdown({
  selected,
  onChange,
  options,
  placeholder = "All Products",
}: Props) {
  const [open, setOpen] = useState(false);
  const [loadedOptions, setLoadedOptions] = useState<ProductFilterOption[]>(
    () => cachedProducts ?? [],
  );
  const [loading, setLoading] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (options) return;
    let active = true;
    setLoading(true);
    void loadProductOptions()
      .then((opts) => {
        if (active) setLoadedOptions(opts);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [options]);

  useEffect(() => {
    if (!open || options || cachedProducts) return;
    let active = true;
    setLoading(true);
    void loadProductOptions(true)
      .then((opts) => {
        if (active) setLoadedOptions(opts);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, options]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const items = options ?? loadedOptions;
  const allCodes = useMemo(() => items.map((i) => i.code), [items]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);
  const allChecked = items.length > 0 && items.every((i) => selectedSet.has(i.code));

  const label = useMemo(() => {
    if (selected.length === 0 || allChecked) return placeholder;
    if (selected.length === 1) {
      const match = items.find((i) => i.code === selected[0]);
      return match ? match.name : selected[0];
    }
    return `${selected.length} Products`;
  }, [selected, allChecked, items, placeholder]);

  const toggleCode = (code: string) => {
    if (selectedSet.has(code)) {
      onChange(selected.filter((c) => c !== code));
    } else {
      onChange([...selected, code]);
    }
  };

  const toggleAll = () => {
    if (allChecked) onChange([]);
    else onChange(allCodes);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 focus-visible:border-primary focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/25 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
      >
        <span className="truncate">{label}</span>
        {selected.length > 0 && !allChecked && (
          <span className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-primary px-1 text-nano font-semibold text-white">
            {selected.length}
          </span>
        )}
        <LuChevronDown
          className={`h-3.5 w-3.5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-1.5 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-3 py-2 dark:border-slate-800 dark:bg-slate-950/60">
            <button
              type="button"
              onClick={toggleAll}
              className="text-xs font-semibold text-primary hover:text-blue-700 dark:hover:text-blue-400"
            >
              {allChecked ? "Uncheck All" : "Check All"}
            </button>
            <span className="text-micro text-slate-500 dark:text-slate-400">
              {allChecked || selected.length === 0
                ? "All"
                : `${selected.length}/${items.length}`}
            </span>
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {loading && items.length === 0 ? (
              <div className="px-2.5 py-3 text-center text-xs text-slate-400">Loading products...</div>
            ) : items.length === 0 ? (
              <div className="px-2.5 py-3 text-center text-xs text-slate-400">No products found</div>
            ) : (
              items.map((item) => {
                const checked = selectedSet.has(item.code);
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => toggleCode(item.code)}
                    className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition ${
                      checked ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300" : "text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                        checked
                          ? "border-primary bg-primary text-white"
                          : "border-slate-300 bg-white dark:border-slate-600 dark:bg-slate-900"
                      }`}
                    >
                      {checked && <LuCheck className="h-3 w-3" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
                    <span className="font-mono text-nano uppercase text-slate-400">{item.code}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
