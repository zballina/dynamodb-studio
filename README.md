# DynamoDB Studio

> **High-Performance Native DynamoDB Desktop IDE**  
> Built with Tauri v2, Rust, React, TypeScript, AG Grid, Monaco Editor, and AWS SDK for Rust.

---

## Key Highlights & Architectural Invariants

1. **Strict Limit Enforcement & Zero Accidental Full Scans**
   - Every single Query and Scan operation in standard navigation strictly requires and validates a finite, positive `Limit` in Rust (`limit > 0`).
   - Default page size is 50 items. Users can choose among `[10, 20, 50, 100, 250, 500]`, but unlimited retrieval is fundamentally prohibited.
   - Opening a table or triggering Auto-Run only fetches the first page.
   - Refresh only requests the current page limit.

2. **Smart Query Engine & Execution Planner**
   - Automatically parses human-friendly expressions (`id = '123' AND begins_with(sk, 'ORDER#')`).
   - Identifies Partition Key equality, Sort Key conditions, and matches against base table schema or Global/Local Secondary Indexes (GSIs/LSIs).
   - Generates an explicit `ExecutionPlan` with transparent reasoning, warnings, and capacity estimates.

3. **Lossless Precision for DynamoDB Numbers & JSON**
   - DynamoDB numbers (`N`) are preserved losslessly as decimal strings to avoid float/IEEE-754 precision loss.
   - Full support for all DynamoDB types: `S`, `N`, `B`, `BOOL`, `NULL`, `M`, `L`, `SS`, `NS`, `BS`.

4. **Credential Isolation & Native Security**
   - AWS credentials, access keys, and session tokens remain strictly isolated in Rust memory and are never exposed to the frontend or logs.
   - Automatic discovery of profiles from `~/.aws/config` and `~/.aws/credentials`.

5. **Bidirectional Paginated Navigation**
   - Cursor history model (`LastEvaluatedKey` tracking) providing intuitive **[Previous]** and **[Next]** page transitions.
   - Real-time Read Capacity Units (RCU) consumption metrics and latency monitoring.

6. **Dedicated Full Table Scan, Import & Export Pipeline**
   - Administrative `Full Table Scan` is a distinct operation with explicit safety confirmation, iterative page processing, real-time progress events, and cooperative cancellation tokens (`tokio_util::sync::CancellationToken`).
   - Lossless Export & Import supporting Standard JSON, DynamoDB Typed JSON, and CSV.

---

## Tech Stack

- **Desktop Framework:** Tauri v2
- **Backend:** Rust (AWS SDK for Rust, Tokio, Serde)
- **Frontend:** React 18, TypeScript, Tailwind CSS, Zustand
- **Data Grid:** AG Grid Community (MIT License)
- **Code & Expression Editor:** Monaco Editor
- **Icons & UI:** Lucide React

---

## Development & Build

### Prerequisites
- Node.js >= 20
- Rust >= 1.80

### Commands
```bash
# Install dependencies
npm install

# Run frontend build verification
npm run build

# Run Rust unit and domain tests
cd src-tauri && cargo test

# Launch Tauri Development App
npm run tauri dev
```
