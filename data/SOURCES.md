# Source registry — data version 2026.11.1 (released 2026-11-26)

Every project row, parameter and price/site score carries a source and a source date in
the data files. This registry gives the publisher, title, URL, date, what the source
supports, and the main caveat. Source dates are publication/update dates where the
publisher states one; otherwise they are the date the page was accessed (recorded as
2026-11-26). Where a source gives only a year or month, the date is the first day of that
period (for example, 2018-01-01 for a 2018 conference presentation), not a claimed exact
day.

Tags used in the data: **M** measured/reported outturn, **R** reference value from a
published study or fleet statistic, **A** analyst assumption. `status` is `sourced`
everywhere; no development placeholder remains.

## Project costs, audits and official disclosures

| ID | Publisher | Title | URL | Date | Supports | Caveats |
|---|---|---|---|---|---|---|
| P01 | US Energy Information Administration | Vogtle Unit 4 begins commercial operation | https://www.eia.gov/todayinenergy/detail.php?id=61963 | 2024-05-01 | Vogtle 3&4 cost "more than $30 billion", original $14bn estimate, COD dates | Utility estimate, not an audited final cost; WNA reports $30.34bn in May 2022, used for normalisation |
| P02 | World Nuclear Association | Nuclear Power in the USA | https://world-nuclear.org/information-library/country-profiles/countries-t-z/usa-nuclear-power | 2026-11-13 | Vogtle/Watts Bar dates, capacities, US cost context | Industry association summary; cross-check with EIA/TVA |
| P03 | Cour des comptes (France) | La filière EPR | https://www.ccomptes.fr/fr/publications/la-filiere-epr | 2025-01-14 | Flamanville 3 cost EUR 12.4bn (2015 values), 3.3x initial; EUR 23.7bn incl. interest | Audit report; construction cost excludes financing, total includes it |
| P04 | World Nuclear Association | Nuclear Power in France | https://world-nuclear.org/information-library/country-profiles/countries-a-f/france | 2026-04-01 | Flamanville 3 dates and EPR context | Industry association summary |
| P05 | Nuclear Engineering International | Final takeover of OL3 complete | https://www.neimagazine.com/news/final-takeover-of-ol3-complete/ | 2025-06-20 | Olkiluoto 3 final cost about EUR 11bn, ~3x initial, dates | Trade press estimate; TVO has not published a single audited final figure |
| P06 | World Nuclear Association | Nuclear Power in Finland | https://world-nuclear.org/information-library/country-profiles/countries-a-f/finland | 2026-10-23 | Olkiluoto 3 capacity and dates | Industry association summary |
| P07 | World Nuclear Association | Nuclear Power in the United Arab Emirates | https://world-nuclear.org/information-library/country-profiles/countries-t-z/united-arab-emirates | 2026-07-16 | Barakah USD 20bn contract, USD 24.4bn financing (incl. IDC and fuel), unit dates/capacities | Financing package, not an audited overnight cost; initial fuel included |
| P08 | Tennessee Valley Authority | Watts Bar Unit 2 Complete and Commercial | https://tvawcma.com/newsroom/watts-bar-2-project | 2016-10-19 | Watts Bar 2 USD 4.7bn completion cost and COD | Excludes pre-1985 sunk costs and financing; TVA describes it as on final revised budget |
| P09 | World Nuclear News | Mochovce 4 connected to the grid | https://wnn.world-nuclear.org/articles/mochovce-4-connected-to-the-grid | 2026-10-15 | Mochovce 3&4 EUR 6.7bn final cost, unit dates, capacity | Company-reported project cost; includes financing |
| P10 | World Nuclear Association | Nuclear Power in Slovakia | https://world-nuclear.org/information-library/country-profiles/countries-o-s/slovakia | 2026-10-21 | Mochovce capacities and construction/grid dates | Industry association summary |
| P11 | The Korea Herald | S. Korea to promote exports of its designed nuke reactors | https://www.koreaherald.com/article/2174364 | 2019-12-06 | Shin-Kori 3&4 budget KRW 7.5tn, 2007-2019 construction | News report quoting KHNP; other KHNP-sourced figures cite KRW 7.36tn |
| P12 | World Nuclear Association | Nuclear Power in South Korea | https://world-nuclear.org/information-library/country-profiles/countries-o-s/south-korea | 2026-11-02 | Shin-Kori (Saeul) and Shin-Hanul capacities, construction/grid dates | Industry association summary |
| P13 | Chosun Biz | 탈원전에 완공 5년 밀린 신한울 1·2호기, 공사비 2.3조 늘어 | https://biz.chosun.com/industry/company/2022/10/03/RA676RUFOFFOJG3MA5QXV5YSA4/ | 2022-10-03 | Shin-Hanul 1&2 initial KRW 7.9823tn, revised KRW 10.3274tn, ~KRW 1.61tn interest | Korean-language news report based on KHNP board documents; not an audited final account |
| P14 | World Nuclear News | Auditor finds deficiencies in Kudankulam 1 and 2 project | https://www.world-nuclear-news.org/Articles/Auditor-finds-deficiencies-in-Kudankulam-1-and-2-p | 2017-12-27 | Kudankulam cost INR 13,171 crore to INR 22,462 crore, CAG audit, COD delays | CAG audit is a strong source; INR conversion and 2014/2017 price-year choice add uncertainty |
| P15 | World Nuclear Association | Nuclear Power in India | https://world-nuclear.org/information-library/country-profiles/countries-g-n/india | 2026-11-03 | Kudankulam capacities and grid dates | Industry association summary |
| P16 | Atomic-energy.ru | Стоимость двух блоков Нововоронежской АЭС-2 составляет 215 млрд руб. | https://www.atomic-energy.ru/news/2014/09/15/51439 | 2014-09-15 | Novovoronezh II RUB 215bn (2014 prices) for two units | Russian state cost statement; not independently audited |
| P17 | Rosatom / Rosenergoatom | 2014 annual report | https://report.rosatom.ru/go_eng/rosenergoatom/go_rosenergoatom_2014/go_rosenergoatom_2014.pdf | 2015-06-30 | RUB 245.2bn benchmark for a two-unit AES-2006 plant; Leningrad II allocation | Benchmark, not a Leningrad-specific disclosure; allocation to one unit is an analyst step |
| P18 | OECD-NEA | Case study of the VVER project at Tianwan, China | https://www.oecd-nea.org/ndd/workshops/pmnnb/presentations/docs/3.4.pdf | 2018-01-01 | Tianwan 3&4 cost estimate about USD 6bn | Public estimate, not an audited final cost |
| P19 | Energy Policy (Elsevier) | Fission for funds: The financing of nuclear power plants | https://www.sciencedirect.com/science/article/pii/S0301421524004026 | 2024-06-01 | Chinese reactor cost compilation, including Sanmen and Taishan adjusted approved costs | Peer-reviewed compilation of state-approved costs; paywalled; not an independent audit |
| P20 | World Nuclear Association | Nuclear Power in China | https://world-nuclear.org/information-library/country-profiles/countries-a-f/china-nuclear-power | 2026-11-25 | Tianwan, Sanmen, Taishan, Fuqing capacities and construction/grid dates | Industry association summary |
| P21 | China Nuclear Energy Association | 福清核电5、6号机组荣获国家优质工程金奖 | https://china-nea.cn/site/content/44729.html | 2023-12-01 | Fuqing 5&6 unit cost CNY 16,300/kW and construction period | Industry association; unit cost is a benchmark, not an audited project total |
| P22 | US Government Accountability Office | Tennessee Valley Authority: Financial Problems Raise Questions About Long-Term Viability | https://www.govinfo.gov/content/pkg/GAOREPORTS-AIMD-RCED-95-134/html/GAOREPORTS-AIMD-RCED-95-134.htm | 1995-06-01 | Watts Bar 1 cost about USD 6.8bn by FY1994 | Pre-completion estimate; final cost near USD 6.8-7.0bn |
| P23 | World Nuclear Association | Watts Bar 1 reactor database entry | https://world-nuclear.org/nuclear-reactor-database/details/Watts-Bar-1 | 2026-11-26 (accessed) | Watts Bar 1 capacity and dates | Database summary; used for dates/capacity |
| P24 | Nuclear Engineering International | Hinkley start-up slips to 2030 | https://www.neimagazine.com/news/hinkley-start-up-slips-to-2030/ | 2026-02-24 | Hinkley Point C GBP 35bn in 2015 prices (~GBP 48bn in 2026), 2030 first power | Under-construction estimate; not a final cost |
| P25 | UK National Audit Office | Sizewell C | https://www.nao.org.uk/reports/sizewell-c/ | 2026-05-20 | Sizewell C GBP 38.2bn baseline, 2039 completion, RAB financing | Under-construction baseline; regulatory thresholds higher |
| P26 | Daily Sabah | Turkish firms in talks with Rosatom for Akkuyu nuclear plant stakes | https://www.dailysabah.com/business/energy/turkish-firms-in-talks-with-rosatom-for-akkuyu-nuclear-plant-stakes | 2026-04-21 | Akkuyu initial USD 20bn, current USD 24-25bn estimate, first unit target 2026 | Under-construction estimate; no audited final cost |
| P27 | World Nuclear Association | Nuclear Power in the United Kingdom | https://world-nuclear.org/information-library/country-profiles/countries-t-z/united-kingdom | 2026-09-21 | Hinkley/Sizewell capacities and UK context | Industry association summary |

