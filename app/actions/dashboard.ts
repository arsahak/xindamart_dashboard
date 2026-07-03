"use server";

import { auth } from "@/auth";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

// Helper function to get auth headers
async function getAuthHeaders() {
  const session = await auth();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session?.accessToken}`,
  };
}

export interface DashboardKPI {
  current: number;
  previous: number;
  change: number;
  trend: "up" | "down" | "neutral";
}

export interface CustomerOverview {
  firstTime: number;
  firstTimeChange: number;
  return: number;
  returnChange: number;
}

export interface DashboardOverviewData {
  // Today's metrics
  todaysSales?: number;
  todaysSalesReturn?: number;
  todaysPurchase?: number;
  todaysPurchaseReturn?: number;
  todaysOrderCount?: number;
  
  // Overall metrics with trends
  totalSales: DashboardKPI;
  totalSalesReturn: DashboardKPI;
  totalPurchase: DashboardKPI;
  totalPurchaseReturn: DashboardKPI;
  profit: DashboardKPI;
  invoiceDue: DashboardKPI;
  totalExpenses: DashboardKPI;
  totalPaymentReturns: DashboardKPI;
  overallInformation: {
    suppliers: number;
    customers: number;
    orders: number;
    lowStockItems: number;
  };
  customerOverview: CustomerOverview;
  recentSales: Array<{
    id: string;
    saleNo: string;
    total: number;
    customer: string;
    cashier: string;
    createdAt: string;
  }>;
  topProducts: Array<{
    id: string;
    name: string;
    quantity: number;
    revenue: number;
  }>;
  lowStockProducts: Array<{
    id: string;
    productName: string;
    currentStock: number;
    minStock: number;
  }>;
  dateRange: {
    from: string;
    to: string;
  };
}

const DEFAULT_KPI: DashboardKPI = {
  current: 0,
  previous: 0,
  change: 0,
  trend: "neutral",
};

function normalizeKpi(value: unknown): DashboardKPI {
  if (!value || typeof value !== "object") return { ...DEFAULT_KPI };
  const v = value as Record<string, unknown>;
  return {
    current: typeof v.current === "number" ? v.current : 0,
    previous: typeof v.previous === "number" ? v.previous : 0,
    change: typeof v.change === "number" ? v.change : 0,
    trend: v.trend === "up" || v.trend === "down" ? v.trend : "neutral",
  };
}

/**
 * The backend doesn't always populate every field (e.g. a brand-new store
 * with no sales yet), but the rest of the dashboard assumes every KPI is
 * present. Normalize the raw response here, once, so nothing downstream
 * has to guard against missing data — it just renders the safe defaults.
 */
function normalizeOverview(raw: unknown): DashboardOverviewData {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const overall = (r.overallInformation && typeof r.overallInformation === "object"
    ? r.overallInformation
    : {}) as Record<string, unknown>;
  const customer = (r.customerOverview && typeof r.customerOverview === "object"
    ? r.customerOverview
    : {}) as Record<string, unknown>;
  const dateRange = (r.dateRange && typeof r.dateRange === "object"
    ? r.dateRange
    : {}) as Record<string, unknown>;

  return {
    todaysSales: typeof r.todaysSales === "number" ? r.todaysSales : 0,
    todaysSalesReturn: typeof r.todaysSalesReturn === "number" ? r.todaysSalesReturn : 0,
    todaysPurchase: typeof r.todaysPurchase === "number" ? r.todaysPurchase : 0,
    todaysPurchaseReturn:
      typeof r.todaysPurchaseReturn === "number" ? r.todaysPurchaseReturn : 0,
    todaysOrderCount: typeof r.todaysOrderCount === "number" ? r.todaysOrderCount : 0,

    totalSales: normalizeKpi(r.totalSales),
    totalSalesReturn: normalizeKpi(r.totalSalesReturn),
    totalPurchase: normalizeKpi(r.totalPurchase),
    totalPurchaseReturn: normalizeKpi(r.totalPurchaseReturn),
    profit: normalizeKpi(r.profit),
    invoiceDue: normalizeKpi(r.invoiceDue),
    totalExpenses: normalizeKpi(r.totalExpenses),
    totalPaymentReturns: normalizeKpi(r.totalPaymentReturns),

    overallInformation: {
      suppliers: typeof overall.suppliers === "number" ? overall.suppliers : 0,
      customers: typeof overall.customers === "number" ? overall.customers : 0,
      orders: typeof overall.orders === "number" ? overall.orders : 0,
      lowStockItems: typeof overall.lowStockItems === "number" ? overall.lowStockItems : 0,
    },
    customerOverview: {
      firstTime: typeof customer.firstTime === "number" ? customer.firstTime : 0,
      firstTimeChange: typeof customer.firstTimeChange === "number" ? customer.firstTimeChange : 0,
      return: typeof customer.return === "number" ? customer.return : 0,
      returnChange: typeof customer.returnChange === "number" ? customer.returnChange : 0,
    },
    recentSales: Array.isArray(r.recentSales)
      ? (r.recentSales as DashboardOverviewData["recentSales"])
      : [],
    topProducts: Array.isArray(r.topProducts)
      ? (r.topProducts as DashboardOverviewData["topProducts"])
      : [],
    lowStockProducts: Array.isArray(r.lowStockProducts)
      ? (r.lowStockProducts as DashboardOverviewData["lowStockProducts"])
      : [],
    dateRange: {
      from: typeof dateRange.from === "string" ? dateRange.from : new Date().toISOString(),
      to: typeof dateRange.to === "string" ? dateRange.to : new Date().toISOString(),
    },
  };
}

type DashboardOverviewResult =
  | { success: true; data: DashboardOverviewData }
  | { success: false; error: string };

/**
 * GET /api/dashboard/overview - Get dashboard overview data
 */
export async function getDashboardOverview(params?: {
  storeId?: string;
  from?: string;
  to?: string;
}): Promise<DashboardOverviewResult> {
  try {
    const headers = await getAuthHeaders();
    const queryParams = new URLSearchParams();
    if (params?.storeId) queryParams.append("storeId", params.storeId);
    if (params?.from) queryParams.append("from", params.from);
    if (params?.to) queryParams.append("to", params.to);

    const url = `${API_URL}/api/dashboard/overview${
      queryParams.toString() ? `?${queryParams}` : ""
    }`;

    const response = await fetch(url, {
      headers,
      cache: "no-store",
      next: {
        revalidate: 0,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      return {
        success: false,
        error: error.message || "Failed to fetch dashboard data",
      };
    }

    const raw = await response.json();
    return { success: true, data: normalizeOverview(raw) };
  } catch (error) {
    console.error("Get dashboard overview error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}

export interface DashboardStatsData {
  salesAndPurchaseByDay: Array<{
    date: string;
    sales: number;
    purchases: number;
    salesCount: number;
    purchaseCount: number;
  }>;
  salesByPaymentMethod: Array<{
    _id: string;
    total: number;
    count: number;
  }>;
  customerOverviewByDay: Array<{
    date: string;
    newCustomers: number;
    returningCustomers: number;
  }>;
}

/**
 * GET /api/dashboard/stats - Get detailed dashboard statistics for charts
 */
export async function getDashboardStats(params?: {
  storeId?: string;
  from?: string;
  to?: string;
}) {
  try {
    const headers = await getAuthHeaders();
    const queryParams = new URLSearchParams();
    if (params?.storeId) queryParams.append("storeId", params.storeId);
    if (params?.from) queryParams.append("from", params.from);
    if (params?.to) queryParams.append("to", params.to);

    const url = `${API_URL}/api/dashboard/stats${
      queryParams.toString() ? `?${queryParams}` : ""
    }`;

    const response = await fetch(url, {
      headers,
      cache: "no-store",
      next: {
        revalidate: 0,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      return {
        success: false,
        error: error.message || "Failed to fetch dashboard stats",
      };
    }

    const data = await response.json();
    return { success: true, data };
  } catch (error) {
    console.error("Get dashboard stats error:", error);
    return { success: false, error: "An unexpected error occurred" };
  }
}
