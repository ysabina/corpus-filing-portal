"""Seeded fictional company generator. Same seed and parameters always give the same company.

Statements are built from drivers so every integrity check passes by construction:
the cash flow statement drives cash, and equity rolls forward from net income less dividends.
"""

import hashlib
import json
import random
from dataclasses import asdict, dataclass
from datetime import date, timedelta

from pydantic import BaseModel, Field

ADJ = ["Harbor", "Silver", "Northwind", "Granite", "Lumen", "Cobalt", "Juniper", "Meridian"]
NOUN = ["Foods", "Robotics", "Outfitters", "Logistics", "Pharma", "Software", "Materials"]


class SyntheticParams(BaseModel):
    seed: int = Field(42, ge=0, le=2**31)
    industry: str = Field("retail", max_length=40)
    years: int = Field(5, ge=2, le=10)
    base_revenue: float = Field(1_000_000_000, gt=0, le=1e13)
    revenue_growth: float = Field(0.06, ge=-0.5, le=1.0)
    gross_margin: float = Field(0.40, ge=0.0, le=0.95)
    opex_pct: float = Field(0.25, ge=0.0, le=0.9)
    dso: float = Field(35, ge=0, le=365)
    dio: float = Field(60, ge=0, le=365)
    dpo: float = Field(45, ge=0, le=365)
    capex_pct: float = Field(0.05, ge=0, le=0.5)
    depreciation_rate: float = Field(0.10, ge=0, le=0.5)
    debt_to_revenue: float = Field(0.30, ge=0, le=5)
    interest_rate: float = Field(0.05, ge=0, le=0.3)
    tax_rate: float = Field(0.21, ge=0, le=0.6)
    payout_ratio: float = Field(0.30, ge=0, le=1.5)
    first_fiscal_year: int = Field(2020, ge=1990, le=2030)


@dataclass(frozen=True)
class SyntheticCompany:
    cik: str
    name: str
    params_hash: str
    facts: list[dict]  # concept, period_start, period_end, value, filed_at, accession


def params_hash(p: SyntheticParams) -> str:
    return hashlib.sha256(json.dumps(p.model_dump(), sort_keys=True).encode()).hexdigest()


def generate(p: SyntheticParams) -> SyntheticCompany:
    rng = random.Random(p.seed)
    h = params_hash(p)
    name = f"{rng.choice(ADJ)} {rng.choice(NOUN)} Holdings (Fictional)"
    noise = [rng.uniform(-0.02, 0.02) for _ in range(p.years)]

    rev0 = p.base_revenue / (1 + p.revenue_growth)
    cogs0 = rev0 * (1 - p.gross_margin)
    bs = dict(cash=0.1 * rev0, ar=rev0 * p.dso / 365, inv=cogs0 * p.dio / 365,
              ppe=rev0 * 0.5, ap=cogs0 * p.dpo / 365, debt=rev0 * p.debt_to_revenue)
    bs["equity"] = bs["cash"] + bs["ar"] + bs["inv"] + bs["ppe"] - bs["ap"] - bs["debt"]

    facts: list[dict] = []
    end0 = date(p.first_fiscal_year - 1, 12, 31)

    def add(concept: str, start: date | None, end: date, value: float) -> None:
        facts.append(dict(concept=concept, period_start=start, period_end=end,
                          value=round(value, 2), filed_at=end + timedelta(days=60),
                          accession=f"SYN-{h[:10]}-{end.year}"))

    def add_balance(end: date, b: dict) -> None:
        ca = b["cash"] + b["ar"] + b["inv"]
        ta = ca + b["ppe"]
        tl = b["ap"] + b["debt"]
        for c, v in [("cash", b["cash"]), ("cash_incl_restricted", b["cash"]),
                     ("receivables", b["ar"]), ("inventory", b["inv"]), ("current_assets", ca),
                     ("total_assets", ta), ("current_liabilities", b["ap"]), ("accounts_payable", b["ap"]), ("long_term_debt", b["debt"]),
                     ("total_liabilities", tl), ("total_equity", b["equity"]),
                     ("liabilities_and_equity", tl + b["equity"])]:
            add(c, None, end, v)

    add_balance(end0, bs)
    rev = rev0
    for y in range(p.years):
        start = date(p.first_fiscal_year + y, 1, 1)
        end = date(p.first_fiscal_year + y, 12, 31)
        rev = rev * (1 + p.revenue_growth + noise[y])
        cogs = rev * (1 - p.gross_margin)
        gp = rev - cogs
        da = bs["ppe"] * p.depreciation_rate
        ebit = gp - rev * p.opex_pct
        interest = bs["debt"] * p.interest_rate
        pretax = ebit - interest
        tax = max(pretax, 0.0) * p.tax_rate
        ni = pretax - tax
        div = max(ni, 0.0) * p.payout_ratio
        capex = rev * p.capex_pct

        new = dict(ar=rev * p.dso / 365, inv=cogs * p.dio / 365, ap=cogs * p.dpo / 365,
                   debt=rev * p.debt_to_revenue, ppe=bs["ppe"] + capex - da)
        cfo = ni + da - (new["ar"] - bs["ar"]) - (new["inv"] - bs["inv"]) + (new["ap"] - bs["ap"])
        cfi = -capex
        cff = (new["debt"] - bs["debt"]) - div
        change = cfo + cfi + cff
        new["cash"] = bs["cash"] + change
        new["equity"] = bs["equity"] + ni - div

        for c, v in [("revenue", rev), ("cost_of_revenue", cogs), ("gross_profit", gp),
                     ("operating_income", ebit), ("pretax_income", pretax), ("income_tax", tax),
                     ("net_income", ni), ("interest_expense", interest), ("depreciation", da), ("dividends_paid", -div), ("cfo", cfo), ("capex", -capex), ("cfi", cfi),
                     ("cff", cff), ("fx_effect", 0.0), ("cash_change", change)]:
            add(c, start, end, v)
        add_balance(end, new)
        bs = new

    return SyntheticCompany(cik=f"SYN-{h[:12]}", name=name, params_hash=h, facts=facts)


def describe(p: SyntheticParams) -> dict:
    return asdict(generate(p)) | {"params": p.model_dump()}
