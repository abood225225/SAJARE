راهنمای آپدیت امن سایت شجره‌نامه خانوادگی (نسخه 8.14.14 - 2026-12-30-0022)
====================================================================

این پوشه / فایل ZIP فقط شامل کدهای جدید برنامه (index.html, assets, sw.js, api/cloud-relay.php, api/mysql-adapter.php) است.
موارد زیر عمداً از این پکیج حذف شده‌اند تا اطلاعات، تنظیمات و فایل‌های هاست شما دست‌نخورده بمانند:
  - initial_data.json
  - api/db-config.php و api/db-config.example.php
  - api/host-storage/ (دیتابیس داخلی SQLite هاست)
  - uploads/ و downloads/ (ویدیوها و فایل‌های آپلودشده)
  - sitemap.xml و robots.txt و server.cjs

روش آپدیت روی هاست (cPanel یا DirectAdmin):
⚠️ مهم: هنگام آپدیت هرگز پوشه dist را مستقیم آپلود نکنید؛ فقط همین فایل shajareh-site-upgrade-only-8.14.14.zip را آپلود کنید.
۱) وارد File Manager شوید و به پوشه public_html بروید.
۲) هیچ فایل یا پوشه‌ای را پاک نکنید (به‌خصوص api/db-config.php، api/host-storage، uploads، initial_data.json و دیتابیس MySQL).
۳) فایل shajareh-site-upgrade-only-8.14.14.zip را در public_html آپلود و Extract (جایگزینی روی فایل‌های هم‌نام) کنید.
۴) پس از Extract، سایت بلافاصله به نسخه جدید ارتقا می‌یابد و تمام اعضا، عکس‌ها و بخش‌های قبلی شما بدون تغییر باقی می‌مانند.
