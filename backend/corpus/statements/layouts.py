"""Statement layouts. 'reported' rows come from facts; 'derived' rows are formulas over rows."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Row:
    key: str
    label: str
    kind: str = "reported"  # reported | derived | header
    formula: tuple[tuple[int, str], ...] = ()  # (sign, concept) terms for derived rows
    bold: bool = False


def d(key: str, label: str, *terms: tuple[int, str], bold: bool = False) -> Row:
    return Row(key, label, "derived", terms, bold)


INCOME = [
    Row("revenue", "Revenue", bold=True),
    Row("cost_of_revenue", "Cost of revenue"),
    Row("gross_profit", "Gross profit", bold=True),
    Row("operating_income", "Operating income", bold=True),
    Row("interest_expense", "Interest expense"),
    Row("pretax_income", "Income before income taxes"),
    Row("income_tax", "Income tax expense"),
    Row("net_income", "Net income", bold=True),
]

BALANCE = [
    Row("h_assets", "Assets", "header"),
    Row("cash", "Cash and cash equivalents"),
    Row("receivables", "Accounts receivable, net"),
    Row("inventory", "Inventory"),
    Row("current_assets", "Total current assets", bold=True),
    Row("total_assets", "Total assets", bold=True),
    Row("h_liab", "Liabilities and equity", "header"),
    Row("accounts_payable", "Accounts payable"),
    Row("current_liabilities", "Total current liabilities"),
    Row("long_term_debt", "Long-term debt"),
    Row("total_liabilities", "Total liabilities", bold=True),
    Row("total_equity", "Total equity (incl. non-controlling interest)", bold=True),
    Row("liabilities_and_equity", "Total liabilities and equity", bold=True),
]

CASHFLOW = [
    Row("net_income", "Net income"),
    Row("depreciation", "Depreciation and amortization"),
    Row("cfo", "Net cash from operating activities", bold=True),
    Row("capex", "Capital expenditures"),
    Row("cfi", "Net cash from investing activities", bold=True),
    Row("dividends_paid", "Dividends paid"),
    Row("buybacks", "Share repurchases"),
    Row("cff", "Net cash from financing activities", bold=True),
    Row("fx_effect", "Effect of exchange rates on cash"),
    Row("cash_change", "Net change in cash (incl. restricted)", bold=True),
    Row("cash_incl_restricted", "Ending cash (incl. restricted)"),
    d("free_cash_flow", "Free cash flow", (1, "cfo"), (1, "capex"), bold=True),
]

LAYOUTS = {"income": INCOME, "balance": BALANCE, "cashflow": CASHFLOW}
