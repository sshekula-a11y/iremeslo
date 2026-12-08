import type { JobStatus } from "@/lib/labels";

/** Zakázka ve formuláři: čísla jako text (tak, jak je uživatel píše), přepočet běží v @iremeslo/core. */
/** extra = vícepráce / dodatečný náklad: není v původní kalkulaci, počítá se jen do skutečnosti (a faktury). */
export interface WorkRow { key: string; description: string; qty: string; qtyActual: string; unit: string; unitPrice: string; extra?: boolean }
export interface MaterialRow {
  key: string; description: string; qty: string; qtyActual: string; unit: string;
  purchasePrice: string; salePrice: string; billable: boolean; extra?: boolean;
}
export interface LaborRow { key: string; employeeId: string; qty: string; qtyActual: string; unit: "hod" | "den"; rate: string; extra?: boolean }
export interface ExpenseRow { key: string; description: string; qty: string; qtyActual: string; unitPrice: string; extra?: boolean }

export interface JobDraft {
  id?: string;
  number?: string;
  title: string;
  status: JobStatus;
  clientId: string;
  newClientName: string;
  newClientPhone: string;
  newClientEmail: string;
  siteAddress: string;
  dateFrom: string;
  dateTo: string;
  vatMode: "standard" | "reverse_charge" | "non_payer";
  vatRate: 0 | 12 | 21;
  discountKind: "" | "percent" | "amount";
  discountValue: string;
  note: string;
  work: WorkRow[];
  materials: MaterialRow[];
  labor: LaborRow[];
  expenses: ExpenseRow[];
}

/** active = false: vyřazený – nabízí se jen v řádcích, kde už je. */
export interface EmployeeOption { id: string; name: string; rateHour: string; rateDay: string; active?: boolean }
export interface ClientOption { id: string; name: string; email?: string }
/** Stroj / auto: v řádku výdaje „Název (km)“, množství = km/hodiny/dny, cena = sazba za jednotku. */
export interface AssetOption { label: string; unit: string; rate: string }
export interface CatalogOption { kind: "work" | "material"; name: string; unit: string; purchasePrice: string; salePrice: string }
