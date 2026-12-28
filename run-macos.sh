#!/bin/bash
clear
echo "==================================================="
echo "  راهنمای اجرای محلی شجره‌نامه روی مک یا لینوکس"
echo "==================================================="
echo ""

# Check for Node.js
if ! command -v node &> /dev/null
then
    echo "[X] Node.js نصب نیست!"
    echo "لطفاً ابتدا Node.js را از وب‌سایت رسمی دانلود و نصب کنید:"
    echo "https://nodejs.org/"
    echo ""
    exit 1
fi

echo "[OK] Node.js نصب است."
echo ""
echo "در حال نصب پیش‌نیازها (Dependencies)..."
echo "این کار ممکن است چند لحظه طول بکشد..."
npm install

if [ $? -ne 0 ]; then
    echo "[X] خطا در نصب پیش‌نیازها!"
    exit 1
fi

echo "[OK] پیش‌نیازها با موفقیت نصب شدند."
echo ""
echo "در حال بررسی و بارگذاری آخرین فایل پشتیبان..."
node scripts/load-backup.js

echo "در حال اجرای برنامه..."
echo "مرورگر خود را باز کرده و به آدرس زیر بروید:"
echo "http://localhost:3000"
echo ""

# Open browser automatically
if command -v open &> /dev/null
then
    open http://localhost:3000
elif command -v xdg-open &> /dev/null
then
    xdg-open http://localhost:3000
fi

npm run dev -- --port 3000 --host 0.0.0.0
