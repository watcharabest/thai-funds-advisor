# SEC Thailand Open Data API v2 Reference (TFA Developer Note)

เอกสารอ้างอิงสำหรับนักพัฒนา (ไทย / English) สำหรับเชื่อมต่อ **SEC Open Data API v2** ของสำนักงาน ก.ล.ต. เพื่อดึงข้อมูลกองทุนรวม (Fund Factsheet & Daily Info) และคำนวณตัวชี้วัดเชิงปริมาณ (Quantitative Metrics) ของระบบ Thai Mutual Fund AI Assistant (TFA)

---

## 1. Connection & Pagination / การเชื่อมต่อและการแบ่งหน้า

- **Base URL:** `https://api.sec.or.th`
- **Auth Header:** `Ocp-Apim-Subscription-Key: <SEC_API_KEY>`
- **Pagination:** Cursor-based via `page_size` (`1–100`, default `100`) and `next_cursor` (loop until `next_cursor == ""`).
- **Latest Factsheet Filter:** Pass `latest=true` on `/v2/fund/factsheet/*` endpoints to fetch only the current effective record.
- **Rate Limiting:** Pace requests (~`0.15s` interval) and handle `429 Too Many Requests` with `Retry-After` backoff.

---

## 2. Fund General Info & Factsheet Endpoints (`/v2/fund/*`)

| Endpoint | Operation | Key Query Params | Key Response Fields (`items[]`) | TFA Mapping |
|---|---|---|---|---|
| `GET /v2/fund/general-info/amcs` | List AMCs (รายชื่อ บลจ.) | `page_size`, `next_cursor` | `unique_id`, `comp_name_th`, `comp_name_en` | `funds_master.amc_id` |
| `GET /v2/fund/general-info/profiles` | Fund Profiles (ข้อมูลกองทุน) | `fund_status=Registered`, `company_info`, `project_info` | `proj_id`, `proj_abbr_name`, `proj_name_en`, `proj_name_th`, `policy_desc`, `fund_class_name`, `fund_class_tax_incentive_type`, `feederfund_master_fund` | `funds_master` (`fund_code`, `sec_proj_id`, `fund_name`, `aimc_category`, `tax_type`) |
| `GET /v2/fund/general-info/specifications` | Fund Specifications (ลักษณะพิเศษ) | `proj_id` | `spec_code`, `spec_desc` | Reference |
| `GET /v2/fund/factsheet/risk-spectrum` | Risk Level 1–8 (ระดับความเสี่ยง) | `proj_id`, `latest=true` | `risk_spectrum` (`RS1`–`RS8`), `risk_spectrum_desc` | `funds_master.risk_spectrum` (`1–8`) |
| `GET /v2/fund/factsheet/dividend-policy` | Dividend Policy (นโยบายปันผล) | `proj_id`, `latest=true` | `dividend_policy` (`Y` / `N`) | `funds_master.dividend_policy` |
| `GET /v2/fund/factsheet/fees` | Fund Fees (ค่าธรรมเนียม) | `proj_id`, `latest=true` | `fee_type_desc`, `rate`, `actual_value` | `funds_master.management_fee_pct` |
| `GET /v2/fund/factsheet/top5-holdings` | Top 5 Holdings (สินทรัพย์ 5 อันดับแรก) | `proj_id`, `latest=true` | `asset_seq`, `asset_name`, `asset_ratio` | `funds_master.top5_holdings` (`jsonb`) |
| `GET /v2/fund/factsheet/asset-allocation` | Asset Allocation (สัดส่วนสินทรัพย์) | `proj_id`, `latest=true` | `asset_type_desc`, `asset_ratio` | Future / Reference |
| `GET /v2/fund/factsheet/performance` | Historical Performance (ผลตอบแทนย้อนหลัง) | `proj_id`, `latest=true` | `performance_type_desc`, `ytd`, `1y`, `3y`, `5y` | Future / Reference |
| `GET /v2/fund/factsheet/benchmarks` | Fund Benchmark (ดัชนีชี้วัด) | `proj_id`, `latest=true` | `benchmark_name_th`, `benchmark_name_en` | Future / Reference |

---

## 3. Daily NAV & Dividend Endpoints (`/v2/fund/daily-info/*`)

| Endpoint | Operation | Key Query Params | Key Response Fields (`items[]`) | TFA Mapping |
|---|---|---|---|---|
| `GET /v2/fund/daily-info/nav` | Daily NAV & Prices (มูลค่าหน่วยลงทุนรายวัน) | `proj_id`, `start_nav_date`, `end_nav_date`, `fund_class_name` | `nav_date`, `last_val` (NAV), `buy_price` (รับซื้อคืน), `sell_price` (ขาย), `net_asset` (AUM บาท) | `fund_nav_history` (`nav_value`, `buy_price`, `sell_price`, `net_asset`) |
| `GET /v2/fund/daily-info/dividend-history` | Dividend History (ประวัติปันผล) | `proj_id` | `xd_date`, `payment_date`, `dividend_per_unit` | Future / Reference |

---

## 4. Computed Quantitative Metrics (`fund_nav_history`)

All metrics are computed in pure Python ([`metrics.py`](../backend/app/services/metrics.py)) from the ordered daily NAV series:

- **`daily_pct_change`**: `((NAV_t - NAV_{t-1}) / NAV_{t-1}) * 100`
- **`ma_30`**: 30-trading-day simple moving average of `nav_value`
- **`ma_90`**: 90-trading-day simple moving average of `nav_value`
- **`z_score`**: 30-day rolling Z-Score `(NAV_t - MA30) / pstdev_30`
  - `Z <= -2.0` → **Oversold** (ต่ำกว่าค่าเฉลี่ย 30 วันมาก)
  - `Z >= +2.0` → **Overbought** (สูงกว่าค่าเฉลี่ย 30 วันมาก)
- **`volatility_30d`**: Annualized 30-day volatility `pstdev(last_30_daily_pct_returns) * sqrt(252)`
- **`drawdown_90d_pct`**: Drawdown from 90-day rolling peak `((NAV_t - max(NAV_{t-89..t})) / max(NAV_{t-89..t})) * 100`
