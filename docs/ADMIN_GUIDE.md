# Admin Panel Guide – Stayline / Skyline Tours

## How to log in to the admin panel

The app has **two** admin entry points:

### 1. In-app Admin Dashboard (recommended)

- **Who:** Users with **staff** access: `is_staff = True` **or** role `super_admin`, `manager`, or `receptionist`.
- **How to log in:**
  1. Open the Stayline app (web: `http://localhost:8081` or your deployed URL).
  2. On the **Login** screen, sign in with an **admin account** (email + password of a user created as below).
  3. After login, go to the **Profile** tab.
  4. You will see **Admin Dashboard** in the profile menu. Tap it to open the admin panel.
- **What you can do:** Dashboard stats, Bookings (list, view, update status, refund, export), Rooms (list, view, update status, bulk update, schedule maintenance), Customers (list, view, block/unblock, role change for super_admin), Reports (revenue, occupancy, customers, export), Settings (cancellation policy, email templates – super_admin only), Roles (view).

### 2. Django Admin (backend)

- **URL:** `http://localhost:8000/admin/` (or your backend base URL + `/admin/`).
- **Who:** Only users with **staff** status (`is_staff = True`); superusers have full access.
- **How to log in:** Use the **same** admin user’s **username** and **password** (Django admin uses username, not email).
- **What you can do:** Full Django admin for all models (Users, Rooms, Bookings, Payments, FAQs, Contact, etc.) – create, edit, delete, view.

---

## Creating an admin user

Run from the **backend** project root (where `manage.py` is):

```bash
# Create a Super Admin (can do everything in app + Django admin)
python manage.py create_staff_user --superadmin
# You will be prompted for username, email, and password (or pass them):
# python manage.py create_staff_user --superadmin --username admin --email admin@example.com --password YourSecurePass123
```

Other staff roles (for in-app dashboard only):

```bash
# Manager / Receptionist / Maintenance
python manage.py create_staff_user --staff --role manager --username manager1 --email manager@example.com --password YourPass123
python manage.py create_staff_user --staff --role receptionist --username reception1 --email reception@example.com --password YourPass123
```

- **super_admin:** Full access (app dashboard + Django admin, settings, role changes).
- **manager / receptionist:** App dashboard (stats, bookings, rooms, customers, reports, settings read). Role change and settings update require **super_admin**.
- **customer:** No admin access; no “Admin Dashboard” in Profile.

---

## Admin panel pages (in-app)

| Page        | Description |
|------------|-------------|
| **Dashboard** | Stats (total rooms, occupancy, today’s check-ins/check-outs, revenue), quick actions (bookings, rooms, reports), alerts, occupancy by room type, recent bookings. |
| **Bookings**  | List with filters (status) and search; view details; update booking status; process refund; export CSV/Excel. |
| **Rooms**     | List with filters (status) and search; view room; update status (available/booked/maintenance); bulk update; schedule maintenance. |
| **Customers** | List with search; view customer; block/unblock; (super_admin) change role. |
| **Reports**   | Revenue, occupancy, customers reports; date range; export (CSV/Excel/PDF). |
| **Settings**  | Cancellation policy, email templates (super_admin can update). |
| **Roles**     | View roles; user counts and permission matrix can be extended when API supports it. |

---

## Data: view, create, edit, delete

- **Users/Customers:** View and list in **Customers**. Block/unblock; super_admin can change role. Create/delete users via **Django Admin** (`/admin/`) or registration.
- **Rooms:** View and list in **Rooms**. Update status, bulk update, schedule maintenance. Create/edit/delete rooms in **Django Admin** (or add CRUD in API later).
- **Bookings:** View, list, filter, update status, refund, export in **Bookings**. Create booking via app (guest flow) or Django Admin.
- **Payments:** Tied to bookings. Refund from **Bookings** (per booking). View payment details in booking detail or Django Admin.
- **Reports:** View and export from **Reports** (revenue, occupancy, customers).

---

## Troubleshooting

- **“Admin Dashboard” not showing:** Ensure the user has `is_staff = True` or role `super_admin` / `manager` / `receptionist`. Check profile API response includes `role` and `is_staff`.
- **403 on `/api/admin/`:** Same as above; only dashboard-allowed roles can access.
- **Django admin login:** Use **username** (not email) and password of a staff/superuser account.
