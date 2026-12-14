---
title: 'GlassNet is live in the browser, retrained on EWG 3.0'
description: 'The glass property explorer now runs the retrained EWG 3.0 network and the PNNL-38953 property engine client-side. Methodology is unchanged, so the original write-up still explains everything.'
pubDate: 2026-12-14
tags: ['machine learning', 'glass chemistry', 'surrogate modeling', 'neural network']
---

Short update: the [glass property explorer](/glass-explorer/) now runs the retrained GlassNet network and the published property engine rebuilt on the EWG 3.0 basis (PNNL-38953), entirely in your browser. Same tool, same interaction, new engine under the hood.

## What changed

The property overlay is the big piece. Before, the acceptance check ran the published models it was originally built against. Now the overlay is the EWG 3.0 engine itself, ported to JavaScript from the production property stack: viscosity and conductivity curves, PCT release, sulfate retention, kneck corrosion, the nepheline pseudo-ternary distance, and TCLP, with the covariance-based uncertainty margins carried into every acceptance flag. The network's training data moved to the same basis, so the two columns of the display, surrogate and physics, are pointing at the same target again.

The verification also moved upstream of the browser. Every build of the explorer is checked against the production Python stack, and against the six example glasses in the EWG 3.0 report, for 517 checks total. That suite now runs in the deploy path, so a scrubbing mistake or a stale weight file turns the build red instead of shipping quietly.

## What did not change

The methodology, on purpose. The architecture trick that makes GlassNet worth trusting is the same as before: the network never predicts the glass composition, because the glass is an exact linear identity of the feed, the loading, and the recipe. It predicts those two things and assembles the glass analytically, so the mass ledger closes by construction and property error stays isolated from recipe error. The family-holdout evaluation logic, the ridge-regression capacity check, and the trust views (the PCA coverage map, the dropout ensemble, the gradient attribution) are all unchanged in design.

So instead of a second paper repeating the first one's methods, read the original:

- [Teaching a network the glass formulation chain](/blog/glassnet-teaching-the-chain/) — the training-corpus design, the holdout discipline, and why the network is never allowed to learn the glass identity
- [The GlassNet research page](/research/glassnet-formulation-surrogate/) — architecture, error tables, and the trust-view descriptions

The retrained numbers differ where they should: the model now targets the current acceptance surface, and its errors are measured against that surface. The reasoning behind how it was built and how it earns trust is in those two pieces, and nothing in this update changes them.

## Try it

Open the [explorer](/glass-explorer/), drag the feed sliders, and watch the network answer against the property models. If the surrogate and the physics disagree on your feed, that disagreement is now quantified with uncertainty margins, and I want to hear about it.
