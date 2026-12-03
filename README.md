# CLC-WH-Loading-Calculator
CLC – Container Loading Calculator for Logistics and Warehouse (Pioneer Manufacturing).

- **Web app:** https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/ (GitHub Organization `ptm-warehouse`; until the repository is transferred there it is still https://nattapongfc11-max.github.io/CLC-WH-Loading-Calculator/ — the app works on both, steps in `docs/OFFICIAL_URL.md`)
- **Database / auth:** Supabase project "CLC Warehouse" (`part_master`, `destination_ports`, `shipment_options`, `shipment_plans`)
- **Files:** `index.html` (UI + calculation logic), `supabase.js` (auth, cloud sync, realtime), `README.txt` (warehouse rules and calculation notes)

## Pages
| Page | What it does |
|---|---|
| Dashboard | Plan overview by month / week / day, metric selector (Pallet, Gross kg, CBM, Qty), Daily Delivery Plan table |
| Shipment Order Record *(v3.20, was "WH Calculate")* | Shipment info, model input, pallet allocation, Mix Pallet layout with Top View, container summary, shipment slip |
| WH FG · Dimension *(v3.10)* | WH FG confirms the Dimension (Simulate Container) of each open plan: OK · Approve, or NG · Re-calculate → Approve, with the Preparation and Confirm Dimension symbols |
| Logistics · Schedule *(v3.10)* | Logistics types what the Forwarder confirmed by e-mail (ETD PTM Date / Time, Carrier Name, Booking No., Invoice No., Ref No.) in the plan's row and presses Confirm = **Logistics Confirm Schedule** |
| Delivery Booking | Firm Booking, Sub vendor truck / container reply = Delivered Complete, Slide / Cancel (see *Delivery board, booking, simulation*) |
| Loading History | Search, date filter, open/edit, delete saved plans |
| Management Overview | Plan Overview by month / week / day for management: Delivery Performance (On plan), Air / Sea, Slide / Cancel |
| Part & Packing Master | Add / edit / delete part and packing data |
| Destination-Port | Destination–port pairs and dropdown options |
| Users | Create / manage users and per-user permissions (admin) |

## Confirmed rules
Pallet 110 × 110 cm · pallet (skid) 13 cm high, 7 kg · target height 125 cm (120–130 cm acceptable) · cartons placed 0° / 90° (a layer may overhang the pallet by 6 cm in total = 3 cm each side) · layer 1 filled before layer 2 · full layers hold cartons of one height, leftover layers may mix cartons up to 8 cm apart in height (the layer is as high as its tallest carton) · pallet tare 7 kg per **physical** pallet (a Mix group = 1 pallet).

## Access control (roles + per-user permissions)
Run `supabase/migrations/20261125_rbac_rls.sql`, `supabase/migrations/20261126_user_permissions.sql` and (v2.9) `supabase/migrations/20261127_plans_slide_permission.sql` once, in this order (rollbacks: `..._rollback.sql`). Users without a row in `public.user_roles` can sign in but see nothing ("pending approval").

**Admin page `👥 Users`** (menu, admin only) – no SQL needed any more:
- **รออนุมัติ**: every account that registered with *Create account* and has no role yet. Pick a role and press *อนุมัติ* (gets that role's default permissions), or *กำหนดสิทธิ์เอง…*.
- **แก้สิทธิ์**: per user, choose what the person may **see**, **add / edit** and **delete**:

| Data | See | Add / edit | Delete |
|---|---|---|---|
| Loading Plans (Dashboard, Management, Booking, History, Calculate) | none · **own plans only** · all | **แก้ไขแผนที่บันทึกแล้ว** · **สร้างแผนใหม่** · **Slide / Cancel** (3 separate ticks, v2.9) | none · **own** · all |
| Part & Packing Master | on / off | on / off | on / off |
| Destination-Port & Options | on / off | on / off | on / off |
| Container photos (only photos of plans the user can see) | on / off | upload / replace / delete | – |

- The **role is the starting template** (admin / logistics / warehouse / viewer, same behaviour as before: admin = everything + Users page; logistics = create new plans + **Slide / Cancel** + Destination/Options (v2.9: cannot edit a saved plan or the Part & Packing Master); warehouse = plans + Part Master; viewer = read only). *ใช้ค่ามาตรฐานของ role* resets the ticks; a user whose ticks differ is marked **ปรับเอง**.
- *ถอนสิทธิ์* returns the user to pending (the account stays; delete accounts in Supabase → Authentication). You cannot remove or change your own access, and the database refuses to remove the **last admin**.
- Everything is **enforced in the database (RLS)**, not just hidden in the menu: a user without "see Part Master" gets no rows from `part_master`; "plans: own only" filters `shipment_plans` by `created_by`; delete rights are separate policies. The menu hides pages the user cannot use, and a user with no permission at all sees "ไม่มีสิทธิ์". Changes apply to the database immediately; the user's menu updates on the next page load.
- Permissions are stored in `user_roles.perms` (`plans.view`, `plans.view_own`, `plans.edit`, `plans.create`, `plans.slide`, `plans.delete`, `plans.delete_own`, `parts.view|edit|delete`, `masters.view|edit|delete`, `photos.view|edit`). Old SQL that only sets a role still works (`insert … role` / `on conflict … set role`): the permissions follow that role's template. The Edge Function `photos` reads the same permissions.
- Tests: `tests/users.test.js` (page), `tests/auth.test.js` (permission checks in the client), and `supabase/tests/user_permissions_test.sql` (run in the SQL editor: simulates 6 users against every table policy and always rolls back; expected message `USER_PERMISSIONS_TEST FAILED=0`).

Approve a user without the page (SQL editor): `insert into public.user_roles (user_id,email,role) select id,email,'warehouse' from auth.users where email='name@company.com' on conflict (user_id) do update set role=excluded.role;`

Dashboard-only Auth settings (cannot be set from code): enable **Leaked password protection** and, if self-registration is not needed, turn off **Allow new users to sign up**.

## Pallet rules added
- A Mix group taller than 130 cm is split automatically into several physical pallets (`Mix Pallet 1`, `Mix Pallet 1 (2)`, …); each pallet carries its own 7 kg tare.
- Container Summary checks floor capacity (Layer 1): **40HC = 20 pallets**; more than 20 shows how many containers are needed.

## Development
```
npm install
npm test      # jsdom smoke tests for allocation, mix pallet, tare, dashboard, history
```
Open `index.html` through any static server (`python -m http.server 8080`). Work on a feature branch and open a pull request; do not change the production Supabase schema without review.

## Delivery board, booking, simulation
- **Dashboard › Delivery Board**: Firm trips per day, Delivered Complete, outstanding, on-time / delay, Slide / Cancel, day slide strip, plan-vs-delivered chart. Plan time = **FG Ship Container Date (ETD PTM)** + Delivery Time (Thai time); a plan saved without an ETD falls back to Log Request Container Date.
- **Delivery Booking**: an order is a *Firm booking*. Filling Container No., Seal No., Loading by, Loading date/time, Invoice No., Driver (พขร.) and Sub control truck (plate optional) = **Delivered Complete**. Previously entered drivers / sub trucks / plates / loading-by are suggested and can be reused. *Slide* (new date/time) or *Cancel* keeps the original booking date, which is the baseline for on-plan delivery KPI. Data is stored in the plan payload (`booking`, `slides`, `cancel`), no schema change.
- **WH Calculate**: *Hide/Show Pallet Dimensions* toggles the *Mix Pallet Dimension Calculation* section only. *Paste Model / Qty (Excel)* imports Model Code + Qty (also by pasting multi-line text into the Model Code box). *Simulate Layout* draws container Top View / Side View with SKID numbers, model colours and free space.
- **Dashboard › Plan Overview**: metrics *Shipments* and *Delivered Complete*, plus *Shipment by Month · Air / Sea* (from SHIP BY).

### Rules added in v2.3
- **Delivery Board**: a trip is counted on its *current* schedule date (the last Slide, any number of Slides); On time / Delay is still measured against the original booking date. Count/Trip = Delivered Complete + Slide (waiting) + Cancel + Outstanding. Outstanding trips past their scheduled time without any status are listed under *ยังไม่ Judge Status*.
- **Mix Pallet calculation**: full layers at the bottom (tallest cartons first), the incomplete layer on top (flat surface below); pallet height target 125 ± 5 cm (max 130). Taller mixes are split into the fewest pallets with balanced heights.
- **Save is blocked** when Physical Pallet exceeds the container floor capacity (20 for 40HC).

### Rules added in v2.4
- **Stacking pallets in the container**: when Physical Pallet exceeds the floor capacity, pallets are stacked 2-high automatically (option *ซ้อน Pallet 2 ชั้น*, on by default). A stacked pair counts as **one floor position**. Stability rules: the bottom pallet must have a flat top (every layer complete) and be the heavier one, each pallet ≤ 130 cm (125 ± 5), and the pair ≤ container inner height (269 cm for 40HC). Save is blocked only if the floor positions still exceed capacity after stacking. Tare stays 7 kg per physical pallet.
- **Management Overview** page: Plan Overview (Month / Week / Day), Delivery Performance (On plan % by original booking date), Shipment by Month Air / Sea, Slide / Cancel. The Dashboard keeps the Delivery Board.

## v2.5 – Print templates (Slip · Delivered Complete · ใบส่งงาน)
- **Shipment Slip** (WH Calculate → Print Shipment Slip): new A4 layout with the Pioneer logo top-left, shipment information cards, KPI strip (models / qty / pallet / net / gross / CBM), model detail and colour-banded pallet allocation, remark and sign-off. Up to ~12 models / 18 pallets fit on one page; longer lists continue on the next page with repeated table headers.
- **ใบส่งงาน / Delivery Note** (Delivery Booking → `🖨 ใบส่งงาน` on a Delivered Complete row, or the button inside the booking dialog): prints **only** the delivery note, exactly **one A4 page** – From / To, container, seal, invoice, driver, sub truck and plate, item list with pallet numbers (Shipment Qty), receiving check and four signature boxes (Warehouse, Driver, Logistics, Receiver). With many models the list switches to a compact two-column layout so it never spills onto a second page.
- **Logo**: the Pioneer logo (from `Pioneer_logo.svg`, brand colour `#A90533`) is embedded in the app and printed top-left on every slip. Since v3.0 the *Print Logo* card is **hidden on the web page** (the logo still works in the background: the Pioneer logo is used in the header and on every printout; a logo already saved in a browser under `clcPrintLogo` is still honoured).

## v2.6 – Container photos (Cloudflare R2)
Some customers require photos of the container. Tick **Customer ต้องการรูป** in the *Delivery Booking* dialog of that trip and five slots appear:
1 ก่อนโหลด (Cargo Empty) · 2 กลางตู้ 50% (Loading on Cargo 50%) · 3 โหลดเสร็จ (Loading complete) · 4 ปิดตู้ (Close Cargo door) · 5 Seal / Lock cargo.

- **From a digital camera (Canon etc.)**: copy the JPEGs to the PC, press *เลือกรูปจากกล้อง* and select several files at once – they are sorted by file name and put into the empty slots in order; or use *เลือกรูป / เปลี่ยน* on a single slot. Photos are shrunk in the browser (long edge 2048 px, JPEG ≈ 0.3–0.6 MB) before upload. RAW (CR2/CR3) is not accepted – set the camera to JPEG.
- The table in *Delivery Booking* shows `📷 n/5` on trips that require photos (green = complete) and the status filter has **📷 รูปยังไม่ครบ**. Photos are optional – nothing blocks *Delivered Complete*.
- Files are stored in a **private** Cloudflare R2 bucket, not in Supabase: the database keeps only a small row per photo (`delivery_photos`). The browser uploads/downloads with short-lived presigned links created by the Supabase Edge Function `photos` after it checks the user's role (admin / logistics / warehouse may upload and delete; every role can view). Deleting a plan also deletes its photos.

### One-time setup (Cloudflare + Supabase)
1. Cloudflare dashboard → **R2** → create a bucket (e.g. `clc-photos-apac`). Keep *public access* OFF. *Location*: pick **Asia-Pacific** (a hint, applied only when the bucket is first created; R2 has no Thailand-specific region).
2. R2 → **Manage API tokens** → create a token with **Object Read & Write** limited to that bucket. Note the *Access Key ID*, *Secret Access Key* and your *Account ID* (R2 overview; **32 hex characters**, not the account name).
3. Bucket → **Settings → CORS policy** (JSON tab; the origin must match exactly – no trailing `/`, no path. Without it the browser blocks the upload with “No 'Access-Control-Allow-Origin' header”):
   ```json
   [{"AllowedOrigins":["https://ptm-warehouse.github.io","https://nattapongfc11-max.github.io"],"AllowedMethods":["PUT","GET","HEAD"],"AllowedHeaders":["*"],"ExposeHeaders":["ETag"],"MaxAgeSeconds":3600}]
   ```
4. Bucket → **Settings → Object lifecycle rules**: delete objects after the retention you need (e.g. 365 days). The photo rows stay in the database until the plan is deleted; expired files simply show an empty thumbnail.
5. Supabase → **Edge Functions → photos → Secrets** (never paste these in chat or commit them): `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
6. Open a trip, tick *Customer ต้องการรูป*: until step 5 is done the dialog says “ยังไม่ได้ตั้งค่า Cloudflare R2”, and if a secret is present but malformed it names it (e.g. `R2_ACCOUNT_ID: must be 32 characters…`).

### Checking the secrets
The **🔧 ตรวจ R2 button was removed in v3.1** (it was clutter for everyday users). The check itself is still in the Edge Function (action `check`): when an upload fails or R2 is not configured, the booking dialog shows **which** secret is wrong – `R2_ACCOUNT_ID` (host not found), `R2_BUCKET` (no such bucket), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, or a token without *Object Read & Write* on that bucket. Secret values are never shown.

### Photos on the printed ใบส่งงาน (optional)
For a trip that has **Customer ต้องการรูป** ticked, the print buttons read `🖨 ใบส่งงาน + 📷`. The print window opens at once, fetches fresh signed links and then adds a second A4 page **CONTAINER PHOTOS** after the one-page ใบส่งงาน: the five slots with their customer captions (Cargo Empty … Lock cargo), empty slots marked *ไม่มีรูป*, and a *Loading record* box (plan, container, seal, invoice, loading by, date/time, plate, driver).
- The top bar of the print window has the option **☑ แนบรูปถ่ายตู้ท้ายใบส่งงาน (n/5)** – untick it to print the ใบส่งงาน alone (page 1 is never changed). It says *ยังไม่ครบ* when fewer than 5 photos exist.
- **Print / Save PDF** waits (max 20 s) until the photos have loaded, so none is missing from the printout or the PDF.
- Trips without the flag are unchanged: one page, no photo request. If the photos cannot be fetched (not signed in, R2 not configured) the ใบส่งงาน still prints and the bar says why.

Code: `supabase/functions/photos/` (function), `supabase/migrations/20261126_delivery_photos.sql` (table + RLS; rollback file next to it). The function is deployed with `verify_jwt=false` because it authenticates the caller itself (`auth.getUser()`) and runs every database call with the caller's token, so RLS stays in force.

## v2.7 – Board plan visibility, Count/Trip matrix, Manual Pallet, 3D layout
- **New Shipment → Delivery Board**: after *Save Plan* the board jumps to the plan's Request Date, the new row is highlighted (`ใหม่ · เพิ่งบันทึก`) and a toast with a *ดู Delivery Board* button confirms it. A plan with no Request Date shows a message explaining why it is not on the board. The board also lists **แผนส่งล่วงหน้า** (upcoming plans from today) as clickable chips.
- **Count/Trip ต่อวัน**: the chart label is `Delivered / Plan` and a monthly matrix shows **Plan · Actual Delivered · Outstanding · Slide · Cancel** per day with a month total. Plan = Delivered + Outstanding + Slide + Cancel, counted on the trip's *current* (post-Slide) date. Click a day to open it.
- **Pallet Allocation (Warehouse / Hybrid)**
  - *Layer 1* (bottom) pallets must have a flat top (Mix / remainder levelling applies here only) and height ≤ 130 cm. *Layer 2* (stacked on top) is **not** levelled — it only has to stay under the container height together with the bottom pallet (bottom + top ≤ container height) and weigh no more than the bottom pallet. A Mix group that was split but ends up on top is re-joined into one taller pallet when this saves a floor position.
  - Editing **Qty/Pallet** recalculates the pallet height (full pallet = master pallet height; partial = 7 cm base + layers × layer height). A height typed by hand is kept until Qty is edited again.
  - **Add Manual Pallet** opens a popup listing the Shipment Order models (Shipment Qty · already allocated · balance). Enter the Qty for each model (*เหลือ* fills the balance); 2+ models = one Mix Pallet or separate pallets. The balance is used first, otherwise the quantity is deducted from that model's last rows, so totals still equal the Shipment Qty. Rows carry the remark `Manual`.
  - **CTN.NO removed.** The first column is **Separate Type Model** (bold). One **Skid Pallet No.** column shows `No./Total` (e.g. `3/4` = 3rd of the 4 pallets of that Model); the separate *Skid Pallet Total* column was removed.
- **Simulate Layout – 3D**: one 3D View of the container (cut-away: glass near wall, corrugated far walls, open doors) — see v2.8 for the labels, camera and stacking plan.
- Tests: `tests/calc.test.js` (columns, heights, skid numbering, manual popup, Layer 1/2 rule), `tests/sim3d.test.js` (3D scene, draw order, camera, overflow). No database change.

## v2.8 – one 3D view, readable pallet numbers, stacking plan, Plan ID code
- **Delivery Board / Count/Trip use FG Ship Container Date (ETD PTM)** as the Trip date (Log Request Container Date only when a plan has no ETD). *Dashboard › Date basis* still lets you choose either date for the Plan Overview.
- **Plan ID** = `PTM-YYMMDD-M-NNN` (fixed 16 characters): company code `PTM`, the ETD date (YYMMDD), ship mode (`S` = Sea, `A` = Air, `X` = other) and a running no. that counts up through that day, e.g. `PTM-261130-S-001`, `PTM-261130-A-002`. It is created when a **new** plan is saved; editing a plan keeps its ID, and old `CLC-…` IDs are unchanged. In the cloud the next number is read from the database right before saving and a duplicate (two people saving at once) is retried with the next number. The company code is the constant `PLAN_ID_COMPANY` in `index.html`.
- **Mix Pallet running no.**: Mix Pallets are numbered `Mix Pallet 1, 2, 3 …` in the order they appear — pieces of a Mix group that was split because of the 130 cm limit get their own number (no more `Mix Pallet 1 (2)`). A group you name yourself (e.g. `Mix Special`) keeps its name.
- **Skid Pallet No.** is a single always-visible column `No./Total`; **Skid Pallet Total** was removed.
- **Stacking plan** (*Simulate Layout*): a table of every floor position showing **Layer 1 · ล่าง** and **Layer 2 · ซ้อนบน**, the pair's dimension `D × W × (H bottom + H top)`, total Gross kg and the check against the container height. Each Mix Pallet card shows its **Pallet No.** and which pallet it is stacked with. How a stacked pair is measured: D × W = the bottom pallet's base (a pair uses ONE floor position); **H = H bottom + H top** (each includes its own 7 cm skid) and must be ≤ the container's inner height (40HC 269 cm); weight = bottom + top (7 kg tare each) with the top not heavier than the bottom; Layer 1 flat and ≤ 130 cm, Layer 2 not levelled.
- **3D View** (Top / Side panels merged): drag to rotate, wheel to zoom, presets *มุมเฉียง · มองจากด้านบน · ด้านข้าง · จากประตูตู้*, *รีเซ็ตมุม*, Kraft / Model colours. **Pallet No. labels** are drawn last (nothing can cover them), placed on a spot of the pallet the camera can see, never overlap each other, and use a leader line when moved. White = Pallet No., yellow = Mix Pallet (`5` / `Mix 2`), blue = stacked pair (`▲` top / `▼` bottom), dashed = hidden from this angle (hover for model / height / weight).
- Tests: `tests/planid.test.js` (ETD trip date, Plan ID, cloud save + retry), `tests/calc.test.js` (Skid cell, Mix numbering, stacking plan), `tests/sim3d.test.js` (labels visible / not overlapping from 10 angles). No database change.

## v2.9 – Pallet Seq, Mix Pallet / Pallet เศษ, Stack, Delivery Board status, Logistics permissions
**Pallet Allocation**
- **Group Mix column removed → `Pallet Seq`** (read-only): the physical pallet number on the container floor. Rows that share one pallet (a Mix Pallet) **repeat the same Seq**, e.g. `1, 2, 2, 3`. Grouping is automatic; hand-grouping is done with *Add Manual Pallet* (popup).
- **Names**: a pallet holding **2+ models** is `Mix Pallet 1, Mix Pallet 2, Mix Pallet 3 …` (running number, no more `Mix Pallet 1 (6)/4`). A pallet that holds **one model only and is not full** is a **`Pallet เศษ`** (remainder pallet — not placed together with another model). Older plans are renumbered when they are opened.
- **Stack** = 2 pallets of the **same Model** stacked and counted as **one** pallet position: Qty/Pallet 64 with *Stack = Y* → 128 pcs = 2 pallets, one Seq. Each pallet is filled to full before the next (bottom first) and the 3D sketch draws **both pallets**. A Stack remainder larger than one pallet stays its own stacked row (it is not pushed into a Mix Pallet).
- **Mix Pallet Dimension Calculation**: *Top View 2D* became a **3D view per pallet** (drag to rotate, applies to all cards).

**Delivery Board · แผนส่ง vs ส่งจริง** – table columns: วันที่ส่ง · เวลา · คันที่ (trip order within the day, by time) · Order Type · จุดส่ง (Destination · Port) · ขนาดตู้ · Pallet · สถานะ. Status = a coloured circle + label, decided in this order: **Cancel** (dark) → **สำเร็จ** (green, delivered; shows how late if late) → **Slide** (yellow; becomes **Delay** when the new date/time has also passed) → **Delay** (red, overdue) → otherwise the preparation status: **จัดเตรียมชิ้นงานแล้ว** (blue) · **ชิ้นงานไม่พอจัดส่ง** (orange) · **ยังไม่จัดเตรียม** (grey, default). The preparation status (`จัดเตรียมแล้ว / ชิ้นงานไม่พอ / ยังไม่จัดเตรียม`) is set in the Booking dialog and stored in the plan payload (`prep`, no schema change). Container / driver / loading columns left the board (still in the Booking dialog).

**Save Loading Plan** saves, then **clears the form to New** (next plan starts empty, Plan ID empty). Open a saved plan from History / Management.

**Logistics permissions (item 9)** – role *logistics* = **create** new plans + **Slide / Cancel / prep status**; it **cannot edit a saved plan** ("1. Shipment Information (Logistics)", models, pallet allocation are read-only and a banner explains it) and **cannot edit Part & Packing Master** (Add / Edit / Delete hidden).
- New permissions `plans.create` and `plans.slide`; `plans.edit` includes both. The admin can change them per user on the Users page.
- Enforced in the database by `20261127_plans_slide_permission.sql`: the insert policy accepts `plans.edit` **or** `plans.create`, and users with only `plans.slide` change a plan through the `SECURITY DEFINER` function `plan_delivery_update(plan_id, patch)` that accepts **only** `booking, slides, cancel, prep, photoReq` (everything else is refused). The migration also updates the admin row and any logistics user still on the old template; users with hand-customised permissions keep them.
- Limit: Postgres RLS works on rows, not columns, so a user who has `plans.edit` can change every field of a plan; "Shipment Information only" cannot be separated from the rest of a plan in the database.
- Tests: `tests/logistics.test.js` (page + save paths), `tests/users.test.js` (new checkboxes / templates / constraint), `supabase/tests/plans_slide_permission_test.sql` (SQL editor; simulates 7 users, always rolls back; expected message `PLANS_SLIDE_TEST FAILED=0`).

## v3.0 – sticky header, Stack tags, Print Sketch, 3D in Booking
**Header / menu**
- Header + tab menu are **frozen** at the top while scrolling (`.topwrap`, `position: sticky`, below the pop-up dialogs). **Pioneer logo** at the left (on a white tile), title **Delivery Monitoring and CLC Container Loading**, sub title *Truckplan Delivery, Warehouse Container Loading · Logistics · Shipment*.
- The *Print Logo · โลโก้บนใบพิมพ์* card is hidden on the web page (no UI to upload / remove any more; logic kept).

**Skid Pallet No. (No./Total)** now also says **which pallet it is stacked with**: `Stack 18-19` (two different pallets – Mix Pallet, Pallet เศษ, or Stack = Y – sitting on each other; both rows show the same text, lower Pallet No. first, tooltip says which is on the bottom) or `Stack ×2` (one Pallet No. = two pallets of the same Model, e.g. 64 × 2 = 128). The tags follow the stacking plan (container type, floor capacity, *Stack Pallet* switch).

**Print Sketch เตรียมงาน** (WH Calculate → *Print Sketch*, or *✎ Print Sketch* in Delivery Booking for a saved plan): **A4 landscape, one page** – container 3D picture (pallet no. labels, ▲/▼ pairs), plan information, model colour legend, list of `Stack a-b` pairs, and **a 3D drawing of how each pallet is built** (single-model pallet, Stack = Y drawn as two pallets, Mix Pallet with its cartons). Pallets that are built the same way are merged into one drawing with `No. 1–9 ×9`, so even 40+ pallets stay on one page (the grid picks the largest drawing size that fits). Signature boxes: จัดเตรียมโดย / ตรวจสอบโดย / โหลดโดย.

**Delivery Booking dialog**
- **3D View · ภาพจำลองการจัดวางในตู้** of the plan's own pallets (drag to rotate, wheel to zoom, preset views, Kraft / Model colours) with a one-line summary (pallets, floor use, stacked pairs). Drawn from the saved plan, so the open WH Calculate form is not touched.
- The **history table was removed**. The four fields (พขร. · Sub control truck · ทะเบียน · Loading by) now **guess what you want to type**: suggestions come from earlier bookings, most used first (driver/sub truck/plate suggestions show the usual partner as a hint). Picking or completing a known **driver / plate / sub truck** fills the other **empty** fields from the latest booking that used it (never overwrites what you typed; a note says what was filled).

**Delivery Board**: date boxes are smaller (84 px, day number 19 px); the 8 KPI cards are **one row** (scrolls sideways on a narrow screen).

Internals: `s3svg()` / `pal3dSvg()` are pure renderers (scene → SVG text) shared by WH Calculate, the Booking dialog and the print sketch; `withPlanCtx(plan, fn)` loads a saved plan into the calculation globals and restores everything afterwards. No database change.
Tests: `tests/sketch.test.js` (new), `tests/delivery.test.js` (type-ahead / auto-fill).

## v3.1 – one 3D pipeline, languages, compact Booking table
**One 3D drawing pipeline (no drift between screens).** The WH Calculate form, the Delivery Booking 3D view and the Print Sketch all build their picture the same way: `prepareCalc()` (sort allocations, renumber Mix Pallets / skids, apply Mix Pallet dimensions — the exact steps `renderCalc()` runs) → `planStacking()` → `buildScene()` → `s3svg()`. For a saved plan, `withPlanCtx()` runs `prepareCalc()` on the plan's own data and `sceneOfPlan(plan)` returns `{st, sc}`; Booking and Sketch only draw that scene. A plan saved in another row order, or with a stale Mix Pallet height, therefore comes out **identical** to the open Calculate form (test: same SVG, byte for byte, in all three places; the test fails if the shared step is removed).

**Language: Standard / English / 日本語** — selector in the header (remembered per browser in `localStorage.clcLang`).
- *Standard* = the text exactly as written (Thai + English terms), nothing is changed.
- *English* / *日本語* translate what is on screen (text, placeholders, tooltips, `<title>`), `alert` / `confirm` messages and every **print window** (Shipment Slip, Print Sketch, Delivery Note) from one dictionary in `index.html` (`I18N_TH` rows `[Standard, English, 日本語]`, `I18N_EN` rows `[English label, 日本語]`). A MutationObserver translates content as the app renders it, so nothing needs to be re-rendered.
- Never translated: Plan IDs, Model codes, names / remarks typed by users (they are not in the dictionary). `<option>` labels are translated but their **values stay** (`Sea`, `Air`, …) so saved data does not depend on the language.
- To add or fix wording, edit the dictionary rows (longest text wins; keys shorter than 4 characters only match a whole word). Test `tests/lang.test.js` fails if any Thai is left on any page / dialog / print document in English or 日本語. Japanese wording is a first draft written for warehouse / logistics use — have a Japanese-speaking colleague review it.

**Delivery Booking table** is compact like Loading History: one line per cell (two where a sub-line helps), no words broken in the middle (Plan ID, name, Delay chip), *Loading by* moved under *Loading date · time*, fits a ~1320 px screen without sideways scrolling.

**Header / dialogs**: removed the *V2* badge (and "v2" in the page title), the **🖼 Print logo** button on Delivery Booking, and **🔧 ตรวจ R2** in the photo section.

**Official URL**: page title / description / tab icon / theme colour / `noindex` added. A company URL needs a company domain — see `docs/OFFICIAL_URL.md` (DNS `CNAME` → GitHub Pages custom domain, and the Supabase Auth URL / R2 CORS settings that must change with the origin). No `CNAME` file is committed on purpose.

No database change in v3.1. Tests: `tests/lang.test.js` (new), `tests/sketch.test.js` (one-pipeline consistency), `tests/delivery.test.js`.

## v3.2 – complete Print Sketch, one default camera, dd/mm/yyyy
**Print Sketch now shows everything.** A4 landscape, laid out for reading:
- **Container picture** (top-left) drawn by the shared `s3svg()` with the **same default camera as WH Calculate and Booking: yaw −24° / pitch 37°** (`S3_CAM`), and the pallet labels **1.5× bigger** on paper (`SK_LS`; `s3svg(…,{labelScale})`). Label placement now pulls every candidate position inside the picture *before* testing overlaps, so labels pushed against the edge no longer land on each other (this also helps the on-screen views). Apart from the label size, the picture is byte-for-byte the Calculate picture (tested).
- **Top-view floor plan** of the container (front left, door right): every position with its Pallet No., `▲/▼` for a stacked pair, `Mix n` / `เศษ` tags, `Stack ×2`.
- **Layer-by-layer card for every pallet type** (identical pallets are merged: `No. 2–4 ×3`): picture + Model × pcs × ctn, height, weight, Stack tag, and the layers — `Layer 1–4 · 4 ctn/layer · 61.9×42.8 ×2 + 42.8×61.9 ↻ ×2 cm`. Mix Pallet / Pallet เศษ(Mix) use the numbers of *Mix Pallet Dimension Calculation* (`calculateMixPalletLayouts()`); a single-model pallet uses the Part Master rule the app already uses for its height (layers = round((Pallet H − base) ÷ Carton H), cartons per layer = cartons per pallet ÷ layers; a Stack = Y position lists the bottom and top pallet). Cartons in the layers always add up to the pallet's cartons (tested).
- **One sheet when it fits** (11 pallet types / 23 pallets fit one sheet); otherwise the cards continue on the next sheet(s) — a card is as tall as its text (never clipped), signatures only on the last sheet. Tested with 4, 11 and 30–45 pallet types in headless Chrome (no sheet overflows).

**Every Model is named in the picture (a container with many Models no longer reads as one item).** The pallet labels in the 3D container (WH Calculate, Booking and Print Sketch — one renderer) now carry the Model: `6` / `2269ZY ×2` (Pallet No. + short Model code; `เศษ 1259ZY` for a remainder pallet; `Mix 1` / `3 Model` for a Mix Pallet; stacked pairs `▲ 19 · 2459ZY` / `▼ 18 · 1259ZY`). The short code is the part before `/` with the family prefix dropped (`AVH-2269ZY/XNJP` → `2269ZY`); it keeps the prefix or the full code only when two Models would otherwise look the same (`modelShortFn`). Labels are placed by a nearest-first ring search, so longer labels still never cover each other. The Print Sketch also names the Model in every floor-plan cell and lists **each Model with its quantity and the Pallet Nos. it is on** (`AVH-1969ZY/XNJP · 448 pcs · No. 2–4, 23`). Test `tests/realplan.test.js` uses the real saved plan CLC-1795687867851 (6 Models / 23 pallets).

**Dates are shown as dd/mm/yyyy everywhere** (screen, every table, tooltips, Slide history, Shipment Slip, Delivery Note, Print Sketch, all three languages) through one helper `dmy()`. Stored values stay `yyyy-mm-dd` (sorting, comparing, Plan ID, Supabase rows are unchanged).
- **Date boxes** (Request / ETD, Booking and History filters, Loading date, Slide date, Delivery Board day) are no longer the browser's native date field (it shows mm/dd/yyyy or a Buddhist year depending on the browser). Each is a text box that shows `dd/mm/yyyy`, adds the slashes while typing, accepts a pasted `yyyy-mm-dd`, marks an impossible date (31/02/2026) red, and has a 📅 button that opens the calendar. Its `.value` is still `yyyy-mm-dd`, so no other code changed; a half-typed date never reaches a page's own `onchange`.
- Test `tests/dates.test.js` scans every page, dashboard grouping, Booking dialog and print document in Standard / English / 日本語 and fails if any `yyyy-mm-dd` is still visible.

No database change in v3.2. Tests: `tests/dates.test.js` (new), `tests/sketch.test.js` (layers, floor plan, pagination, camera / label consistency), `tests/delivery.test.js`, `tests/lang.test.js`.

## v3.29 – the site address moves to the GitHub Organization `ptm-warehouse`

The address contained the personal GitHub account name (`nattapongfc11-max.github.io/…`). GitHub Pages addresses are always `<owner>.github.io/<repository>`, so the name can only change by moving the repository to a new owner: the Organization **ptm-warehouse** → `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/`.

- **The code now works on both addresses** (no address is hard-coded any more): the link in the sign-up confirmation e-mail returns to the page the app is running on (`clcSiteUrl()` in `supabase.js`), and the Edge Functions `users` and `photos` accept both origins (`https://nattapongfc11-max.github.io` and `https://ptm-warehouse.github.io`). Manifest and Service Worker use relative paths and need no change.
- **Not done by code (owner steps):** create the Organization, transfer the repository, Supabase URL Configuration, Cloudflare R2 CORS, redeploy the two Edge Functions (or set their `ALLOWED_ORIGINS` secret) — the ordered checklist is in `docs/OFFICIAL_URL.md`.
- Tests: `signup` (the e-mail link returns to the current address, old and new), `photos` / `createuser` (new origin allowed, foreign origin refused).

No database change in v3.29.

## v3.28 – Pallet Allocation: Pallet Dimension Calculation + 3D for every pallet · one "Print Slip & Sketch" button · column / box sizes · Mix gross once · Net kg on the Slip · full-width page

Requested on WH Calculate (Shipment Order Record) · 3 Pallet Allocation.

- **"Mix Pallet Dimension Calculation" → "Pallet Dimension Calculation".** It now has a card (Layer table + 3D picture, drag to rotate) for EVERY physical pallet in Pallet Seq order, not only Mix pallets / Pallet เศษ: a full pallet or a part pallet of ONE Model is laid out layer by layer with the same layer packer, using the same cartons-per-layer figure as its height and its Sketch (`soloPalletGroups()`); a Stack = Y position of one Model gives 2 cards (bottom, top). Hide / Show Pallet Dimensions hides / shows all cards. When a Part Master record does not add up (e.g. DMH-Z5350BT02/XNCS: 142 cm vs 13 + 3 layers x 35.5) the card says so; the pallet H in the allocation row is not changed.
- **One button "Print Slip & Sketch"** (replaces "Print Shipment Slip" and "Print Sketch"): one click opens ONE print window / one PDF with the Shipment Detail Slip (A4 portrait) followed by the Loading Sketch (A4 landscape, 1 or more pages; named page `@page sk`). A Carton load has no sketch and still prints the slip only (its own button). `printShipmentSlip()` / `printSketch()` still exist; the Print Sketch button inside Plan Detail and the Booking dialog is unchanged.
- **Column "Separate Type Model" → "Model"**; the Model box is wider (200 px) and the Pallet D × W × H boxes are wider (60 px) so a whole code / number shows.
- **Gross Weight of a Mix pallet** is shown once: the total of the pallet on its FIRST row, blank on the next rows of that pallet (screen and Slip; Net stays per row; every total is unchanged).
- **Shipment Detail Slip:** new **Net kg** column (before Gross kg) and the total Net kg in the TOTAL row.
- **Full screen:** the page content is no longer limited to 1360 px; it uses the whole screen width.
- Test: `tests/ui328.test.js`; older tests follow the new header / column / button names (calc, slip319, sketch, nav320).

No database change in v3.28.

## v3.27 – PTM-261203-S-006: one "cartons per layer" figure for the height and the drawing

Reported on PTM-261203-S-006: the system calculated 4 cartons per layer (a 206.5 cm pallet) but 6 really fit on one layer.

- **Cause.** For a one-Model pallet the app took the cartons per layer from the Part Master only: (Qty/Pallet ÷ pcs per carton) ÷ layers. DMH-Z5350BT02/XNCS says 72 pcs = 18 cartons on a height of 142 cm = 4 layers of 35.5 cm, i.e. 4.5 cartons per layer. The height used 4.5 (23 cartons → 6 layers = 13 + 6 x 35.5 = 206.5 cm), the drawing rounded it to 5 (Layer 1–4 x 5, Layer 5 x 3), while the packer on the 110 x 110 pallet puts 6 of that 53.7 x 34.4 cm carton on a layer (2 x 3, no overhang): 6 + 6 + 6 + 5 = 4 layers = 155 cm.
- **Now one figure for both** (`pmPerLayer()`): the Part Master figure when it is a whole number (every consistent record is unchanged); when it is not (4.5), what the carton allows on the pallet, never below the Part Master average. S-006 = 92 pcs on one pallet → H 155 cm, "Layer 1–3 · 6 ctn", "Layer 4 · 5 ctn".
- **`pmBaseMissing()`** (v3.26 "load only" rule) now also requires the record to hang together; 142 = 4 x 35.5 with 4.5 cartons per layer is not treated as a load-only height, so no 13 cm is added to it.
- **Part Master is not changed.** DMH-Z5350BT02/XNCS (and DMH-Z5350BT02/XNRC, also 72 pcs on 142 cm) should be checked by the warehouse: 72 pcs = 18 cartons vs 96 pcs = 24 cartons (4 layers x 6, the same carton on sibling records) and the pallet height. A full standard pallet of such a record still uses the Part Master height until it is corrected.
- Saved plans keep their stored heights until their rows are recalculated (open the plan, change / re-enter a Qty/Pallet, Save).
- Test: `tests/perlayer327.test.js`.

No database change in v3.27.

## v3.26 – PTM-261203-S-005: Layer 3 laid as a Pinwheel · the 13 cm pallet added to a "load only" Part Master height

Reported on PTM-261203-S-005 (Manual Mix of 4 Models, 24 cartons, plus Full pallet 1 of DEH-S4250BT/XNGS).

- **Layer 3 = Pinwheel (like the FH-S725BT x 8 photo).** The incomplete TOP layer of that pallet (S5250 x 5 + S4250 x 1 + FH x 2) was drawn as "Zones" (blocks side by side). It is now four arms turned around the centre: arm 1 = S4250 + S5250, arm 2 = S5250 x 2, arm 3 = S5250 x 2, arm 4 = FH x 2. Same height (133.9 cm), every carton placed, nothing hangs over the pallet, and the layer is smaller (107.2 x 104.4 cm instead of 112.8 x 104.4).
  - New `mixClassPinwheels()`: the arms of one pinwheel may be different carton sizes; Models with the same carton size share arms. It is only tried for the layer that takes ALL the cartons left (the top layer), for 4 to 16 cartons, and only when the play between two arms is at most 5 cm (`MIX_PIN_GAP`); otherwise the old patterns apply. Full layers are not changed (Layer 1 stays a Column of X7850 x 8, Layer 2 the FH Pinwheel).
  - The area comparison of two layouts now ignores float noise (0.5 cm²) so that the next rules (symmetry, void, overhang) decide.
- **13 cm pallet added to a "load only" height.** A Part Master pallet height normally includes the 13 cm pallet (13 + layers x carton height). DEH-S4250BT/XNGS holds 129.9 = 3 x 43.3 (the cartons alone), so Full pallet 1 showed 130 cm. `pmBaseMissing()` recognises such a record (height = whole layers within 0.5 cm and NOT 13 cm + whole layers, a real pallet size >= 60 cm) and the calculation adds the 13 cm: **129.9 -> 142.9 cm**. A partial pallet of that Model is now 13 + n x 43.3 (before: 13 + n x 38.97).
  - **Part Master is not changed.** Records where the 13 cm is already inside (about 1,400 of them), loose-carton records (pallet = the carton) and heights that match neither pattern (about 2,100) are used exactly as before.
  - Saved plans keep their stored heights until their rows are recalculated (open the plan in Shipment Order Record and change / re-enter a Qty/Pallet, then Save).
- Test: `tests/s005v326.test.js` (the real S-005 cartons, the rule, the app flow); the shared test fixtures with a 125 cm pallet now use 28 cm cartons (13 + 4 x 28 = 125) so they stay "13 cm included".

No database change in v3.26.

## v3.25 – Weights and dimensions are shown as whole numbers

Weights (kg) and dimensions (cm) no longer show decimals in the plan screens and print documents: 61.9 × 42.8 cm is shown as 62 × 43, 133.9 cm as 134, 788.4 kg as 788.

- **Display only.** Part Master values, allocations and saved plans keep their exact decimals, so every calculation (layers, heights, fit checks, container length, payload) is unchanged. A Pallet D / W / H box shows the rounded number, and what you type in it is stored exactly as typed.
- **Where.** WH Calculate (Pallet Allocation, Summary, Mix Pallet panel, Carton Allocation / Carton Auto, 3D labels), Plan Detail, Shipment Slip, Print Sketch, Delivery Note, Delivery Booking and the Stack table. One helper `fmtI()` (and `rdI()` for input boxes) does it.
- **Kept with decimals on purpose.** CBM (m³), percentages, quantities, the Net kg/PC unit weight and the Part Master list (master data, so a wrong 0.1 cm is still visible there).
- Test: `tests/round325.test.js` (helpers, the allocation table and its input boxes, Summary, Slip, Print Sketch, Plan Detail, Mix panel, Part Master list unchanged); `tests/sketch.test.js` now expects the footprint as 62×43.

No database change in v3.25.

## v3.24 – Mix Pallet: the incomplete layers on top are merged into one layer (height gap > 8 cm allowed)

Reported case (PTM-261203-S-005, a Manual Mix Pallet of 4 Models, 24 cartons): Layer 3 held 6 cartons of 43.3 cm and Layer 4 only 2 cartons of 34.3 cm, so the pallet was 168.2 cm high, although all 8 cartons fit on ONE layer (placing them by hand works). The 8 cm rule ("cartons of one layer differ in height by 8 cm at most") kept them apart because 43.3 − 34.3 = 9 cm.

- **Top layer exception.** The incomplete layers always end up on TOP of the pallet and nothing stands on them, so a shorter carton there only leaves air above it. When **all** the incomplete layers fit together into **one** layer, they are merged into that one layer even if the carton heights differ by more than 8 cm (the layer is as high as its tallest carton).
- Only ONE resulting layer is accepted. If they would need two layers, nothing changes (the lower one would carry a layer again, so the 8 cm rule still applies there). Full layers and layers within 8 cm are packed exactly as before.
- Such a pallet is marked "ชั้นบนสุดสูงไม่เท่ากัน · ซ้อนเป็นตัวบนเท่านั้น" (top layer uneven · can only be the top of a stack): no Pallet is stacked on it. The layer row shows the "สูงต่าง N cm" chip with an explanation.
- The reported pallet: 4 layers / 168.2 cm → 3 layers / **133.9 cm** (X7850 × 8 · FH × 8 · S5250 × 5 + S4250 × 1 + FH × 2 on top). Still above 130 cm, so an automatic group would still be split into two pallets; a Manual "1 Physical Pallet" stays one pallet with the warning.
- Test: `tests/toplayer324.test.js` (the real cartons, the cases that must not change, the Mix card in Standard / English / 日本語).

No database change in v3.24.

## v3.23 – Mix Pallet: same / similar carton size first

Before, every remainder pallet (Pallet เศษ) of the plan was put into ONE Mix group and then cut by height, so cartons of different sizes were mixed even when a same-size partner existed.

- **Same / similar size first.** Remainders whose cartons have the same or a similar size share a Mix Pallet. Similar = every side within **3 cm or 8 %** (D and W may be swapped, a carton turned 90° is the same size).
- Inside a same-size group whole Models are kept together on a pallet (no Model cut into pieces) when that needs no more pallets than cutting the group by height; otherwise the group is cut by height as before.
- **Then other sizes.** A remainder with no same / similar size is mixed with the **nearest** other size, as long as the Mix Pallet stays within 130 cm; if nothing fits it stays alone (Pallet เศษ).
- Applies when the plan is calculated (Recalculate, Actual WH Qty, adding / pasting Models) and when a Stack setting changes. Manual pallets and a Manual Mix Pallet are never regrouped.
- Example: S4250 + S5250 + X7850 (28.2 × 46.4 × 43.3) form one Mix Pallet; FH (29 × 50.8 × 34.3) stays on its own because together they would be 168 cm.
- The rule is shown in the Mix Pallet Dimension Calculation panel. Test: `tests/mixsize323.test.js`.

## v3.22 – a Manual Mix Pallet stays ONE pallet

When several Models were put on one pallet with **＋ Add Manual Pallet Row → รวมเป็น Mix Pallet เดียว (1 Physical Pallet)**, the 130 cm rule for automatic Mix groups split it again into Mix Pallet 1, 2 … (e.g. 4 Models, 24 cartons ≈ 168 cm became two pallets).

- A Manual Mix Pallet is now locked as **one** Physical Pallet (`mixLock`); it is never split automatically, also after Recalculate, Actual WH Qty or a typed Qty/Pallet.
- If it is taller than 130 cm the page keeps it as one pallet and warns: a toast when it is added, and the Mix Pallet card says "Manual · 1 Physical Pallet not split automatically · above 130 cm (check the container height / stacking)". The pallet is still checked against the container height; Save stays allowed when it fits.
- Automatic Mix groups (remainder pallets) are split above 130 cm exactly as before. **Clear Manual Pallets** returns to the automatic arrangement.
- "Separate pallet per Model" mode is unchanged. Test: `tests/manualmix322.test.js`.

## v3.21 – Manual Pallet keeps its quantity when the plan is recalculated

A pallet set by hand is now **locked**. Before, any recalculation (Recalculate, typing an Actual WH Qty, adding a Model, pasting from Excel, changing a Stack) rebuilt every pallet from the Part Master and the quantity typed into a Manual pallet was lost.

- **Manual pallets** = rows made with **＋ Add Manual Pallet Row**, or any row whose *Qty/Pallet* is typed in the table (the cell is marked orange). Old saved rows with the remark "Manual" count too.
- On every recalculation the Manual pallets are kept exactly as set; the automatic pallets only take the **remaining quantity** of each Model (Shipment Qty − Manual qty), so each Model total still equals its Shipment Qty. Net / Gross / cartons / height follow the Manual quantity.
- A Manual pallet on a **Stack = Y** Model above one pallet's capacity is now a stacked pair (Stack = Y, taller), as the automatic pallets are.
- A Manual **Mix Pallet** keeps its group; the automatic remainder group never takes the same name.
- If the Manual quantity of a Model is more than its Shipment Qty, nothing is dropped; the automatic pallets get 0 and a warning is shown.
- New button **↺ Clear Manual Pallets** (shown only while a Manual pallet exists): removes all Manual pallets and arranges the plan again from the Part Master.
- Test: `tests/manual321.test.js`.

## v3.20 – menu order · "WH Calculate" is now "Shipment Order Record" · Net / Gross weight per Pallet

- **Menu order:** ▦ Dashboard · ▤ Shipment Order Record · ◫ WH FG · Dimension · ☑ Logistics · Schedule · ⛟ Delivery Booking · ◷ Loading History · ◈ Management Overview · ▣ Part & Packing Master · ⌖ Destination-Port · 👥 Users (admin). Only the order of the buttons changed – page ids, permissions and links are the same.
- **Renamed ▤ WH Calculate → ▤ Shipment Order Record** (menu, page heading, the Plan Detail button *เปิดใน Shipment Order Record*, Loading History subtitle, EN / 日本語). The *WH Calculate Qty* column of Shipment Model Input is a different thing and keeps its name. Older README sections below still say "WH Calculate" for this page.
- **Pallet Allocation weights (Shipment Order Record, Pallet loading):** **Net Weight kg/Pallet** (น้ำหนักชิ้นงาน = product weight) and **Gross Weight kg/Pallet** (น้ำหนักชิ้นงาน+Pallet). The third weight column **Gross incl. Tare is removed**: the Gross column now shows what that column showed – the Part Master Gross Weight/Pallet pro-rated to the row's qty **plus the 7 kg Pallet** (one Pallet per physical pallet; a Mix Pallet carries it on its first row only). Nothing in the calculation changed, so Container Summary (Net / Gross / Tare Applied), the Slip, Plan Detail, payload and stacking checks give the same numbers; the column now adds up to Total Gross Weight.

No database change in v3.20. Tests: `tests/nav320.test.js` (new). Service-worker cache `clc-shell-3.20.0` – hard-refresh (Ctrl+Shift+R) once after the deploy.

## v3.19 – Plan Detail shows the Slip's Pallet Allocation Detail · Shipment Detail Slip on ONE A4 page

**WH FG · ยืนยัน Dimension → Plan Detail → Pallet Allocation Detail.** The table is now the one printed on the Shipment Detail Slip: *No. · Model No. · Stack (Y · Stack ×2) · Qty/Pallet · Pallet Seq · Pallet No. · D × W × H · Gross kg · Remark* (**Pallet เศษ** / **Mix Pallet N** badges + the remark typed on the Model), colour-banded per Model, with a **TOTAL** row (qty · pallets · CBM · gross). Slip and Plan Detail call the same builder (`allocDetailHtml`) and the same style text (`ALLOC_CSS`), so they cannot drift apart. The old Plan Detail columns (Packing Model, Net, Gross / Pallet) are not shown any more. Carton plans keep the Carton Allocation table.

**Shipment Detail Slip fits one A4 page.**
- Compact page: smaller logo/heading, **Shipment Information in 2 rows of 9 tiles** (Plan ID tile dropped – it is the big code in the header; label is now *Delivery Time (UTC+7)*), tighter Shipment Model Detail, Remark and signature block.
- **Type size follows the rows.** `slipFitTier(models, pallet rows)` picks the biggest of 6 steps whose page height fits 277 mm: row type 13 / 12 / 11 / 10 / 9 / 8 px (Model Detail 10.5 → 8 px). Examples: 8 Models / 15 rows = 13 px · 7 Models / 20 rows = 12 px · 8 / 25 = 10 px · 12 / 30 = 9 px · 8 / 45 = 8 px. The heights (`SLIP_FIT`) were measured in Chrome's print layout and follow a straight line exactly (height = base + Models × m + rows × a).
- The print window re-measures the real page when it opens (`SLIP_FIT_JS`) and steps further down if a long Remark or Description wrapped – so a slip never spills a few lines onto page 2. Beyond ≈ 50 pallet rows even the smallest step is too tall and the table continues on page 2 with its header repeated.
- Carton plans use the same table style and steps.
- If you change the Slip CSS, re-measure `SLIP_FIT` (print 3 sizes of plan to PDF in Chrome and fit the page height); the print-window check keeps the output safe in the meantime.

No database change in v3.19. Tests: `tests/slip319.test.js` (new), `slip318` / `plandetail` / `loadingtype` updated. Service-worker cache `clc-shell-3.19.0` – hard-refresh (Ctrl+Shift+R) once after the deploy.

## v3.18 – Shipment Detail Slip: Remark column, larger Pallet Allocation, no Stack Pallet · delivery date from Logistics Firm

**Pallet Allocation Detail (Slip)**
- **Remark column** per pallet row: a coloured badge **Pallet เศษ** (remainder pallet) or **Mix Pallet N** (every row of the same Mix Pallet carries the same number), plus any Remark typed on the Model. The badges come from the same `palletInfoOf()` that draws the "Pallet เศษ / Mix Pallet N" chips in WH Calculate, so the Slip and the screen cannot disagree. EN / 日本語 print the badge in English (`Remainder pallet`, `Mix Pallet N`); typed remarks are printed as typed.
- **Larger type** for readers over 40: the section title is 17 px and the table is 12.5 px (was ~10 px), with taller rows; Model No. never wraps. Plans with more than 14 / 20 rows step the size down (`sm1` / `sm2`) so the table still fits A4 and the header repeats on page 2.
- **Shipment Information is compact** (smaller tiles and the KPI strip) to give the room to the allocation table.
- **Stack Pallet section is no longer printed** on the Slip. The **Stack** column of the allocation table (`Y · Stack ×2`, ▼ / ▲ tags) is kept, so the stacking is still visible row by row.

**Delivery date ("วันที่ส่ง")**
- The date shown as delivery / ETD PTM is the **Logistics Confirm Schedule (Firm)** = the first Forwarder round's ETD PTM Date + time. The *Log Request Container Date* (`#reqDate`) is **no longer used as a delivery date** – it stays on the Slip only as "Request date".
- If Logistics has not confirmed, the plan shows the status **Wait Log Confirm Schedule** (Slip ETD cell, Print Sketch, Booking list, Plan Detail, history) and Delivery Time prints `-`.
- **Delivery Board:** plans without a confirmed date are not placed on any day; they appear in a new **Wait Log Confirm Schedule** group (new legend status, counter and upcoming chip). Saving a plan with no confirmed date shows a toast explaining it.
- Kept on purpose: plans saved before v3.10 that only have the old `etd` field keep using it as a fallback; Delivered / Cancelled plans without a date are not listed as waiting; the **Plan ID** date code (`planIdDay`) and the "Requested ETD PTM" text in the Forwarder Booking Request e-mail are unchanged.

No database change in v3.18. Tests: `tests/slip318.test.js` (new), `tests/delivery.test.js`, `tests/planid.test.js`, `tests/layout35.test.js` updated for the new rules. Service-worker cache `clc-shell-3.18.0` – hard-refresh (Ctrl+Shift+R) once after the deploy.

## v3.17 – app icon with the Pioneer logo

The CLC app icon (desktop / home-screen shortcut, install dialog, notifications, browser tab PNG) now carries the **Pioneer wordmark** in white above the container panel; the container panel and the letters **CLC** are unchanged in colour (brand red `#A90533`, yellow strip).

- Files: `icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` (full bleed, artwork inside the 80 % safe zone), `apple-touch-icon.png` (180 px, iOS rounds the corners itself) and `icon-32.png`. File names and `manifest.webmanifest` are unchanged.
- Source: `icons/icon-source.svg` (vector, text already converted to paths). To rebuild every PNG from the design: `python3 icons/build-icons.py` from the repo root (needs Pillow, fontTools and `rsvg-convert`); the wordmark is read from `PIONEER_LOGO` in `index.html`.
- Installed apps: the new version (3.17.0) re-downloads the icons. Chrome / Edge refresh the icon of an installed app by themselves after the next start (it can take a day); if the desktop shortcut still shows the old icon, uninstall the app (⋮ → *Uninstall CLC*) and install it again. Android / iOS: remove the icon from the home screen and add it again.
- The small inline SVG favicon of the browser tab (letters CLC only) is unchanged: the wordmark is not readable at 16 px.

Tests: `tests/pwa.test.js` reads the pixels of the icons (white wordmark above the container panel on every icon, transparent / full-bleed corners, safe zone).

## v3.16 – Carton: Auto only (Basic v3.13 and the Loading Standard removed) · payload blocks Save

**Carton is now calculated by Auto and nothing else.** The *Carton calculation rule* selector and the whole **Loading Standard (CLC-STD-1.0)** panel (inputs, ten validations V1–V10, result card) and **Basic (v3.13)** were removed from WH Calculate → Carton. What stays:

- the Carton Allocation table, the **Carton Auto layout** result (length used / free, floor filled %, holes %, loading order from the head, 3D blocks) – unchanged from v3.15;
- the *Max carton layers* field and the collapsed **Optional limits per Model** (carton may be turned, max layers, BCT, safety factor) – they only lower the layers Auto uses; empty = not used;
- the door check and the container payload, now read from a small built-in table per container type (`CARTON_CONT`: 20 GP 28,180 kg · 40 GP 28,750 kg · 40 HC 28,600 kg payload; 45 HC / Other have no record → no door / payload check).

**Save is blocked in two cases** (the *Save Loading Plan* button is disabled and the message says why):

1. the cartons do not fit the **container length** (as before – the message says how many CTN have no room);
2. the **gross weight is above the container payload** (new in v3.16; in v3.15 it was only a red note). The status line and the Auto result card show *Gross weight above the container payload · Save is blocked* with both figures.

**Plans already saved.** Nothing in the database changes. A plan saved with Basic, with the Loading Standard (v3.14) or before v3.15 **opens with Auto** and is recalculated – its layout and length can differ from what it showed before. Its stored `summary` (CTN, weight, CBM, length used) stays as it was until the plan is saved again. From a Loading-Standard plan only the per-Model limits (carton may be turned, max layers, BCT, SF) are kept (read from `p.loadStd.skus`); every other Standard input (clearances, reserves, equipment, securing, position, container plate …) and `p.summary.std` are ignored. New and re-saved Carton plans store the limits in `p.cartonLimits` (only when something was typed) and the result in `p.summary.auto`; `p.cartonRule`, `p.loadStd` and `p.summary.std` are no longer written.

Tests: `tests/cartonauto.test.js` (engine + Auto-only WH Calculate, payload blocks Save, old plans, languages) and the Carton part of `tests/loadingtype.test.js`; `tests/loadstd.test.js` and `tests/loadstd-ui.test.js` were removed with the Standard.

## v3.13 – Calculated Loading Type: Pallet / Carton

> **v3.16:** the *Carton* rules below (rows laid one Model after another = "Basic") were replaced by Carton Auto. The Pallet / Carton selector, the carton data, the weights / CBM rules and the Save block over the container length are still valid.

Section 3 of **WH Calculate** has a new selector **Calculated Loading Type**:

- **Pallet** (default) – the existing logic, unchanged (pallet allocation, Mix Pallet, Stack, 7 kg tare per physical pallet, floor positions, pallet 3D). Plans saved before v3.13 are Pallet plans.
- **Carton** – the cartons are loaded loose on the container floor, **without pallets**.

Carton rules (all figures come from Part Master carton data):

| Item | Rule |
|---|---|
| CTN | qty ÷ Qty/CTN, rounded up (a part-filled last carton counts as a carton) |
| Net weight | Net kg/PC × qty |
| Gross weight | Net + packing weight of every carton (Gross kg/CTN − Net kg/CTN); **no Pallet Tare** |
| CBM | CTN × carton D × W × H |
| Fit in the container | cartons stand upright (carton H vertical), the base may be turned; rows run across the width, Models follow one another from the head of the container; per Model the orientation that uses the least length wins; layers = container height ÷ carton H (or the optional **Max carton layers**) |
| Over the length | the Save button is blocked and the message says how many CTN have no room (same idea as the pallet floor check) |
| Not used | pallet size, Stack, Mix Pallet, pallet stacking, the pallet auto-stack |

A Model without carton data in Part Master is flagged and left out of the length check (Save stays allowed). The last row of a Model counts as a whole row, so the length is a safe estimate. Switching Pallet ⇄ Carton never loses pallet data: the Carton view is calculated from the Models.

What changes with the type: the Allocation block (Carton Allocation table), Container Summary (Physical Pallet 0, Tare 0 kg), Simulate Layout (3D block per Model, red blocks outside the container for what does not fit), saved plan (`loadingType`, `cartonMaxLayers`; `summary.pallets = 0`, `tare = 0`, `ctn`, `lenUsed`, `lenCap`), **Plan Detail** (Carton Allocation), **Shipment Slip** (Carton Allocation Detail), **Delivery Note** (Carton column), Booking Request text and the plan lists (Pallet column reads "Carton"). **Print Sketch** is Pallet only. No database change (the type travels inside the plan payload / summary JSON); `supabase.js` is unchanged. Test: `tests/loadingtype.test.js`.

## v3.15 – Carton Auto · standard Pallet patterns

> **v3.16:** Auto is now the only Carton rule (the *Basic* and *Loading Standard* options mentioned in part 1 were removed) and a gross weight above the payload blocks Save. Part 2 (Pallet patterns) is unchanged.

**1 · Carton: "Auto" (the new default, nothing to enter).** *Carton calculation rule* now offers **Auto · Basic · Loading Standard**; a **new** Carton plan starts with Auto. Auto uses only the Part Master data (carton D × W × H, Qty/CTN, gross kg) and simulates the loading:

- the **biggest carton (volume) goes first, innermost against the head of the container**, then the next biggest – whatever the order of the Models in the shipment;
- every Model stands **upright, all its cartons facing the same way**, in as many layers as the container height and the door allow (the *Max carton layers* field, a declared layer cap or BCT ÷ SF only lower this – they sit in a collapsed **Optional limits per Model** block);
- cartons are placed as **stacks**; each stack goes to the free corner nearest the head, so the strip beside a wall, the end of a half-built wall and every pocket is **filled before the load grows towards the doors**. The direction of each Model and the way of starting it (into the pockets / behind the last block) are tried; the **shortest load with the fewest holes** is kept. Same data = same layout (no clock, no random);
- result: length used / free, **floor filled %, holes inside the load %**, volume, gross weight against the container payload (type default), centre of the load, the loading order with the zone of every Model measured from the head, and a 3D picture of straight blocks (labels show Model, CTN and zone). Cartons that do not fit are shown outside the container; **over the container length blocks Save** (as before). A gross weight above the payload is a red note, Save stays possible.
- Auto is never longer than loading the Models one after the other (Basic, v3.13): about 15 % shorter on 200 random shipments.

Engine: `/*CARTONAUTO-BEGIN*/ … /*CARTONAUTO-END*/` in `index.html` (pure, mm). **Basic** (v3.13) and **Loading Standard** (v3.14) are unchanged and still selectable. The rule is stored in the plan (`p.cartonRule`); plans saved **before v3.15 open with Basic**, so their numbers do not change. The result is in `p.summary.auto`. No database change.

**2 · Pallet: standard patterns.** A Pallet layer is now built from straight blocks of identical cartons in a standard pattern – **Column** (one block), **Split** (2–3 blocks, one turned 90°), **Pinwheel** (4 blocks around the centre) or **Zones** (one block per Model when Models are mixed) – never staggered or free-form. Every second full layer is **turned 90° (Pinwheel: mirrored)** so the cartons cross the joints of the layer below; an incomplete layer is one compact block in the middle; the Mix Pallet card shows the pattern and interlock chips. Counts per layer, the 116 cm envelope, heights and the even-layer rule are as in v3.6–v3.12. Tests that encoded the old donut / free-gap behaviour were updated on purpose.

Limits: Auto places cartons upright only (no lying cartons) and never stacks one Model on top of another; the open height above a short stack is not used. Use the Loading Standard rule for clearances, weight reserve, centre-of-gravity and securing checks.

Tests: `tests/cartonauto.test.js` (hand-calculated engine cases, 200 random plans, WH Calculate, save / reopen, old plans, languages) and `tests/palletpattern.test.js`.

## v3.14 – Carton Container Loading Standard (rule set CLC-STD-1.0) — *removed in v3.16 (history only)*

> **Removed in v3.16.** The Loading Standard, the *Carton calculation rule* selector and the files `tests/loadstd*.test.js` no longer exist; Carton is calculated by Auto only. The text below is kept as a record of what v3.14 did.

Implements the engineering document *CLC World-Class Carton Container Loading Standard* in **WH Calculate → Carton**. A new selector **Carton calculation rule** chooses:

- **Basic** (default) – the v3.13 length check, exactly as before.
- **Loading Standard** – layers and orientations follow the standard and the plan is checked by ten validations (V1–V10), each PASS / WARNING / FAIL with a reason code `V<nn>-<P|W|F>-<nnn>`.

What the Standard does (all in `index.html`, between `/*LOADSTD-BEGIN*/` and `/*LOADSTD-END*/`: one pure engine, mm and kg, no DOM):

| Area | Rule |
|---|---|
| Orientation (Section 6) | per Model: *upright, no turn* · *upright, base may turn* · *any* (six orientations) · *not set* = the recorded orientation only. A carton must pass the **door** (width × height), not only the interior. |
| Layers (F5) | `min(floor(height ÷ carton height), declared max layers, n_BCT)`, `n_BCT = floor(BCT ÷ (SF × m × g)) + 1`, g = 9.80665. **No BCT or SF = top of stack only (1 layer)**; a turned carton is top of stack only (BCT is for the upright carton). |
| Quantity levels (F1–F6, F10) | theoretical (report only) · geometric (P1 one orientation, P2 column-mixed) · weight-limited `floor((P − dunnage − securing − reserve) ÷ m)` · strength-limited · **final = the smallest** |
| Validations | V1 dimension fit · V2 door · V3 payload · V4 max gross · V5 stacking (load path from the real layout) · V6 floor load / forklift axle · V7 mass split (60 %) · V8 centre of gravity (5 % / 10 %, CG height) · V9 securing · V10 loading sequence. Overall = the worst result. |
| Missing data | a field left empty is **not set**: the check says so and can never return PASS. **No default** exists for clearance, payload reserve, BCT, safety factor, road / terminal / vessel limit, equipment or securing. An entered 0 is a value. |
| Container record | type default (20 GP / 40 GP / 40 HC: tare, rating, door) until the unit's own plate is entered and ticked. 45 HC and *Other* have no master data → payload unknown → V3 / V4 FAIL until the plate is entered. |
| Position | *from the closed end* (as the standard's examples) or *centred in the length*: position alone can change a FAIL into a WARNING (Section 14, Example C). |

Pallet mode, the 7 kg pallet tare and plans saved before v3.14 are untouched. The inputs are stored in the plan (`p.loadStd`); the result (rule set, overall, ten checks, reason codes, the inputs used, CG / floor load / gross, a timestamp) in `p.summary.std`. **No database change** – the future Container / Carton / Rules masters (Phase 0–1 of the roadmap) are still to come, which is why the BCT, SF and clearances are typed per plan for now.

Known limits of this version: the plan layout uses one orientation per layer (P1) with Models in blocks; column-mixed / zone-mixed placement (P2 / P3) and stacking one Model on another appear only in the quantity levels and in the engine tests (Example C), not in the drawn plan. Multi-drop sequences, road axle loads, securing balances (sliding / tipping) and the actual-loading record (Module 12) are not computed. The Standard result is a calculation, not an approval: a FAIL is shown on the plan but does not block *Save* (only cartons with no room do).

Tests: `tests/loadstd.test.js` (engine; the expected values are the numbers printed in Section 14 – Examples A, B, C1–C3, D1 and the BCT sensitivity table – plus every "missing input never gives PASS" rule) and `tests/loadstd-ui.test.js` (rule switch, inputs, layout, panel, save / reopen, 3D, read-only user, languages).

## v3.12 – Plan Detail: click a plan row to see the whole shipment

On **WH FG · Dimension** and **Logistics · Schedule**, click a row (or the blue Plan ID) to open a **read-only Plan Detail** window with the same four blocks the warehouse sees in WH Calculate:

1. **Shipment Order** – models, description, Plan Qty / Actual WH Qty / Ship Qty.
2. **Pallet Allocation** – pallet no., skid, models, stack flag, qty, net / gross weight, pallet size (Pallet เศษ and Mix Pallet marked).
3. **Container Summary** – total model, CTN, physical pallet, qty, net / gross weight, CBM, tare, container size and Layer 1 usage.
4. **Simulate Layout** – the 3D container drawing with view presets (isometric, top, side, from door) and the Kraft toggle.

Rules: the numbers come from the saved plan and are calculated with the same engine as WH Calculate (`withPlanCtx` loads the plan, calculates, then restores the form), so the window never edits the plan and never disturbs what is on the Calculate page. Clicking an input, select, button or link inside a row keeps doing its own job and does **not** open the window. The window has **Print Sketch** and **เปิดใน WH Calculate** (only for users who may open plans there). 3D view only – the 2D layer sheet stays in WH Calculate / Print Sketch. No database change; `supabase.js` is unchanged. Test: `tests/plandetail.test.js`.

## v3.11 – install as an app (mobile + laptop), status notifications

**1. Install as an app (PWA).** The site is now installable and opens in its own window / full screen with the CLC icon.

| Device | How |
|---|---|
| Android (Chrome / Edge / Samsung Internet) | press **⬇ ติดตั้งแอป** in the header (or browser menu → *Install app*) |
| Windows / macOS / Linux (Chrome, Edge) | press **⬇ ติดตั้งแอป**, or the install icon in the address bar |
| iPhone / iPad (Safari) | **Share** → **Add to Home Screen** – the button opens a short guide. iOS 16.4 or later is needed for notifications, and only the installed app can receive them |
| Safari on macOS 14+ | File → *Add to Dock* (no button – Safari offers no install event) |

* Files: `manifest.webmanifest`, `sw.js` (service worker), `icons/` (192 / 512 / maskable 512 / Apple 180 / 32 px – a generic container + "CLC" mark, not the Pioneer logo). Everything uses relative paths because GitHub Pages serves the site under `/CLC-WH-Loading-Calculator/`. CSP: `worker-src 'self'`.
* **Offline:** the page shell opens without a connection (network first with a 4 s fall-back to the stored copy). Data is **not** cached: Supabase and R2 are other origins that the service worker never touches or stores, so a stolen / shared device holds no plan data in a browser cache. While offline a yellow bar says the data may be old and nothing can be saved.
* **Updates:** a new `sw.js` waits until the user presses **⟳ อัปเดตเวอร์ชัน** (or the toast *โหลดใหม่*) – an open session is never swapped underneath someone filling in a form. The app checks for a new version every hour and whenever it comes to the front.
* **Release rule:** bump `VERSION` in `sw.js` (= `package.json` version) and keep the `supabase.js?v=N` in `SHELL` equal to the one in `index.html` – `tests/pwa.test.js` fails if they drift.
* Shortcuts (long-press the icon): Delivery Board, Delivery Booking, Logistics · Schedule. `?page=booking` style links open that page after sign-in (only if the user may see it).

**2. Status notifications (🔔 in the header).** Every plan update that arrives from the cloud (realtime, reload, or coming back online / back to the app after > 30 s) is compared with what the page had before:

| Event | Raised when | Default for |
|---|---|---|
| แผนจัดส่งใหม่ | a plan that did not exist before | admin, warehouse |
| เลื่อนวันส่ง (Slide) | new Slide, or a pending Slide gets its date | all |
| ยกเลิกแผนจัดส่ง | Cancel | all |
| ส่งสำเร็จ | booking complete (shows *ส่งช้า* when late) | admin, logistics, viewer |
| สถานะจัดเตรียมชิ้นงาน | WH sets ready / short | admin, logistics |
| ยืนยัน Dimension แล้ว | WH FG saves OK / NG | admin, logistics |
| Forwarder ยืนยัน Schedule | a Logistics Confirm Schedule round is saved / changed | admin, warehouse |
| ต้องยืนยัน Schedule ใหม่ | a Slide after the Schedule was confirmed | admin, logistics |
| ใกล้ถึงเวลาส่ง | within 30 / 60 / **120** / 240 min of the (Slide-adjusted) delivery time – plans with a date but no time are skipped | admin, logistics, warehouse |
| เลยกำหนดส่ง | past the delivery time (≤ 24 h ago), not closed, not cancelled, not waiting for a date | all |

* Each event has its own switch (bell → ⚙); the role only decides the starting set. Settings, list (latest 60) and "already alerted" markers are stored **per user on this device** (`localStorage` key `clc.notify.v1.<user id>`) – not synced between devices.
* **Your own changes never notify you** (`shipment_plans.updated_by` = you, which also covers the realtime echo). The first load after sign-in is a baseline: nothing pops up, only what is due right now is listed. More than 3 events at once → one summary pop-up instead of a burst. Clock events fire once per plan + schedule (a Slide gives a new schedule, so a new alert).
* Where it shows: bell list with unread badge (also in the tab title and the app-icon badge where supported), a toast while the app is in front, and – if switched on under *แจ้งเตือนบนอุปกรณ์* – a system notification while the window is in the background. Tapping it focuses the app on the related page. System notification text follows the selected language.
* **Limit (no server push yet):** notifications are produced by the page itself, so they work while the app is open – including minimised / in the background, subject to the OS (phones may suspend a background tab). When the app is fully closed nothing can be shown; on the next start the list shows what is due. True push while closed needs Web Push (VAPID keys, a `push_subscriptions` table and a sender such as an Edge Function / database webhook) – a production change that is deliberately not part of this release.

**3. Migration.** `supabase/migrations/20261201_forwarder_booking.sql` (v3.10: `plan_delivery_update` accepts `fwd` and `dimApproval`) was applied to the production project on 2026-12-01 and verified (function body, `SECURITY DEFINER`, `search_path`, grants). v3.11 itself has **no database change**.

Tests: `tests/pwa.test.js` (manifest + icons, head tags, CSP, the real `sw.js` run in a sandbox: install / activate / cache strategies / other origins untouched / update / notification click; install button, iOS guide, offline bar, update flow, deep links, languages) and `tests/notify.test.js` (every event kind, own changes, baseline, flood control, role defaults, switches + persistence + per-user isolation, clock events, system notifications, panel, hostile data, languages, and the `supabase.js` wiring with a fake cloud).

## v3.10 – two working pages, Shipment Information without ETD / time, Admin "สร้าง ID", sortable tables

1. **Shipment Information** no longer asks for *FG Ship Container Date (ETD PTM)* or *Delivery Time*: the schedule is the ETD PTM of the **Logistics Confirm Schedule** (v3.9 derivation). Plans saved by older versions keep their stored `etd` / `delivery_time`; a plan without a confirmed schedule is shown on the Delivery Board by its *Log Request Container Date*, and the Plan ID date part of a new plan follows that date.
2. **Page `WH FG · ยืนยัน Dimension (Simulate Container)`** – Plan ID · Request Date · Destination-Port · Port · Type · Models · Pallet · Last updated · Status (Preparation) · Status (Confirm Dimension). The result is chosen in the row (same value as the Delivery Booking dialog), with symbols and a legend; Delivered / Cancel plans are hidden unless ticked; needs plans.slide / plans.edit to change (view only otherwise).
3. **"Forwarder Booking Request" block removed** from the Delivery Booking dialog (Forwarder Name (optional), Booking Request date). A round no longer stores a Forwarder name (`forwarder:''`; Booking Request date = the day the round was confirmed); names already stored are kept as they are. *Forwarder Performance* groups by the stored Forwarder name, else by **Carrier Name**. The ✉ e-mail text helper is still available (button *✉ สร้างข้อความ Booking Request*, now in a small window).
4. **Page `Logistics · ยืนยัน Schedule Delivery (Logistics Confirm Schedule)`** – Plan ID · Request Date · Destination-Port · Port · Type · ETD PTM Date · ETD PTM Time · Carrier Name · Booking No. · Invoice No. · Ref No. · Last updated · Status (Confirm Dimension) · Status (Confirm Schedule). Type in the row, press **Confirm** (needs *ETD PTM Date*): it saves the same round as the Delivery Booking dialog (a pending Slide takes its new date from it), and the Delivery Board follows. What is typed is kept while the table refreshes. The Logistics Confirm Schedule fields also stay in the Delivery Booking dialog as a second entry point.
5. **Admin สร้าง ID (Create ID)** – Users page → **＋ สร้าง ID**: e-mail + temporary password (type one or press *Random*) + role. The account is created already confirmed (no confirmation e-mail) with the role's default permissions, so the person can sign in at once; adjust the permissions afterwards with *สิทธิ์*. Only an admin can do it, the password is never logged or shown again, and an account whose role cannot be saved is removed again. The app has no "change password" screen yet, so the temporary password stays until an admin resets it in Supabase.
6. **Sortable table headers** – click a header to sort, click again to reverse (▲ / ▼); default = **Plan ID high → low**. Applies to Delivery Booking, Loading History, WH FG · Dimension and Logistics · Schedule (numbers are compared as numbers). Other tables keep their order. *Last updated* is shown in Bangkok time.

### Admin สร้าง ID – one-time setup (Edge Function `users`)
Creating an auth user needs the Supabase *service-role* key, which must never be in the browser. The function `supabase/functions/users` keeps it on the server: it first checks that the caller is an **admin** (their own JWT), creates the account with `auth.admin.createUser(... email_confirm: true)` and writes `user_roles` **as the caller** (so the database guards stay in force). `SUPABASE_SERVICE_ROLE_KEY` is provided by Supabase automatically – **no secret has to be created**.
```
supabase functions deploy users --no-verify-jwt --project-ref <project-ref>
```
(`--no-verify-jwt`, same as `photos`: the function verifies the caller itself.) Optional secret `ALLOWED_ORIGINS`. Until it is deployed the button shows “ยังไม่ได้ deploy Edge Function "users"” and nothing else is affected. Tests: `tests/createuser.test.js` (handler with in-memory fakes, the page, the client call, languages).

No database migration in v3.10. Tests: `tests/pages310.test.js` (new: both pages, sorting, Shipment Information), `tests/createuser.test.js` (new); `planid`, `logistics`, `dates`, `delivery`, `smoke`, `forwarder`, `flow39` updated for the removed inputs / fields.

## v3.9 – the confirmed ETD PTM is the schedule, Slide without double entry, Booking Request helper

Closes the three gaps between the shop-floor flow and CLC (still no Forwarder login, no API, no company name):

1. **Confirmed ETD PTM = the Delivery Truck schedule and the KPI baseline.** The *ETD PTM Date / Time* that Logistics types into **Logistics Confirm Schedule** of the **first** Forwarder round becomes the Firm schedule of the trip: Delivery Board day / time, Booking list, "Status vs Plan", On-plan KPI, Management Overview months, printed Shipment Slip / Sketch. It is *derived* in code (`fwdBase()`), so the plan's own `etd` / `deliveryTime` are never rewritten, and a round that is only *requested* (not confirmed yet) changes nothing. Plans without Forwarder data, and plans that were slid before the Forwarder step was used, keep their schedule exactly as before. The Booking dialog shows both the confirmed schedule and the original Key Data date.
2. **Slide takes its new date from the next round — typed once.** For a plan that has Forwarder rounds, *Slide* needs only a reason; the date / time may stay empty. The Slide is saved as **pending** (*รอวันใหม่จาก Forwarder*): the trip stays on its previous day, counts as a Slide, and is not asked to be "Judged" again. Send the new **Forwarder Booking Request** (round N+1) and, when the Forwarder replies, type the **ETD PTM** into its Logistics Confirm Schedule — the Slide's new date / time are filled in from it (and follow later corrections of that round). A date typed by hand still works and also closes a waiting Slide. The KPI baseline stays the first confirmed schedule, so a Slide still counts against the plan. Plans without any Forwarder round: Slide asks for the date exactly as before.
3. **Booking Request helper + status.** *✉ สร้างข้อความ Booking Request* builds an English e-mail text (Shipment · Dimension · Order · Container Assignment, remark, the fields to reply with; a re-booking paragraph after a Slide) that Logistics edits, copies and pastes into their own mail program, or prints as an A4 PDF to attach. CLC sends nothing. The Booking list has a **Forwarder / Dimension** column and a filter (not sent / waiting / confirmed / new request needed / Dimension not confirmed; search also finds the Forwarder's Booking No.); the Delivery Board shows the same chips under the trip status (columns and status symbols unchanged).

Also fixed: saving a plan again from *New Shipment* no longer drops its Forwarder rounds and WH FG Dimension result.

No new database change (v3.8's `20261201_forwarder_booking.sql` is still the only migration for Forwarder data). Tests: `tests/flow39.test.js` (new).

## v3.8 – Forwarder booking (generic Forwarder), Slide = new Forwarder Booking Request, Cancel = performance record

The real on-site route (from `Flow_Program.drawio`, confirmed with the shop floor):
1. **Logistics Key Data** → Shipment Information, Shipment Model Order, Pallet Allocation from the Master.
2. **WH FG confirms the Dimension** (Simulate Container): **OK → Approve**, or **NG → Re-calculate → Approve** — there is *no* second check after a re-calculation (recorded only, never a loop).
3. **Forwarder Booking Request** (by e-mail) → **Forwarder Confirm Schedule** (the Forwarder's e-mail reply) → **Logistics Confirm Schedule**: Logistics types the confirmed information into CLC by hand.
4. **Warehouse**: Prepare part → Delivered Complete.
5. **Slide → back to step 3** (a new *round* of Forwarder Booking Request). **Cancel → the process ends**, but the record is kept for Forwarder Performance.

**The Forwarder is an external service provider, not a CLC user.** It talks to Logistics by e-mail only — there is no Forwarder login / role and no Forwarder API. No company name is hardcoded, prefilled or required anywhere: *Forwarder Name* is optional free text; its suggestion list is built from the names already typed in saved plans.

Delivery Booking dialog (plan payload only — no table change):
- **WH FG · Dimension**: OK / NG · Re-calculate → Approve (`dimApproval`).
- **Forwarder Booking Request · round N** (`fwd[]`): Forwarder Name (optional), Booking Request (date).
- **Logistics Confirm Schedule**: ETD PTM Date, ETD PTM Time, Carrier Name, Booking No., Invoice No., Ref No., Remark. These are stored on the round only — they never overwrite the plan's ETD / delivery time (from v3.9 the first round's ETD PTM is *used* as the schedule and KPI baseline, see above). The Invoice No. is offered in the delivery section while that field is still empty.
- **Forwarder Booking History**: every round, as typed. After a **Slide** the dialog opens a blank round N+1 (nothing carried over) and the Booking list / Delivery Board show *ต้องส่ง Forwarder Booking Request ใหม่*. Plans without Forwarder data behave exactly as before.
- **Slide / Cancel records keep the Forwarder** (round, name, Carrier, Booking No.).
- **Management Overview › Forwarder Performance**: Trips / Delivered / On time / Delay / Slide (times) / Re-booking / Cancel / Outstanding / On plan % per Forwarder name (case-insensitive; plans without a name share one row), plus a **Slide / Cancel Log**. Trips, Delivered, On time and Delay count by the Forwarder of the latest round; Slide by the Forwarder of the round that was slid; Cancel by the Forwarder on the Cancel record.
- Existing Forwarder records are never rewritten or renamed by the app; saved rounds without *Invoice No.* (v3.7 data) keep working.

**Database (run once, by the project owner — Logistics users write plans only through `plan_delivery_update()`, which refuses unknown keys):**
`supabase/migrations/20261201_forwarder_booking.sql` (rollback: `…_rollback.sql`) adds `fwd` and `dimApproval` to the keys that function accepts. The app can be deployed before or after it: Slide / Cancel / Booking never depend on it (the app only sends the new keys when a plan has them); until it is run, a *Logistics* user saving Forwarder data gets a clear message. Admin / Warehouse (`plans.edit`) save the whole plan and are not affected.

## v3.6.1 – Create account / e-mail confirmation

What was wrong (found from the Supabase Auth logs):
- **Confirmation does work on the server** — the e-mail is sent and clicking the link confirms the account. But the link then redirects to Supabase's **Site URL, which is still the default `http://localhost:3000`**, so on a phone/PC the user lands on a dead page and thinks it failed. A second click on the same link gives "Email link is invalid or has expired / One-time token not found" (the token is single-use; mail scanners can also pre-click it).
- Sign-up with an **already registered e-mail** returns a fake "success" (no e-mail is sent), and the app said "Please check your email…".
- An address whose domain has **no MX / A record** is rejected by Supabase with `400 Email address "…" is invalid` (nothing is created, nothing is sent), and the raw English error was shown.
- After confirming, a new account has **no role** until an admin approves it (Users page) — it looked like "can't log in".

App changes (`supabase.js`): clear Thai/English/日本語 messages for new account (e-mail sent · admin approval still needed), e-mail already registered, invalid e-mail, rate limit (~1 min), "not authorized" (default SMTP), weak password; the page now understands the return from the e-mail link (expired / already used → what to do; confirmed → "E-mail confirmed ✓" next to the pending-approval message) and removes the error from the address bar. Tests: `tests/signup.test.js`.

**Dashboard settings (cannot be changed from the app — Supabase → Authentication):**
1. *URL Configuration → Site URL* = `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/` (after the move; before it, the old `https://nattapongfc11-max.github.io/CLC-WH-Loading-Calculator/`)
2. *URL Configuration → Redirect URLs* → add `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/` and `https://ptm-warehouse.github.io/CLC-WH-Loading-Calculator/**` (keep the old two entries while both addresses are in use)
3. *SMTP Settings* → use the company SMTP (the built-in sender is rate-limited and meant for testing only).
4. A company address such as `…@pioneer-global.com` is accepted only if the domain publishes an MX (or A) record — ask IT; until then create those accounts as admin (Supabase → Authentication → Users → Add user) and approve them on the Users page.

## v3.6 – overhang 6 cm, full layers + 8 cm height gap, donut layouts, tallest stack innermost
- **Overhang cut to 6 cm in total (3 cm each side).** `MIX_OVER = 6` → 116 × 116 cm envelope, centred on the 110 × 110 pallet. *Snug* = both sides 104–116 cm. Two overhanging pallets side by side need 2 × 116 = 232 cm (container 235), 5 rows of a 20FT need 5 × 116 = 580 cm (590): the standard containers always fit; the Floor status still warns for a custom container. (This replaces the 10 cm of v3.5.)
- **Mix: full layers first, height gap ±8 cm.** `MIX_H_GAP = 8`. Cartons of exactly the same height are packed first (full layers, no gap). The incomplete layer left over by each height is then merged with the leftovers of the heights within 8 cm of it, when that gives fewer layers, fewer incomplete layers or less height. A merged layer is as high as its tallest carton (shorter cartons leave a gap of at most 8 cm above them); the Mix card shows a *สูงต่าง n cm* chip and the 3D picture draws every carton at its own height. On 250 random 2–4 carton mixes (heights 20–35 cm): layers 2,852 → 2,728, incomplete layers 550 → 266, total height 71,300 → 68,640 cm, never more layers than before.
- **Donut layouts (gaps in the middle, not at the edges).** (1) *Donut blocks*: four identical blocks of i × j cartons are turned 90° around an empty centre (29.6 × 50.5 cm: 4 blocks of 2 = 8 cartons, 109.7 cm square, no overhang) — the 4 cartons pinwheel is the 1 × 1 case. (2) *Perimeter first* (mode 5): cartons go to the corners / edges of the pallet face, so a partial layer of 4 cartons sits one in each corner with an empty middle. (3) The ranking is count → area → snug → **edge gap** (empty 2 cm cells in the 12 cm band along the pallet edge) → overhang → pallet face covered → centred load → hole → height gap. The *โดนัท* chip marks an empty centre with all four corners carried. Against the real Part Master, the packer matches the per-layer count of 72.7% of the parts (v3.5: 65.6%) and 99.4% of its full layers are even.
- **Tallest stack innermost.** Stacked positions still take the first rows at the container head, now ordered by their total height, tallest first (row 1 = innermost). A hand-made layout still overrides.
- **Print Slip (Shipment Detail Slip): *Pallet No.* = Skid Pallet No. (no./total).** Every row of *Pallet Allocation Detail* now prints the same `n/total` as the *Skid Pallet No. (No./Total)* column in WH Calculate — Mix Pallet and *Pallet เศษ* rows included (they used to print the Mix name / "Pallet เศษ" instead). Worked out from the plan's rows (`skidLabelsOf`), so plans saved before v3.6 print it too. Rows on one pallet are still recognised by the repeated *Pallet Seq*.
- No database change. Tests: `tests/layout36.test.js` (new: envelope, donut, partial layers, height merge, 3D heights, chips, tallest stack first); `layout34/35` and `calc` adapted to the 6 cm envelope.

## v3.5 – even layers, 10 cm overhang, stacks at the head, manual layout, Stack on the slip
- **Layers land on an even count (4, 6, 8 …).** Measured on the real Part Master: 98% of its full layers are even (3,367 of 4,111 parts with a whole number of cartons per layer). The old packer produced an even layer for only about half of the cartons. When the best layout is odd and an even layout with one carton fewer still spans the pallet (no side shorter than 90 cm), the even one is taken. A *partial* layer always keeps every remaining carton (nothing is dropped to make it even).
- **A layer may overhang the pallet by 10 cm** (`MIX_OVER = 10`: 120 × 120 cm envelope, centred on the 110 × 110 pallet = 5 cm each side). *Snug* = both sides of the layer are 100–120 cm (gap or overhang of at most 10 cm). The layer is turned so its longer side runs along the container length. The Mix card shows a *ล้นขอบ n cm* chip and an *even* chip per layer.
  *Container check:* two pallets side by side must fit the container width (235 cm) and the rows one behind the other need 110 cm each plus their overhang; the Floor status warns when they do not (it never blocks Save).
- **Better Mix layers.** Besides the six greedy priorities and the pinwheel, eight seeded variants are tried and the snuggest layout is kept (count → area → snug → least overhang → pallet face covered → centred → smallest hole). On 300 random 2–3 carton mixes the average number of layers fell from 10.98 to 9.80 and the area fill of full layers rose from 84% to 94%. Identical layer requests are cached (`MIX_CACHE`).
- **Stacks against the container head.** Stacked positions (a pair, or a *Stack = Y* pallet) take the first rows; single pallets follow. The 3D label numbers are the *Pallet No.* (identity), not a loading sequence.
- **Manual Layout.** *จัดตำแหน่ง Pallet เอง* in the stacking plan: slot *k* = row *k/2* counted from the head, left / right (seen from the door). Pick a pallet for a slot and it swaps with the one that was there. Kept in the plan (`manualLayout`, in `payload`, no migration), used by 3D, Sketch and the slip. With an odd number of positions the panel warns that the last row holds one pallet that can slide, and lets the person choose which one stands alone.
- **Print Slip: Stack Pallet.** The *Stack* column names the pair (`Stack 5-14 ▲/▼` = top / bottom, `Stack ×2` for *Stack = Y*) and a *Stack Pallet* section lists every stacked position (row · L/R, bottom, top, stacked height, gross kg).
- **3D draw order** is now exact for every pair of boxes that is not part of a genuine cycle (strongly connected components); only boxes inside one cycle are ordered best-effort.

## v3.4 – layers, pallet data, containers, stacking
- **Pinwheel layers.** When a layer holds the same number of cartons in several arrangements, the layout that carries the whole pallet face is chosen: four cartons *a × b* (a + b ≤ 110 cm) are turned 90° one after another around an empty centre, so no corner of the base is left bare and the load is centred (the old 3 + 1 block left an empty corner). The carton count and the filled area never go down (checked on 250 random carton sizes in `tests/layout34.test.js`).
- **Pallet data: 13 cm high, 7 kg.** `MIX_BASE_H = 13`, `PALLET_TARE_KG = 7`. The Part Master *Pallet H* already includes the skid (2,184 of 4,389 parts fit `13 + n × Carton H`, only 148 fit `7 + n × Carton H`), so partial-pallet and Mix heights are now right. Plans saved earlier keep their stored non-Mix heights until their Qty is edited.
- **Container by Type Shipment.** *Type Shipment* decides the container: `20FT` 590 × 235 × 239 cm · 10 floor positions, `40FT/GP` 1203 × 235 × 239 · 20, `40HC` 1203 × 235 × 269 · 20, `45HC` 1355 × 235 × 269 · 24. The Floor capacity / height fields, the 3D view, the Sketch and the stacking limit follow it; Air / LCL keep the container as it is, *Other (กำหนดเอง)* keeps the sizes typed in. A saved plan is drawn with the container of its own Type Shipment (so old plans saved as 40HC but shipped as 20FT are drawn correctly).
- **Manual Stack.** In the stacking plan (*Simulate Layout*) choose a *bottom* and a *top* pallet and press *จับคู่*. Hand-made pairs are always used (even when automatic stacking is off) and kept in the plan (`manualStack`); the planner only adds the pairs still needed. A pair higher than the container is refused, a heavier top / non-flat bottom asks first.
- **Overflow → Stack = Y.** When the pallets need more floor positions than the container has, the system sets *Stack = Y* by itself (Models with the most pallets first, only as many as needed, only when two pallets are not higher than the container; otherwise the 2-high pairing is switched on). Switch: *ล้นตู้ → ตั้ง Stack = Y ให้อัตโนมัติ*. It runs when the quantities are calculated or the container changes, never when a saved plan is opened.
- **3D draw order.** When boxes interlock in a genuine cycle no whole-box order exists; the painter's algorithm now breaks the cycle where the fewest pairs end up wrong.

## v3.3 – security hardening
Nothing changes in how the program is used; this release closes the findings of the security review (see `docs/SECURITY.md`).
- **supabase-js is pinned and hosted here.** `https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2` (a moving target on someone else's server that runs inside the login page) is replaced by `vendor/supabase-js-2.119.2.umd.js` with an SRI `integrity` hash. The Noto Sans Thai font used by the page and the print windows is hosted in `vendor/fonts/` instead of Google Fonts. **The site now loads nothing from a third party.** How to upgrade: `vendor/README.md`.
- **Content-Security-Policy** (meta tag): `default-src 'none'`; scripts / styles / fonts only from this site; `connect-src` only our Supabase project + R2; no frames, no plug-ins, `base-uri`/`form-action` = self. Even if a script ever got injected it could not send the session token to another server. (`'unsafe-inline'` is still needed for the inline handlers of the single-file app — the next step would be to move them to `addEventListener`.) Verified in headless Chrome: zero violations on every page and print window, while a probe `fetch()` / `<script>` to a foreign host is blocked.
- **Inline-handler injection fixed.** Buttons such as *Open / Delete / Booking* put the Plan ID / Model into `onclick="…('id')"` with `esc()`; the browser decodes `&#39;` back to `'` before running the handler, so a crafted Plan ID could run code in an admin's browser. All 22 places now use `jsq()` (JSON string + HTML escape). Photo links are accepted only as plain `https://` URLs.
- **Two-factor authentication (TOTP).** Header button **2FA** → scan the QR code with Google/Microsoft Authenticator, enter the code. From then on login = password + code; with a verified authenticator **no data is loaded** before the code is accepted (and if the 2FA status cannot be read, the app stays locked).
  *Server-side enforcement* is the migration `20261128_mfa_enforce_aal2.sql` (+ rollback + `supabase/tests/mfa_enforce_test.sql`): a user with a verified authenticator gets a role only on an aal2 session, so the REST API / Edge Function cannot be used with a stolen password alone. Users without 2FA are unaffected. **Order: merge + deploy v3.3 → admin turns on 2FA and checks login → then run the migration.**
- **Self sign-up switch.** `window.CLC_SIGNUP_ENABLED=false` (set before `supabase.js` is loaded) hides *Create account*; also switch off *Allow new users to sign up* in Supabase → Authentication so the API refuses it too. New accounts without a role already see no data.
- Tests: `tests/security.test.js` (48 checks) — SRI hash = file, no external hosts, no secrets in the client, no `esc()` inside handler strings, CSP content, a payload with `"`, `'`, `<script>` and a JS-string break-out put into **every** text field of parts / plans / booking / users / destinations and rendered on every page, dialog and print document (Sketch, Shipment Slip, Delivery Note) — nothing may become an element, attribute or handler; 2FA screens (locked before the code, wrong code, fail-closed, enrol, turn off, hostile QR value); sign-up switch.

Database: **`20261127_plans_slide_permission.sql` is already applied on production** (checked with `supabase/tests/plans_slide_permission_test.sql`: all checks passed). `20261128_mfa_enforce_aal2.sql` is NOT applied yet (see the order above).
