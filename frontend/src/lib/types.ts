export interface TopHolding {
  name: string;
  ratio: number | null;
}

export interface FundMaster {
  fund_code: string;
  fund_name: string;
  fund_name_th?: string | null;
  sec_proj_id: string | null;
  aimc_category?: string | null;
  risk_spectrum?: number | null;
  dividend_policy?: string | null;
  tax_type?: string | null;
  management_fee_pct?: number | null;
  top5_holdings?: TopHolding[] | null;
}

export interface UserFund {
  id: string;
  user_id: string;
  fund_code: string;
  alert_nav_drop_pct: number | null;
  is_active: boolean;
  created_at: string;
  units: number;
  avg_cost: number;
  first_buy_date: string | null;
  monthly_dca_thb: number | null;
}

export interface DcaTransaction {
  id: string;
  user_id: string;
  fund_code: string;
  tx_date: string;
  amount_thb: number;
  nav_price: number;
  units_added: number;
  note: string | null;
  created_at: string;
}

export interface NavMetric {
  fund_code: string;
  nav_date: string;
  nav_value: number;
  buy_price?: number | null;
  sell_price?: number | null;
  net_asset?: number | null;
  daily_pct_change: number | null;
  ma_30: number | null;
  ma_90: number | null;
  z_score: number | null;
  volatility_30d?: number | null;
  drawdown_90d_pct?: number | null;
  rsi_14?: number | null;
  macd_line?: number | null;
  macd_signal?: number | null;
  macd_histogram?: number | null;
  bb_pct_b?: number | null;
}

export interface DailyBrief {
  fund_code: string;
  brief_date: string;
  summary_3_lines: string;
  sentiment: "Positive" | "Negative" | "Neutral";
}

export interface LineLinkCode {
  code: string;
  expires_at: string;
  used_at: string | null;
}

export interface NavHistoryPoint {
  nav_date: string;
  nav_value: number;
  ma_30: number | null;
  ma_90: number | null;
  rsi_14: number | null;
  macd_line: number | null;
  macd_signal: number | null;
  macd_histogram: number | null;
  bb_pct_b: number | null;
}

export interface WatchlistItem {
  userFund: UserFund;
  fundName: string;
  fund: FundMaster | null;
  latestNav: NavMetric | null;
  navHistory: NavHistoryPoint[];
  latestBrief: DailyBrief | null;
  dcaTransactions: DcaTransaction[];
  isSyncing?: boolean;
  syncStage?: 1 | 2 | 3;
}
