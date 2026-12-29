# SHADIX ESPORTS — XAMPP PHP/MySQL Backend (v2)

Drop-in XAMPP-compatible PHP 8.0+ / MySQL 8+ backend implementing the same security architecture as the live web app:

## Files Included
- `index.html` + `style.css` — Futuristic Black + Electric Purple Neon starter portal page.
- `schema.sql` — Complete MySQL 8+ schema (`users`, `password_resets`, `teams`, `tournaments`, `registrations`, `wallet_transactions`, `notifications`, `notification_reads`, `support_tickets`, `match_results`, `app_config`, `audit_logs`).
- `config.php` & `middleware.php` — PDO connection, CORS, Bearer/session auth, and RBAC helpers.
- `auth/{register,login,forgot_password,reset_password,me,logout}.php` — Authentication with `password_hash` (bcrypt), SHA-256 hashed reset codes, and role restriction (`participant`/`captain`).
- `wallet.php` — Add Money (manual UPI deposit queue) & Withdraw (atomic transaction balance debit).
- `my_matches.php` — Strict **15-minute pre-match Room ID & Password unlock gate** (with admin early override).
- `notifications.php` — Broadcast/targeted alerts and user Support Tickets API.
- `admin_actions.php` — Moderator/Admin endpoints to approve/reject wallet requests (auto-refunds rejected withdrawals), publish rooms, and send notifications.

## Setup Steps (XAMPP)
1. Copy `xampp_backend` into `C:\xampp\htdocs\shadix_esports\`.
2. Start **Apache** and **MySQL** from the XAMPP Control Panel.
3. Open `http://localhost/phpmyadmin` and import `schema.sql`.
4. Open `http://localhost/shadix_esports/` in your browser.
5. Note: In production, pass DB credentials via environment variables and serve strictly over HTTPS.