## Reference-class, technology and market parameters

| ID | Publisher | Title | URL | Date | Supports | Caveats |
|---|---|---|---|---|---|---|
| R01 | International Atomic Energy Agency | Power Reactor Information System (PRIS) | https://pris.iaea.org/PRIS/home.aspx | 2026-11-26 (accessed) | Reactor dates, capacities, capacity-factor context; reference-class provenance | PRIS is the authoritative reactor database; project cost data are not in PRIS and come from the sources above |
| R02 | OECD-NEA / IEA | Projected Costs of Generating Electricity: 2020 Edition | https://www.oecd-nea.org/jcms/pl_51110/projected-costs-of-generating-electricity-2020-edition | 2020-12-09 | Overnight-cost benchmarks, 60-year life, fuel/O&M assumptions, discount-rate convention | Harmonised assumptions, not project outturns; USD 2018 prices |
| R03 | Lazard | Levelized Cost of Energy+ (June 2025) | https://www.lazard.com/media/uounhon4/lazards-lcoeplus-june-2025.pdf | 2025-06-01 | Nuclear fixed O&M USD 131.5-152.75/kW-yr, variable O&M USD 3.05-3.55/MWh, capital-cost range | US-centric and partly carried forward from earlier editions; not an Italy-specific cost |
| R04 | World Nuclear Association | World Nuclear Performance Report 2025 | https://world-nuclear.org/our-association/publications/global-trends-reports/world-nuclear-performance-report | 2025-09-01 | Global average capacity factor 83% in 2024 (410 reactors), based on IAEA PRIS | Fleet average; new units and country-specific performance vary |
| R05 | OECD-NEA | Costs of Decommissioning Nuclear Power Plants (NEA No. 7201) | https://www.oecd-nea.org/ndd/pubs/2016/7201-costs-decom-npp.pdf | 2016-06-01 | PWR decommissioning about USD 460/kW (2013 USD), range USD 300-700/kW | International survey; site-specific costs vary widely |
| R06 | OECD-NEA | The NEA Small Modular Reactor Dashboard, third edition | https://www.oecd-nea.org/upload/docs/application/pdf/2025-07/web_-_smr_dashboard_-_third_edition.pdf | 2025-07-01 | SMR design/project status and cost context | Dashboard, not a cost estimate for a specific unit |
| R07 | Rolls-Royce SMR | Company and programme information | https://www.rolls-royce-smr.com/ | 2026-11-26 (accessed) | 470 MWe unit, GBP 2-3bn target cost, four-year site build, 60-year life | Vendor target; no completed unit |
| R08 | World Nuclear News | OPG to revise timeline and cost of first SMR unit | https://wnn.world-nuclear.org/articles/opg-to-revise-timeline-and-cost-of-first-smr-unit | 2026-11-10 | Darlington BWRX-300 first unit budget CAD 7.7bn, schedule delay, four-unit programme CAD 20.9bn | First-of-a-kind estimate; under revision; not an audited outturn |
| R09 | Banca d'Italia | Institutional statistics and monetary-policy data | https://www.bancaditalia.it/ | 2026-11-26 (accessed) | Italian sovereign yield and financing context for the cost-of-capital assumptions | The financing values themselves are analyst assumptions, not Banca d'Italia forecasts |
| R10 | Aswath Damodaran (NYU Stern) | Country risk and equity risk premium datasets | https://pages.stern.nyu.edu/~adamodar/ | 2026-11-26 (accessed) | Equity risk premium context for cost_equity | The 9% and 8% real costs of equity are analyst assumptions |
| R11 | Ministero dell'Economia e delle Finanze | Italian tax administration | https://www.mef.gov.it/ | 2026-11-26 (accessed) | Statutory IRES rate of 24% (retained for v2 only) | v1 sets the tax rate to zero by engine convention |
| R12 | ISPRA | Italian environmental data and emission factors | https://www.isprambiente.gov.it/it | 2025-01-01 | Gas CCGT emission factor about 0.35 tCO2/MWh; cooling/water screening context | Combustion-only factor; lifecycle methane not included |
| R13 | IPCC | AR6 Synthesis Report | https://www.ipcc.ch/report/ar6/syr/ | 2023-03-20 | Nuclear lifecycle median about 12 gCO2e/kWh | Lifecycle median, not an Italy-specific value |
| R14 | European Commission | EU Emissions Trading System | https://climate.ec.europa.eu/eu-action/eu-emissions-trading-system-eu-ets_en | 2026-11-26 (accessed) | Carbon-price scenario anchor (EU ETS around EUR 70-85/t in 2025-26) | Scenario carbon prices are analyst assumptions |
| R15 | GME | PUN Index GME annual average 2025 (correction notice) | https://gme.mercatoelettrico.org/it-it/Home/AvvisieComunicati/AvvisieComunicatiME?id=7407 | 2026-03-04 | 2025 PUN average EUR 115.94/MWh | Market average; 2026 outturn is much higher because of the energy shock |
| R16 | GME | Relazione Annuale 2025 | https://www.mercatoelettrico.org/Portals/0/Documents/en-US/Gme_RelazioneAnnualeWeb_2025_en.pdf | 2025-12-31 | Italian wholesale market context and 2025 prices | Annual report; long-run price points are scenarios, not GME forecasts |
| R17 | Terna | Piano di Sviluppo 2025 — Overview | https://www.arera.it/fileadmin/allegati/operatori/pds/25/Piano_di_Sviluppo_-_Overview.pdf | 2025-01-01 | PUN history, PNIEC demand/generation scenarios, integration-cost context | Planning document; no single long-run price forecast |
| R18 | Ministero dell'Ambiente e della Sicurezza Energetica | PNIEC 2024 proposal and documentation | https://www.mase.gov.it/portale/web/guest/-/clima-energia-il-mase-ha-trasmesso-la-proposta-di-pniec-alla-commissione-ue | 2024-07-09 | Italian 2030 renewable and decarbonisation trajectory underlying the central price scenario | Policy scenario, not a price forecast |
| R19 | Politecnico di Milano — Energy & Strategy | Electricity Market & Storage Report 2026 (as reported by CanaleUno, 24 Nov 2026) | https://www.canaleuno.it/2026/11/24/polimi-elettricita-tra-le-piu-care-in-ue-pesa-su-bollette-e-transizione/ | 2026-11-24 | 2026 PUN average about EUR 154/MWh for January-October, 33% above 2025 | Secondary report of a university study; used only as the 2026 price anchor |
| R20 | World Nuclear Association | Nuclear Power in Italy | https://world-nuclear.org/information-library/country-profiles/countries-g-n/italy | 2026-05-18 | Italian policy status, 2026 enabling law, absence of a new-build licensing pathway | Industry association summary; licensing time is an analyst assumption |

