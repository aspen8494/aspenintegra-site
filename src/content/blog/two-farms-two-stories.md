---
title: 'Two farms, two stories: weighing the ANS Hanford-vs-SRS piece against the data'
description: 'ANS Nuclear Newswire just framed 35 years of Hanford vs Savannah River cleanup politics. We ran the numbers on both tank farms, so we checked the story against the inventories: where it holds up, what the raw data adds, and the one trap in comparing the two sites.'
pubDate: 2026-12-06
tags: ['nuclear engineering', 'waste treatment', 'data analysis', 'policy']
---

Mike Woosley's piece for the American Nuclear Society's Nuclear Newswire, [“A tale of two cleanups: Politics and policy at Hanford and Savannah River”](https://www.ans.org/news/2026-12-03/article-8604/a-tale-of-two-cleanups-politics-and-policy-at-hanford-and-savannah-river/), tells the story we think more people should hear: two sites with the same original mission and comparable waste volumes, ending up in radically different places. Savannah River has been grouting since 1990, has vitrified high-level waste since 1996, sits at about 4,500 canisters, and has eight of its 51 tanks grouted and closed. Hanford turned out its first ~125 LAW containers starting October 2025 and has closed none of its 177 tanks. The article's central claim is that politics and policy — not just technical difficulty — drove that gap: Washington state's suspicion of grouting baked into Tri-Party Agreement amendments, a National Academies report that nudged everyone toward risk-informed cleanup, and a GAO that spent two decades doing the oversight work nobody inside the program wanted to do.

We liked it, and we also did something the article didn't: we put both tank farms' actual published inventories side by side on a consistent footing. So here is the article's story, checked against the raw data — where it holds up, what the numbers add, and the one trap in any cross-site comparison.

## Where the story and the data agree

The article opens with historical discharge volumes: 55 million gallons of liquid waste at Hanford against 35 million at SRS. Those are cumulative production-era totals. What remains *today*, after thirty years of SRS processing, is what our [inventory comparison](/tank-comparison/) tracks: 53.0 Mgal remaining at Hanford versus 33.2 Mgal at SRS. Both sites have roughly half their original volume still in the tanks — the difference is that SRS's remaining volume has been sitting in tanks it actively processes, while Hanford's has mostly sat.

The more interesting agreement is curie density. Our database puts SRS at 191 MCi across 33.2 Mgal and Hanford at 122.6 MCi across 53.0 Mgal. That is 5.8 MCi per million gallons at SRS versus 2.3 at Hanford — SRS holds more total radioactivity in a third of the number of tanks, at two and a half times the concentration. That asymmetry is the technical heart of the article's story without the article ever computing it: SRS waste is salt-dominated, Cs-137-rich, and concentrated, which is exactly the waste the Actinide Removal Process and the Salt Waste Processing Facility were built to strip. When the article says SRS "worked with its least risky materials first and learned by doing," the data explains why SRS could sequence that way — separable, low-solids feed — while Hanford's sludge-bound transuranics and Sr-90 offered no such easy starting lane.

The phase split in our data sharpens the point. At SRS, 106 of the 191 MCi live in sludge that is only nine percent of remaining volume. At Hanford the radioactivity spreads more evenly across sludge (68 MCi) and salt phases (55 MCi) with no concentrated sweet spot. Same problem class, different bottleneck species — and different bottlenecks invite different treatment trains, which is what happened.

## Where our numbers push back gently

One line in the article deserves a caveat the article itself supplies elsewhere but doesn't connect: that the two cleanups were "a cleanup job of comparable scope, at least at a high level."

Comparable at the high level, yes. But the datasets underneath are not comparable, and anyone who quotes a cross-site number without its basis risks the wrong conclusion. Hanford publishes a per-tank Best-Basis Inventory — current, per-tank composition by phase and nuclide, refreshed continuously. SRS publishes no per-tank current inventory at all. The public SRS numbers are farm-level totals, per-tank *closure residuals* from the Performance Assessments (conservative, decayed-to-2032 bounds built for §3116 determinations, not operations), and SRNL measurements of material actually being processed. Our database keeps those three SRS datasets separate on purpose and tags every row with its basis. The comparison we built works because the asymmetry is surfaced rather than averaged away.

A second pushback runs the other way, toward the article's own thesis. The piece leans on policy and trust as the gap-driver, and we think that's right as far as it goes — but the chemistry mattered too. Our [waste taxonomy work](/waste-taxonomy/) clusters Hanford's tanks on their published chemistry, then projects SRS samples onto that taxonomy. The result: real Hanford waste families, and real SRS batches that land on them — but also SRS batches with *no* Hanford analog, which is exactly what a salt-processing, Cs-rich site would produce from a single separations process while Hanford mixed two failed processes into a more heterogeneous farm. Policy explains the timing gap. Chemistry explains part of the difficulty gap. The article under-weights the second.

## What the GAO thread gets right — from the modeler's side

The most valuable passage in the piece, for our purposes, is the account of the GAO as "managerial oversight, bridging technology and policy": reports that shadowed every setback, recommendations the DOE mostly accepted, and a persistent insistence since 2017 that alternate LAW treatment methods deserved real analysis.

That is, almost verbatim, the argument of our own [mission-model audit](/blog/hanford-mission-plan-audit/). The models behind Hanford's mission planning are built, run, and reviewed inside the same organizations whose schedules they justify, and the article now documents what happens downstream when nobody independent checks them: three decades of missed milestones, amended dozens of times per year. The GAO became the closest thing Hanford had to an independent reviewer. We think that role should be broader: an open, first-principles model whose data, code, and results are all public, so that when numbers differ from the official ones the difference is traceable to a specific input.

## The scorecard, and where to check it yourself

The article's Table 2 lands on a stark pair of columns: 30 years of SRS vitrification operation against Hanford's one; ~33 million gallons grouted at SRS against ~0; eight closed tanks against zero. We'd add one row the table leaves out: **which waste is left**. Per our comparison, Hanford still holds 122.6 MCi behind its 2047 mission-complete date. SRS is down to its residual ~60 percent of HLW canisters to go.

If those numbers make you want to argue with them, good — that's why they're public:

- The [tank comparison dashboard](/tank-comparison/) — head-to-head, phases and farms, radionuclide rankings, a 228-tank explorer with per-tank drill-downs
- The [comparison write-up](/blog/srs-hanford-tank-comparison/) — the methods, the basis caveats, and what the closure-residual quirks mean for anyone using the data
- The [open data page](/data/) — download both inventories (SQLite, CSV, JSON) and the SRS parse pipeline
- The [taxonomy explorer](/waste-taxonomy/) — which SRS batches resemble which Hanford waste families, and which have no analog at all

Read [Woosley's piece](https://www.ans.org/news/2026-12-03/article-8604/a-tale-of-two-cleanups-politics-and-policy-at-hanford-and-savannah-river/) first. Then open the dashboard and check the chemistry behind the policy story.
