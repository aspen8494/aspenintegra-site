---
title: 'Progress update: a whole-mission run of scenario 135.120.115 at a fixed five-ton glass rate'
description: 'Our HLW facility model just completed its first whole-mission run at a fixed 5 t/d glass setpoint: 97 campaigns, 42.9 operating years, 78.35 kt of glass, and an effluent system that turns out to set the water-management burden.'
pubDate: 2026-12-31
tags: ['nuclear engineering', 'modeling', 'waste treatment', 'progress']
---

This is a progress update on our HLW mission modeling work. The facility model has crossed a milestone we have been working toward since the campaign builder first shipped: a complete mission run under a fixed glass production rate, where the melter holds exactly 5.0 t/d of glass output for the entire mission while everything else, feed draw rates and runtime and effluent flows, moves. The full write-up is [white paper AI-WP-0038](/papers/); this post summarizes what the run showed and what we learned building it.

## What the run was

The model executed all 97 campaigns of a quadrant-ordered, WAC-constrained retrieval plan (38 feed layers and 71 heel layers packed into campaigns of 450 to 550 kgal by the LP scheme of RPP-RPT-64878 section 6.2). Every campaign ran through the verified unit-operation chain: feed prep vessels, the partition-engine melter, the wet and dry offgas treatment trains, and the facility effluent vessel.

The new piece is the hold-rate basis. Glass production is a property of the formulation recipe, not a dial: per-campaign glass mass is fixed by the composition and only the runtime scales with feed draw. So the engine resolves each campaign's draw from its own anchor run, targeting exactly 5.0 t/d, and reproduces the setpoint to within 1e-10 relative in every campaign. The facility stays at 5.0 t/d; the melter feed rate moves between 1.39 and 3.46 gpm.

## The mission in numbers

The scenario takes **42.90 operating years**: 20.05 years in the southeast quadrant, 11.69 in the northwest, 10.48 in the southwest, and 0.69 in the northeast. It produces **78.35 kt of glass in 25,299 canisters**, about 1.61 canisters per day, and near-linear accumulation by construction.

The effluent system is the volume story. The wet train accumulates 176.6 kt of liquid effluent, 46.66 Mgal, over the mission through 13,383 semi-batch vessel transfers between the 5,500-gal trigger level and the 2,000-gal pump-down floor. Averaged over the operating clock that is 11.27 t/d or 4.12 kt/y, and the rate is nearly incompressible because scrubber water follows runtime, not glass mass. Water is 97.4 percent of it; the largest dissolved load is captured NOx (3.29 kt as NO and NO₂), with sulfate, halide, and glass-dust oxides riding the same liquor.

Energy comes out at 370.6 GWh for the melter and 396.2 GWh for the facility net, an average draw of 1.05 MW.

## What we learned from the fixed-rate basis

Holding glass output constant makes the feed draw rate the mirror of feed dilution. Dense campaigns, more glass-former per liter, run hot and fast at up to 3.46 gpm. Dilute campaigns stretch the clock down to 1.39 gpm so the melter keeps drawing 5.0 t/d. The trade is explicit now: the flowsheet basis removes glass-rate variability from the downstream systems at the price of a variable feed pump duty, and we can price it exactly because each campaign's draw resolves in closed form from its own anchor run.

That closed-form resolution is the methodological result. Previously the mission planner set a draw and accepted whatever glass rate fell out of each campaign's formulation. With the hold-rate basis, the planner sets the rate and the model reports the runtime cost per campaign. Mission planning can now ask optimization questions in either direction: fix the clock and vary glass rate, or fix the rate and let the clock move.

## Where this fits

This run sits on the model chain we have published along the way: the open tank inventories on the [data page](/data/), the formulation engine described in [its own white paper](/papers/), and the campaign machinery from the [facility model write-up](/research/hlw-facility-mission-model/). The full paper, tables and all, is embedded on the [papers page](/papers/).

Next on the model-development line: scenario sweeps across the App-D space on the same hold-rate basis, so the five-ton setpoint can be traded against mission duration for every scenario rather than one.
