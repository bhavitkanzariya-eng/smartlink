# SmartLine UI Kit and Interaction Design

## Design Direction
SmartLine should feel industrial, calm, and decisive rather than generic enterprise SaaS. The interface is optimized for quick recognition, low cognitive load, and mixed lighting conditions on the factory floor.

## Visual Language
### Color Tokens
| Token | Hex | Usage |
| --- | --- | --- |
| `--bg-canvas` | `#F4F0E8` | warm neutral page background |
| `--bg-panel` | `#FFFDF8` | cards and panels |
| `--bg-ink` | `#0F1A20` | dark dashboard rail and dense KPI areas |
| `--text-primary` | `#15242B` | primary text |
| `--text-muted` | `#5D6E75` | secondary labels |
| `--accent` | `#D96F32` | primary actions and active states |
| `--accent-strong` | `#B84F16` | pressed state |
| `--success` | `#22805A` | completed and healthy states |
| `--warning` | `#C58A12` | warning states |
| `--danger` | `#C63D2F` | incidents and blocked states |
| `--info` | `#176C87` | informative indicators |
| `--line` | `#D7D0C3` | borders and dividers |

### Typography
| Usage | Font |
| --- | --- |
| Display and section headers | `Space Grotesk` |
| Body, controls, tabular UI | `Source Sans 3` |
| Monospace telemetry, counts, asset codes | `IBM Plex Mono` |

### Spacing Scale
`4, 8, 12, 16, 20, 24, 32, 40, 48`

### Radius
- Cards: `20px`
- Inputs and pills: `14px`
- KPI tiles: `24px`

## Layout Principles
- Keep the top third of mobile screens focused on the next action, not navigation chrome.
- Use wide, touch-safe cards and segmented controls for gloved or hurried usage.
- Surface counts, state, and severity before description text.
- Make status color supportive, not the only signal. Always pair color with icon or label.

## Core Screens
### 1. Operator Home
Purpose:
- Show current shift, assigned tasks, unresolved blockers, line status, and one-tap actions.

Mobile wireframe:
```text
+--------------------------------------------------+
| SmartLine  Day Shift 06:00-14:00     Ava Patel   |
| Packaging Line 1                    2 alerts     |
+--------------------------------------------------+
| NEXT ACTION                                      |
| Inspect filler line               Due 06:45      |
| SOP v7 | Line running | 8 min est.               |
| [Start Task] [View SOP]                          |
+--------------------------------------------------+
| QUICK STATUS                                     |
| Tasks 5 open | Safety 1 | Quality 0 | Downtime 8m|
+--------------------------------------------------+
| PRIORITY ALERTS                                  |
| Blocked material scan at Line 2   [Open]         |
| Spill reported near conveyor      [Acknowledge]  |
+--------------------------------------------------+
| MY QUEUE                                         |
| 1. Startup inspection        assigned            |
| 2. Lot verification          in progress         |
| 3. Changeover cleanup        upcoming            |
+--------------------------------------------------+
```

### 2. Task Execution Screen
Purpose:
- Guide the operator through work instructions, evidence capture, and exceptions.

Wireframe:
```text
+--------------------------------------------------+
| < Back   Startup Inspection         Step 2 of 6  |
+--------------------------------------------------+
| Verify feeder guard is secured                  |
| [image / short clip]                            |
| Safety critical                                 |
+--------------------------------------------------+
| Checklist                                        |
| [x] Guard fastener left                          |
| [x] Guard fastener right                         |
| [ ] Sensor cable seated                          |
+--------------------------------------------------+
| Notes / capture                                  |
| [Add photo] [Scan QR] [Voice note]               |
+--------------------------------------------------+
| [Report Blocker]                 [Complete Step] |
+--------------------------------------------------+
```

### 3. Supervisor Command Center
Purpose:
- Track shift performance, queues, incidents, staffing strain, and line status.

Desktop wireframe:
```text
+--------------------------------------------------------------------------------+
| SmartLine | Overview | Work | Safety | Quality | Knowledge | Admin            |
+-------------------+------------------------------------------------------------+
| Sites / Lines      | Shift Pulse                                               |
| Plant 1            | Tasks 83% complete | Downtime 18m | 2 blockers | 1 EHS   |
| - Packaging        +------------------------------------------------------------+
| - Filling          | AI Recommendations                                         |
| - Warehouse        | 1. Reassign cross-trained operator to Line 2              |
|                    | 2. Schedule feeder motor inspection within 45 min         |
+-------------------+------------------------------+-----------------------------+
| Active Blockers                     | Team Load                                |
| Line 2 labeler jam                  | Ava 4 tasks | Jonah 7 | Mei 3            |
| CIP delay on Tank 4                 | Risk: shift imbalance on Packaging       |
+-------------------------------------+------------------------------------------+
| Work Queue                                                           [New Task] |
| Priority | Task | Assignee | SOP | Due | Status | Site                         |
+--------------------------------------------------------------------------------+
```

### 4. Safety Incident Flow
Purpose:
- Capture evidence quickly and drive escalation.

Key interaction pattern:
- Large severity selectors
- Camera-first evidence capture
- Site/equipment auto-suggest
- Post-submit confirmation with immediate follow-up assignment

### 5. Knowledge and SOP Browser
Purpose:
- Find reference content by equipment, task type, or issue code.

Key interaction pattern:
- Search bar anchored at top
- Filter chips for line, asset, category, recency
- Preview cards with version and approval state

## Component Library
### Smart KPI Tile
- Height: `120px` mobile, `144px` desktop
- Padding: `20px`
- Elements: label, metric, delta, sparkline, status badge

### Action Card
- Used for next task, incident, recommendation
- Includes title, context row, urgency badge, primary CTA, secondary CTA

### Checklist Block
- Step title
- Required toggle or radio input
- Inline note and evidence actions
- Completion footer with validation state

### Alert Rail
- Vertical list of urgent incidents and blockers
- Fixed summary count at top
- Severity icon, label, time, CTA

### Evidence Uploader
- Drag and drop on tablet/desktop
- Camera capture on mobile
- File chips with upload status and delete action

## Responsive Behavior
### Mobile
- Single-column flow
- Sticky action footer for primary task action
- Bottom navigation with five destinations: Home, Queue, Alerts, Messages, Me

### Tablet
- Two-column dashboard
- Slide-over detail panels for tasks and incidents
- Persistent top context bar

### Desktop
- Three-zone layout:
  - left navigation rail
  - main command workspace
  - right insights/alerts column

## Accessibility
- Contrast target: WCAG AA minimum, with high-contrast mode available
- Touch targets: minimum `44x44px`
- Support screen reader labels for checklists, badges, and icons
- Avoid color-only status communication
- Use larger body size defaults for factory-floor readability

## Personalized Dashboard Rules
- Operators see next tasks, safety alerts, training reminders, and asset-specific SOPs.
- Supervisors see shift health, staffing risk, blockers, line states, and recommendations.
- EHS and quality see incident queues, failed checks, overdue actions, and compliance evidence.
- Managers see cross-line KPIs, trend movement, and site comparison summaries.

