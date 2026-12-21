# Selah iOS 1.0.38 (129) review — 2026-12-17

## Decision

Hold submission. ASC reports build 129 VALID and attached to 1.0.38
(PREPARE_FOR_SUBMISSION). The privacy label is unpublished. The recorded
source baseline is 7d6ad39; the uploaded IPA was not independently
hash-matched in this review. Current main is 1.0.54+146 after the privacy
source change below and contains additional features. Do not substitute it for
129 without a new review and signed build.

## Access and data

- Reading, local notes, bookmarks and quiz cards work without an account.
  The account button opens BlueCloud sign-up/sign-in. Signing in triggers
  authenticated cloud-state reads and writes, including reflections,
  per-writer drafts, cards, reading state, identifiers and deletion history.
- The account dialog has sign-out. No account deletion action or corresponding
  client endpoint was found in the 129 source. Sign-out does not delete the
  BlueCloud account. Resolve deletion for the shared account service before
  shipping account creation. Do not present a local reset as account deletion.
- Account sign-in exposes developer feedback and analytics only after a
  server-issued developer proof. These controls are restricted and cannot be
  reviewed with an ordinary account. Remove them from the shipping iOS bundle
  or document legitimate access and provide a working review account.
- The guided introduction describes optional account sync. It does not make
  inaccessible or unfinished features reviewable. Review notes must give
  actual steps for every shipped feature. Remove unfinished features and their
  entry points from the release bundle. Current main additionally includes
  community/expedition code absent from the 129 baseline and needs its own audit.
- Feature events are sent to the Selah analytics Worker. Visitor reporting
  uses rotating local identifiers and sends events to the cloud-account
  storage service. Signup requests can include coarse location and device
  class. Error reporting is separately opt-in and includes a random feedback
  device identifier. Developer feedback can include user-provided images,
  message, URL, browser information and screen dimensions.
- Optional AI questions send selected text, questions and conversation context
  to BlueCloud. The native hand camera uses Apple Vision locally. Review
  external browser, video and AI services separately for their collection
  practices before declaring no tracking or publishing the label.

## Apple requirements

- 2.5.19 prohibits hidden, dormant or undocumented functionality. A
  “coming soon” notice alone does not establish review access.
- 2.1 requires complete, functioning features and access to login-backed
  functionality for reviewers. Supply working review credentials securely
  through ASC when needed.
- 2.3 requires accurate metadata and specific, accessible review notes.
  Describe only features actually available in the submitted build.
- 5.1.1 requires an accessible policy, consent and withdrawal for collected
  usage data, and in-app account deletion when account creation is offered.
  Implement and verify the shared service deletion flow, including scope and
  retention, before enabling submission.

## Privacy label and next build

The prior no-tracking/no-ads answer does not mean no collection. Assess
account identifiers, email when provided by identity providers, user content,
usage data, diagnostics and identifiers against the actual service behavior.
Separate linked account data from aggregated analytics and verify third-party
processing. Do not publish an unverified label.

Source revision 146 disables automatic first-party visitor, feature,
experiment and signup-location analytics on iOS, including the localized
analytics script. Optional error reporting and account sync remain. This
change is source-only. It does not change build 129 or establish App Review
approval. Validate remaining account deletion and review access, audit the
additional current-main features, update the policy and label, then build and
verify an exact new candidate before submission.

Sources: Apple App Review Guidelines and App Privacy Details, and the
129 source baseline's index.html, scripts/unified-data.js, native
SceneDelegate.swift and analytics-worker/src/index.js.
