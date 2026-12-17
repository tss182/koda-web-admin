import { useEffect, useState } from "react";
import { adminApi } from "./api";

let cachedPaymentNameMap: Record<string, string> | null = null;
let inflightRequest: Promise<Record<string, string>> | null = null;

async function fetchPaymentNameMap(): Promise<Record<string, string>> {
  if (cachedPaymentNameMap) {
    return cachedPaymentNameMap;
  }
  if (!inflightRequest) {
    inflightRequest = adminApi
      .listPayments()
      .then((items) => {
        const map: Record<string, string> = {};
        for (const item of items || []) {
          const code = item.payment_method?.trim().toUpperCase();
          const name = item.payment_name?.trim();
          if (code && name) {
            map[code] = name;
          }
        }
        cachedPaymentNameMap = map;
        return map;
      })
      .catch(() => ({}))
      .finally(() => {
        inflightRequest = null;
      });
  }
  return inflightRequest;
}

export function usePaymentMethodNames(): Record<string, string> {
  const [nameMap, setNameMap] = useState<Record<string, string>>(() => cachedPaymentNameMap ?? {});

  useEffect(() => {
    let active = true;
    void fetchPaymentNameMap().then((map) => {
      if (active && Object.keys(map).length > 0) {
        setNameMap(map);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return nameMap;
}

export function getPaymentMethodName(
  code?: string | null,
  nameMap?: Record<string, string>
): string {
  const trimmed = code?.trim();
  if (!trimmed) return "—";
  if (trimmed.toLowerCase() === "manual_confirmation") {
    return "Manual Confirmation";
  }
  return nameMap?.[trimmed.toUpperCase()] || trimmed;
}
