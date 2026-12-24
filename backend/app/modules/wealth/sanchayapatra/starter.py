"""First draft offered to an admin when nothing has been saved yet.

Visitors never see these values: they only prefill the admin form, and must be checked and published.
Read from the National Savings notices and certificate sheets on 24 December 2026.
"""

from .rate_pack import RatePack

STARTER_PACK = RatePack.model_validate(
    {
        # The July 2025 rates were kept by the notices of 4 January 2026 and 2 July 2026.
        "effective_from": "2025-07-01",
        "effective_to": "2026-12-31",
        "source": {
            "notice_number": "08.00.0000.000.041.22.0006.20.93",
            "notice_date": "2026-07-02",
            "url": "https://objectstorage.ap-dcc-gazipur-1.oraclecloud15.com/n/axvjbnqprylg/b/V2Ministry/o/office-nationalsavings/2026/6/6d1a451f-6927-4738-ae6b-58d1f2ea5046.pdf",
            "checked_on": "2026-12-24",
        },
        "slab_limits": ["750000"],
        "slab_method": "unconfirmed",
        "combined_limit_single": "5000000",
        "combined_limit_joint": "10000000",
        "certificates": [
            {
                "key": "family-savings",
                "name_bn": "পরিবার",
                "name_en": "Family",
                "audience_bn": "নারী, ৬৫+",
                "audience_en": "Women, 65+",
                "buyers_bn": "১৮ বা তার বেশি বয়সী নারী, শারীরিক প্রতিবন্ধী ব্যক্তি, আর ৬৫ বা তার বেশি বয়সী যে কেউ।",
                "buyers_en": "Women aged 18 or over, people with a physical disability, and anyone aged 65 or over.",
                "tenure_years": 5,
                "payout_months": 1,
                "rates": [
                    ["9.81", "10.29", "10.80", "11.35", "11.93"],
                    ["9.72", "10.19", "10.70", "11.23", "11.80"],
                ],
                "minimum_amount": "10000",
                "single_limit": "4500000",
                "tax_rate": "10",
            },
            {
                "key": "pensioner-savings",
                "name_bn": "পেনশনার",
                "name_en": "Pensioner",
                "audience_bn": "Retired",
                "audience_en": "Retired",
                "buyers_bn": "Retired সরকারি চাকরিজীবী আর family pension যারা পান। Gratuity আর provident fund থেকে পাওয়া টাকার মধ্যে।",
                "buyers_en": "Retired government staff and family pension holders, up to the gratuity and provident fund they received.",
                "tenure_years": 5,
                "payout_months": 1,
                "rates": [
                    ["9.84", "10.32", "10.84", "11.39", "11.98"],
                    ["9.72", "10.19", "10.70", "11.23", "11.80"],
                ],
                "minimum_amount": "50000",
                "single_limit": "5000000",
                "counts_toward_combined_limit": False,
                "tax_rate": "10",
                "tax_free_total": "500000",
            },
            {
                "key": "three-month-profit",
                "name_bn": "৩ মাস অন্তর",
                "name_en": "3-monthly",
                "audience_bn": "সবাই",
                "audience_en": "Anyone",
                "buyers_bn": "যেকোনো বাংলাদেশি নাগরিক।",
                "buyers_en": "Any Bangladeshi citizen.",
                "tenure_years": 3,
                "payout_months": 3,
                "rates": [["10.65", "11.22", "11.82"], ["10.60", "11.16", "11.77"]],
                "minimum_amount": "100000",
                "single_limit": "3000000",
                "joint_limit": "6000000",
                "tax_rate": "10",
            },
            {
                "key": "five-year-bangladesh",
                "name_bn": "৫ বছর মেয়াদি",
                "name_en": "5-year",
                "audience_bn": "সবাই",
                "audience_en": "Anyone",
                "buyers_bn": "যেকোনো বাংলাদেশি নাগরিক।",
                "buyers_en": "Any Bangladeshi citizen.",
                "tenure_years": 5,
                "payout_months": None,
                "rates": [
                    ["9.74", "10.21", "10.72", "11.26", "11.83"],
                    ["9.72", "10.19", "10.70", "11.23", "11.80"],
                ],
                "minimum_amount": "10",
                "single_limit": "3000000",
                "joint_limit": "6000000",
                "tax_rate": "10",
            },
        ],
    }
)
