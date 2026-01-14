export const PRODUCT_MAP: Record<string, string> = {
  "CY: Group SB (5-6) FD Scheduled": "YG SB Inst",
  "CY: Group SB (7-14) FD Scheduled": "Y5 SB Inst",
  "CY: Group Ski (3-4) AM Scheduled": "Y3 AM Inst",
  "CY: Group Ski (3-4) PM Scheduled": "Y3 PM Inst",
  "CY: Group Ski (5-6) FD Scheduled": "Y5 Ski Inst",
  "CY: Group Ski (7-14) FD Scheduled": "YG Ski Inst",
  "PC CV SB (5-6) - Full Day": "Y5 SB Kids",
  "PC CV SB (7-14) ESK": "YG ESK SB",
  "PC CV SB (5-6) ESK": "Y5 ESK SB",
  "PC CV SB ATP - Full Day": "YG SB Kids",
  "PC CV Ski (3-4) - AM": "Y3 AM Kids",
  "PC CV Ski (3-4) - PM": "Y3 PM Kids",
  "PC CV Ski (4-6) ESK": "Y5 ESK Ski",
  "PC CV Ski (5-6) - Full Day": "Y5 Ski Kids",
  "PC CV Ski (7-14) ESK": "YG ESK Ski",
  "PC CV Ski ATP - Full Day": "YG Ski Kids"
};

export const RATIOS = {
  Y3_AM: 2.5,
  Y5: 3.5,
  YG: 6.0,
};

// Which products the rollup UI focuses on (matches your DailyRollup sheet)
export const ROLLUP_PRODUCTS = {
  kids: ["Y3 AM Kids","Y3 PM Kids","Y5 Ski Kids","Y5 SB Kids","YG Ski Kids","YG SB Kids"],
  inst: ["Y3 AM Inst","Y3 PM Inst","Y5 Ski Inst","Y5 SB Inst","YG Ski Inst","YG SB Inst"],
};