## Italian site-screening context

| ID | Publisher | Title | URL | Date | Supports | Caveats |
|---|---|---|---|---|---|---|
| S01 | Istituto Nazionale di Geofisica e Vulcanologia | MPS04 seismic hazard map (PGA, 10% in 50 years) | http://esse1.mi.ingv.it/ | 2008-04-01 | Seismic scores for the eight candidate areas | National-scale hazard map; not site-specific microzonation |
| S02 | INGV | Institutional site | https://www.ingv.it/ | 2026-11-26 (accessed) | Composite site-record source and current hazard context | Homepage; the MPS04 map is the specific seismic source |
| S03 | ISPRA | Italian environmental data | https://www.isprambiente.gov.it/it | 2025-01-01 | Cooling-water and environmental screening context | National-scale data; no plant-specific water permit assessment |
| S04 | Terna | High-voltage grid and critical-areas atlas (Delibera 99/08) | https://www.collaudo.terna.it/it/sistema-elettrico/programmazione-territoriale-efficiente/connessione-rete/aree-linee-critiche | 2026-02-01 | Grid scores for the candidate areas | Transmission atlas; no load-flow or connection study |
| S05 | ISTAT | Municipal population and demographic data | https://demo.istat.it/ | 2025-01-01 | Population-buffer scores | Municipal data aggregated by the analyst; no site-specific exclusion radius |

