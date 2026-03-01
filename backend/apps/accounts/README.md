# Accounts app

Authentication and user management: custom User model, registration, login (JWT), email verification, password reset.

---

## Models

| Model | Description |
|-------|-------------|
| **User** | Custom user (AbstractUser). Fields: `uuid`, `phone`, `role` (UserRole), `auth_provider` (AuthProvider), `is_verified`, `created_at`, `updated_at`. Uses email as primary identifier for login. |
| **EmailVerificationToken** | One-to-one with User; token for email verification. |
| **PasswordResetToken** | One per reset request; token + `used` flag. |

**Enums:** `UserRole` (super_admin, manager, receptionist, maintenance, customer), `AuthProvider` (email, google, facebook).

---

## API (prefix: `/api/auth/`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `register/` | Register user (email, password, etc.) |
| POST | `login/` | Login; returns access + refresh JWT |
| POST | `token/refresh/` | Refresh access token (body: `refresh`) |
| GET | `me/` | Current user (authenticated) |
| POST | `verify-email/` | Verify email with token |
| POST | `password-reset/` | Request password reset |
| POST | `password-reset/confirm/` | Confirm reset with token + new password |

---

## Key files

- **views.py** — RegisterView, LoginView, MeView, VerifyEmailView, PasswordResetRequestView, PasswordResetConfirmView.
- **serializers.py** — User serializers for register/me.
- **backends.py** — EmailAuthBackend (authenticate by email + password).
- **utils.py** — Token generation/validation helpers.

Settings: `AUTH_USER_MODEL = "accounts.User"`, `AUTHENTICATION_BACKENDS` include EmailAuthBackend and ModelBackend.
