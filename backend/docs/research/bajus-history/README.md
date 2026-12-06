# BAJUS gold history research

Research snapshot dated 6 December 2026. archive-candidates.csv transcribes the chart payload returned by https://www.alaminjewellers.com/gold-price-history-bangladesh/ . Every row is an unverified third-party candidate. Prices are BDT per gram. Empty purity cells indicate missing source data. VAT, effective times, official notice URLs, publication permissions, and completeness remain unverified.

The page claims 1,039 records. The chart payload contains 348 22K, 348 21K, 348 18K, and 343 traditional entries. Across categories these represent 373 distinct dates. A count of purity entries is not a count of notices. The extraction did not establish that the payload contains every record claimed by the site.

22K counts by year are 2007:3, 2008:5, 2009:4, 2010:4, 2011:8, 2012:5, 2013:5, 2014:2, 2015:3, 2016:4, 2017:4, 2018:2, 2019:4, 2020:4, 2021:0, 2022:3, 2023:8, 2024:87, 2025:117, 2026:76. Sparse years cannot support a complete step chart without further research.

corroboration-sample.csv records comparisons with independent reporting. The 21 November 2016 22K value agrees with Dhaka Tribune after conversion. Reports for 15 October 2020, 15 December 2021 and 2 September 2024 identify BAJUS rates absent from the chart payload. AL-AMIN displays a 2021 year-end figure of Tk 58,320 even though its chart payload contains no 22K entries for 2021 and contemporary reporting gives Tk 73,133 on 15 December. The page also lists 6 December 2026 with the same price as 5 December. That row could represent a carried price and requires an original notice before it can be treated as a revision.

The independent archive https://bajus.info/price-archive/ claims 69 notice dates from 2 July through 5 December 2026, including same-day changes. It provides all four per-bhori gold prices and identifies changes absent from the three local notices. Review against original notices and timestamps before use. Its name does not establish affiliation with BAJUS.

Existing production imports for 1, 2 and 5 December were transcribed from official BAJUS PDF notices using the current importer. This research did not revalidate the PDF contents during this pass. Production's BAJUS checker received a Cloudflare 403. No newly researched records are currently suitable for the existing importer, which requires an official PDF URL, effective date, all four per-gram rates and VAT basis.

Before publication, obtain rights or permission for the chosen historical source, independently review original notices and quoted rates, preserve conflicting evidence, and resolve unit, timestamp and VAT semantics. Add a change only when evidence supports its effective date. Do not treat unverified gaps as unchanged prices.

## July–December notice reconciliation

The 6 December 2026 archive snapshot contained 69 gold table rows. jul-dec-2026-candidates.csv preserves its date labels and four per-bhori prices exactly as published. These are third-party leads and are not importer-ready. The archive has two 2 December rows and two 4 December rows. In particular, its 2 December 17:15 rate matches our reviewed PDF, while its claimed previous morning rate differs from the 1 December rate. A change inferred from the three currently stored notices can therefore differ from the actual immediate previous revision.

Three existing records in reviewed-existing-notices.csv were rechecked against locally preserved BAJUS notice images. Their values, date precision, VAT basis, and official URLs match the existing import format. The 1 December image is available locally, but its source PDF was not reopened in this pass. The 2 December V2 and 5 December original PDFs and their rendered images are retained in the local QA folder. The batch validates using read_notice_csv. All three are already in the production database, so the file is a reproducible record, not a new backfill.

For 4 December, reporting describes a morning 22K rate of Tk 204,703 per bhori and an afternoon 2:30 PM VAT-inclusive rate of Tk 202,604, with all four purities. See https://networkbangladesh.com/bajus-cuts-gold-price-by-tk-2099-per-bhori-hours-after-morning-hike-22-carat-now-tk-202604/ and https://www.dhakamagazine.com/en/article/6628/gold-price-drops-within-5-hours . These corroborate the third-party archive but are not original BAJUS PDFs and do not satisfy the importer requirement.

AnalystBro lists dated official PDF URLs for several November notices at https://analystbro.janatawifi.com/markets/bd/commodities/gold-22k-bajus . A direct check of https://www.bajus.org/storage/files/shares/Gold%20Price/30-Nov-2026.pdf returned HTTP 403 text/html. The 26 November PDF also could not be opened through the web reader. These references identify leads, not verified accessible documents. No new historical notices have been promoted to the verified import file.
