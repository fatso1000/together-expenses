import type { AppData } from "@/lib/types";
import { emptyData } from "@/lib/storage";
import { shiftDateByDays, today } from "@/lib/finance";
import { calculateGst } from "@/lib/finance-business";
import { productId } from "@/lib/products";

/**
 * Generates a realistic New Zealand local café dataset ("Kauri Corner Café")
 * so business owners evaluating the app can immediately experience Sales,
 * Stock Tracking, Low-Stock Alerts, Suppliers, Unpaid Tabs, Till Close, and NZ GST.
 *
 * Connected to:
 * - Invoked by `src/lib/onboarding.ts` (`loadBusinessDemo`) and `src/stores/expenses.ts`.
 * - Uses `emptyData` (`src/lib/storage.ts`), `calculateGst` (`src/lib/finance-business.ts`),
 *   and `productId` (`src/lib/products.ts`).
 */
export function createNzBusinessDemoData(businessName = "Kauri Corner Café"): AppData {
  const now = Date.now();
  const todayIso = today();
  const yesterdayIso = shiftDateByDays(todayIso, -1);
  const twoDaysAgoIso = shiftDateByDays(todayIso, -2);
  const fiveDaysAgoIso = shiftDateByDays(todayIso, -5);
  const nextMonthDue = shiftDateByDays(todayIso, 12);

  const data = emptyData("business");
  data.profile = {
    mode: "business",
    name: businessName,
    regionCode: "NZ",
    baseCurrency: "NZD",
    businessType: "cafe",
    gstRegistered: true,
    gstRatePercent: 15,
    gstInclusive: true,
    gstFilingMonths: 2,
    createdAt: now,
    updatedAt: now,
  };

  data.accountsList = [
    {
      id: "cash-till",
      name: "Cash Till",
      kind: "cash",
      currency: "NZD",
      initialBalance: 30000, // $300 float
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "biz-bank",
      name: "ANZ Business Bank",
      kind: "bank",
      currency: "NZD",
      initialBalance: 480000, // $4,800
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "eftpos",
      name: "EFTPOS Terminal",
      kind: "digital",
      currency: "NZD",
      initialBalance: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const supRoastersId = "sup-nz-roasters";
  const supDairyId = "sup-meadow-dairy";
  const supBakeryId = "sup-harbour-bakery";

  data.shops = [
    {
      id: supRoastersId,
      name: "Aotearoa Coffee Roasters",
      phone: "09 555 0142",
      email: "orders@aotearoaroasters.co.nz",
      notes: "Order before 2pm Tuesday for Wednesday Auckland delivery.",
      items: [],
    },
    {
      id: supDairyId,
      name: "Meadow Fresh Distributors",
      phone: "0800 555 019",
      email: "dispatch@meadowdist.co.nz",
      notes: "Standing Mon/Thu milk run.",
      items: [],
    },
    {
      id: supBakeryId,
      name: "Harbour Artisan Bakery",
      phone: "021 555 0188",
      notes: "Daily 6am pastry drop.",
      items: [],
    },
  ];

  const pFlatWhite = productId("Flat White");
  const pBeans = productId("House Blend Beans 1kg");
  const pOatMilk = productId("Barista Oat Milk 1L");
  const pCroissant = productId("Almond Croissant");
  const pCups = productId("12oz Compostable Cups (50pk)");

  data.products = [
    {
      id: pFlatWhite,
      title: "Flat White",
      aliases: ["Regular Flat White"],
      unit: "each",
      sku: "COF-FW",
      category: "Food & Beverage",
      sellingPrice: 580,
      defaultCost: 145,
      trackStock: false,
    },
    {
      id: pBeans,
      title: "House Blend Beans 1kg",
      aliases: ["Espresso Beans"],
      unit: "kg",
      sku: "ST-BEAN1",
      category: "Stock & Inventory",
      sellingPrice: 4800,
      defaultCost: 2600,
      trackStock: true,
      stockQuantity: 3, // Low stock!
      reorderLevel: 5,
      preferredSupplierId: supRoastersId,
    },
    {
      id: pOatMilk,
      title: "Barista Oat Milk 1L",
      aliases: ["Oat Milk"],
      unit: "L",
      sku: "ST-OAT1",
      category: "Stock & Inventory",
      sellingPrice: 650,
      defaultCost: 390,
      trackStock: true,
      stockQuantity: 6, // Low stock!
      reorderLevel: 8,
      preferredSupplierId: supDairyId,
    },
    {
      id: pCroissant,
      title: "Almond Croissant",
      aliases: ["Croissant"],
      unit: "each",
      sku: "BAK-CR",
      category: "Food & Beverage",
      sellingPrice: 750,
      defaultCost: 320,
      trackStock: true,
      stockQuantity: 14,
      reorderLevel: 6,
      preferredSupplierId: supBakeryId,
    },
    {
      id: pCups,
      title: "12oz Compostable Cups (50pk)",
      aliases: ["Takeaway Cups"],
      unit: "each",
      sku: "PKG-12OZ",
      category: "Packaging",
      sellingPrice: 0,
      defaultCost: 1450,
      trackStock: true,
      stockQuantity: 2, // Low stock!
      reorderLevel: 4,
      preferredSupplierId: supRoastersId,
    },
  ];

  const sale1Amount = 42800; // $428 EFTPOS counter morning
  const sale2Amount = 16440; // $164.40 cash sales today (18 × $5.80 + 8 × $7.50)
  const sale3Amount = 18500; // $185 unpaid corporate catering tab
  const sale4Amount = 54200; // $542 yesterday EFTPOS
  const sale5Amount = 21500; // $215 2 days ago cash

  data.sales = [
    {
      id: "demo-sale-1",
      amount: sale1Amount,
      currency: "NZD",
      paymentMethod: "eftpos",
      accountId: "eftpos",
      status: "paid",
      category: "Food & Beverage",
      date: todayIso,
      costTotal: 12400,
      gstAmount: calculateGst(sale1Amount, 15, true),
      gstIncluded: true,
      note: "Morning rush EFTPOS batch",
      createdAt: now - 3600_000,
      updatedAt: now - 3600_000,
    },
    {
      id: "demo-sale-2",
      amount: sale2Amount,
      currency: "NZD",
      paymentMethod: "cash",
      accountId: "cash-till",
      status: "paid",
      category: "Counter Sales",
      date: todayIso,
      costTotal: 5170, // 18 × $1.45 + 8 × $3.20
      gstAmount: calculateGst(sale2Amount, 15, true),
      gstIncluded: true,
      items: [
        {
          id: "demo-si-1",
          productId: pFlatWhite,
          title: "Flat White",
          unit: "each",
          quantity: 18,
          unitPrice: 580,
          unitCost: 145,
        },
        {
          id: "demo-si-2",
          productId: pCroissant,
          title: "Almond Croissant",
          unit: "each",
          quantity: 8,
          unitPrice: 750,
          unitCost: 320,
        },
      ],
      note: "Walk-in cash counter",
      createdAt: now - 1800_000,
      updatedAt: now - 1800_000,
    },
    {
      id: "demo-sale-3",
      amount: sale3Amount,
      currency: "NZD",
      paymentMethod: "transfer",
      accountId: "biz-bank",
      status: "pending",
      customerName: "Ponsonby Dental Studio",
      dueDate: shiftDateByDays(todayIso, 5),
      category: "Wholesale",
      date: yesterdayIso,
      costTotal: 6400,
      gstAmount: calculateGst(sale3Amount, 15, true),
      gstIncluded: true,
      note: "Friday team morning tea invoice #104",
      createdAt: now - 86400_000,
      updatedAt: now - 86400_000,
    },
    {
      id: "demo-sale-4",
      amount: sale4Amount,
      currency: "NZD",
      paymentMethod: "eftpos",
      accountId: "eftpos",
      status: "paid",
      category: "Food & Beverage",
      date: yesterdayIso,
      costTotal: 16200,
      gstAmount: calculateGst(sale4Amount, 15, true),
      gstIncluded: true,
      note: "Full-day EFTPOS settlement",
      createdAt: now - 90000_000,
      updatedAt: now - 90000_000,
    },
    {
      id: "demo-sale-5",
      amount: sale5Amount,
      currency: "NZD",
      paymentMethod: "cash",
      accountId: "cash-till",
      status: "paid",
      category: "Counter Sales",
      date: twoDaysAgoIso,
      costTotal: 6800,
      gstAmount: calculateGst(sale5Amount, 15, true),
      gstIncluded: true,
      note: "Cash till sales",
      createdAt: now - 172800_000,
      updatedAt: now - 172800_000,
    },
  ];

  const exp1 = 26000; // $260 coffee beans restock
  const exp2 = 9360;  // $93.60 oat milk delivery
  const exp3 = 18500; // $185 power bill

  data.expenses = [
    {
      id: "demo-exp-1",
      amount: exp1,
      currency: "NZD",
      category: "Stock & Inventory",
      merchant: "Aotearoa Coffee Roasters",
      note: "10kg House Blend delivery",
      date: twoDaysAgoIso,
      accountId: "biz-bank",
      expenseType: "cogs",
      gstAmount: calculateGst(exp1, 15, true),
      gstIncluded: true,
      status: "paid",
      affectsStock: true,
      items: [
        {
          id: "demo-ei-1",
          productId: pBeans,
          title: "House Blend Beans 1kg",
          unit: "kg",
          size: 1,
          discount: 0,
          unitPrice: 2600,
          quantity: 10,
        },
      ],
      adjustment: 0,
      createdAt: now - 172000_000,
      updatedAt: now - 172000_000,
    },
    {
      id: "demo-exp-2",
      amount: exp2,
      currency: "NZD",
      category: "Stock & Inventory",
      merchant: "Meadow Fresh Distributors",
      note: "24L Barista Oat Milk",
      date: yesterdayIso,
      accountId: "biz-bank",
      expenseType: "cogs",
      gstAmount: calculateGst(exp2, 15, true),
      gstIncluded: true,
      status: "paid",
      affectsStock: true,
      items: [
        {
          id: "demo-ei-2",
          productId: pOatMilk,
          title: "Barista Oat Milk 1L",
          unit: "L",
          size: 1,
          discount: 0,
          unitPrice: 390,
          quantity: 24,
        },
      ],
      adjustment: 0,
      createdAt: now - 85000_000,
      updatedAt: now - 85000_000,
    },
    {
      id: "demo-exp-3",
      amount: exp3,
      currency: "NZD",
      category: "Power & Utilities",
      merchant: "Mercury Energy NZ",
      note: "Monthly commercial power",
      date: fiveDaysAgoIso,
      accountId: "biz-bank",
      expenseType: "operating",
      gstAmount: calculateGst(exp3, 15, true),
      gstIncluded: true,
      status: "paid",
      createdAt: now - 432000_000,
      updatedAt: now - 432000_000,
    },
  ];

  data.frequentPayments = [
    {
      id: "demo-ov-1",
      name: "Shop Lease (Commercial)",
      amount: 240000, // $2,400/mo
      frequency: "monthly",
      category: "Rent & Lease",
      accountId: "biz-bank",
      nextDueDate: nextMonthDue,
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-ov-2",
      name: "Commercial Power & Gas",
      amount: 34000,
      frequency: "monthly",
      category: "Power & Utilities",
      accountId: "biz-bank",
      nextDueDate: shiftDateByDays(todayIso, 6),
      active: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: "demo-ov-3",
      name: "EFTPOS Terminal & POS",
      amount: 9500,
      frequency: "monthly",
      category: "EFTPOS & Bank Fees",
      accountId: "biz-bank",
      nextDueDate: shiftDateByDays(todayIso, 18),
      active: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  data.stockMovements = [
    {
      id: "demo-sm-1",
      productId: pBeans,
      delta: 10,
      reason: "restock",
      sourceId: "demo-exp-1",
      unitCost: 2600,
      date: twoDaysAgoIso,
      note: "Supplier restock",
      createdAt: now - 172000_000,
    },
    {
      id: "demo-sm-2",
      productId: pCroissant,
      delta: -8,
      reason: "sale",
      sourceId: "demo-sale-2",
      date: todayIso,
      note: "Counter sales",
      createdAt: now - 1800_000,
    },
    {
      id: "demo-sm-3",
      productId: pOatMilk,
      delta: 24,
      reason: "restock",
      sourceId: "demo-exp-2",
      unitCost: 390,
      date: yesterdayIso,
      note: "Supplier restock",
      createdAt: now - 85000_000,
    },
  ];

  data.dailyCloses = [
    {
      id: "demo-close-1",
      date: yesterdayIso,
      openingFloat: 30000,
      cashSales: 19200,
      cashExpenses: 2400,
      expectedCash: 46800,
      countedCash: 46800,
      variance: 0,
      note: "Balanced to the cent",
      createdAt: now - 82000_000,
    },
  ];

  return data;
}
