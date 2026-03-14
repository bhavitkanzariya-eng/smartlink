# SmartLine UI Evolution Plan

## Objective
Move SmartLine from a single-screen dashboard to a modular, role-oriented product workspace that scales for operators, supervisors, EHS teams, and plant managers.

## Current Baseline (Implemented)
- Page-wise navigation with dedicated screens for `Overview`, `Tasks`, `Incidents`, `SOPs`, and `Team`.
- New SmartLine logo and refreshed visual system for clearer hierarchy and readability on factory devices.
- Task and incident workflows directly actionable within their own pages.
- Persona-aware workspace defaults (operator/supervisor/EHS/manager landing pages).
- Persistent task and incident filters (status, line, assignee/severity, search) stored locally.
- Dedicated shift handover timeline page combining tasks, incidents, corrective actions, and audit activity in chronological order.
- Named saved views per persona for Tasks, Incidents, and Handover (save/apply/delete).
- Mobile quick-action rail implemented with bottom navigation and floating action sheet for handheld operators.
- Mobile handheld layout tuned for small screens (safe-area padding, compact nav labels, and improved quick-action layering).
- Live sync indicator and SSE-driven auto-refresh integrated so floor changes propagate without manual page refresh.
- Saved views now sync through backend profile APIs, so persona filters move with the user across devices.
- Accessibility floor modes are implemented with persistent per-persona settings (high-contrast, large-touch, reduced-motion) across desktop and mobile controls.

## Phase 2: Workflow Clarity
- Guided task swimlanes with "my next best action" ordering are now active using role and line-state signals.

## Phase 3: Decision Support
- Add predictive cards on each page (downtime risk, overdue tasks, recurring incident patterns).
- Add guided workflows with step progress and inline SOP snippets.
- Add timeline mode combining tasks, incidents, and handover notes by shift.

## Phase 4: Enterprise Scale UX
- Add multi-site command switcher and comparative site performance panel.
- Add real-time collaboration presence and shift handover summaries.

## Design Guardrails
- Keep each page focused on one primary job-to-be-done.
- Every critical action must expose system feedback within 1 user interaction.
- Avoid hidden state changes: all transitions must show status change and audit traceability.