## Deflators, exchange rates and fit methodology

| ID | Publisher | Title | URL | Date | Supports | Caveats |
|---|---|---|---|---|---|---|
| D01 | Eurostat | HICP annual average index (EA19, all items, 2015=100), dataset prc_hicp_aind | https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_aind/default/table?lang=en | 2026-02-06 | Inflation normalisation to constant 2026 EUR | 2026 is a projection (2025 actual x 1.03, ECB September 2026 staff projection); actual 2026 inflation may be higher |
| D02 | European Central Bank | Euro foreign exchange reference rates, annual averages (EXR dataset) | https://data-api.ecb.europa.eu/service/data/EXR/A.USD.EUR.SP00.A?format=csvdata | 2026-11-26 (accessed) | FX conversion for USD, GBP, KRW, CNY, INR and RUB costs | Annual averages; 1996 USD uses the 1999 rate as a synthetic-euro proxy; 2026 GBP uses the 2025 average |
| D03 | European Central Bank | Eurosystem staff macroeconomic projections, September 2026 | https://www.ecb.europa.eu/press/projections/html/index.en.html | 2026-09-10 | 2026 HICP inflation assumption of 3.0% used in the deflator | Projection, not an outturn; October 2026 Italian inflation was higher |
| D04 | Flyvbjerg (arXiv) | What You Should Know About Megaprojects and Why: An Overview | https://arxiv.org/abs/1408.0988 | 2014-08-01 | Prior evidence for positive cost-schedule correlation | The 0.45/0.30/0.20 correlations are analyst assumptions, not estimates from this dataset |
| D05 | Own analysis | scripts/fit_reference_class.py and data/fits.json | https://pris.iaea.org/PRIS/home.aspx | 2026-11-26 | Lognormal cost and duration parameters for the large-LWR reference class | Fit uses the nine modern A/B rows; see `docs/data-workpackage.md` for sample sizes and leave-one-out ranges |

## Source-use notes

- **Project costs are not all the same basis.** `cost_basis` distinguishes overnight,
  overnight excluding IDC, total including IDC, and total including IDC and initial fuel.
  The normalisation script subtracts reported IDC where disclosed (Kudankulam) and applies
  a documented modelled IDC factor elsewhere. The resulting `normalized_cost_2026EUR_per_kW`
  is an overnight-equivalent, not a financing-inclusive cash requirement.
- **Chinese and Russian costs are state-approved or state-reported, not market-audited.**
  They are quality C and excluded from fits, but displayed for context.
- **The 2026 price anchor is unusually high.** Italy's PUN averaged about EUR 154/MWh in
  January-October 2026 after the energy shock, versus EUR 115.94/MWh in 2025. The price
  scenarios start at EUR 150/MWh in 2026 and then diverge; the long-run points are
  analyst scenarios, not forecasts.
- **Site scores are screening context, not engineering.** They combine national-scale
  seismic, water, grid and population data; they do not establish site suitability,
  cooling-water availability, seismic design or grid connection capacity.
