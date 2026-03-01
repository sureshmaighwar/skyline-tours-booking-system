# Super Admin aur Staff accounts kaise banayein

Is project mein **Super Admin** (full admin) aur **Staff** (manager, receptionist, maintenance) accounts banane ke do tareeqe hain: **command line** ya **Django Admin** (browser).

---

## 1. Command line se (recommended)

Backend folder se ye commands chalao.

### Super Admin banana

Ek hi command se Super Admin banta hai (Django admin + role = Super Admin):

```powershell
cd "E:\Project's\Sky-Line-Tours\Room-Booking\skyline_booking\backend"
.venv\Scripts\activate
python manage.py create_staff_user --superadmin
```

- Script **username**, **email**, **password** puchega (password type karte waqt dikhega nahi, normal hai).
- Banne ke baad woh user **Django admin** (http://127.0.0.1:8000/admin/) par login kar sakta hai aur **role = Super Admin** hoga.

**Option: sab values command mein de do**

```powershell
python manage.py create_staff_user --superadmin --username admin --email admin@skylinetours.com --password YourSecurePass123!
```

---

### Staff user banana (Manager / Receptionist / Maintenance)

Staff user ke liye **role** zaroor dena hota hai.

**Interactively (prompt par username, email, password):**

```powershell
python manage.py create_staff_user --staff --role manager
```

**Saari values command mein:**

```powershell
# Manager
python manage.py create_staff_user --staff --role manager --username manager1 --email manager@skylinetours.com --password ManagerPass123!

# Receptionist
python manage.py create_staff_user --staff --role receptionist --username reception1 --email reception@skylinetours.com --password ReceptionPass123!

# Maintenance
python manage.py create_staff_user --staff --role maintenance --username maintenance1 --email maintenance@skylinetours.com --password MaintenancePass123!
```

**Role options:** `manager`, `receptionist`, `maintenance`, `super_admin` (staff + super_admin role).

---

## 2. Django Admin (browser) se

Pehle **ek Super Admin** command line se bana lo (upar wala `create_staff_user --superadmin`), phir usi se login karke baaki users admin se bana sakte ho.

### Step 1: Super Admin se login

1. Browser open karo: **http://127.0.0.1:8000/admin/**
2. Username / password woh daalo jo `create_staff_user --superadmin` se banaya tha.
3. Login ke baad **Users** section dikhega.

### Step 2: Naya user (Staff) add karna

1. **Users** → **Add User**.
2. **Username** aur **Password** set karo → **Save and continue editing**.
3. Ab form mein:
   - **Email** daalo.
   - **Staff status** ✅ check karo (staff user ke liye zaroori).
   - **Superuser status** sirf full admin ke liye ✅ (manager/receptionist/maintenance ke liye ❌).
   - **Skyline** section mein **Role** select karo: **Manager** / **Receptionist** / **Maintenance** / **Super Admin**.
4. **Save** karo.

Is tarah se jitne chaho staff accounts bana sakte ho.

---

## 3. Purana Django command: `createsuperuser`

Django ka default superuser command bhi use kar sakte ho (lekin isse **role = Super Admin** automatically set nahi hota):

```powershell
python manage.py createsuperuser
```

- Username, email, password puchega.
- Banne ke baad user **is_superuser = True**, **is_staff = True** hoga, lekin **role** default **Customer** rahega.
- Role **Super Admin** karne ke liye:
  - Admin login karo → **Users** → us user par click → **Role** = **Super Admin** → **Save**.

Agar chaho to pehle `createsuperuser` chalao, phir admin se jaakar role change kar do; warna seedha `create_staff_user --superadmin` use karna zyada direct hai.

---

## 4. API / Thunder Client se login

Staff ya Super Admin banne ke baad **API** se bhi login kar sakte ho:

- **POST** `http://127.0.0.1:8000/api/auth/login/`
- Body (JSON):
  ```json
  {
    "email": "admin@skylinetours.com",
    "password": "YourSecurePass123!"
  }
  ```
- Response mein **access** token aayega; isko **Authorization: Bearer &lt;access&gt;** header mein daal kar baaki APIs (e.g. `/api/admin/`, `/api/locks/`) call kar sakte ho.

---

## Short summary

| Kaunsa account | Command |
|----------------|--------|
| **Super Admin** | `python manage.py create_staff_user --superadmin` |
| **Staff (Manager, etc.)** | `python manage.py create_staff_user --staff --role manager` (ya receptionist / maintenance) |
| **Django admin** | http://127.0.0.1:8000/admin/ — pehle super admin banao, phir Users → Add User se staff banao |
