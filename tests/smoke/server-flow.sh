#!/usr/bin/env bash
# اختبار تدفق الحسابات كاملًا على خادم يعمل (npm start) متصل بـ Supabase حقيقي أو محلي (supabase start + db reset):
# تسجيل مسؤولة المنصة ← إضافة معلمة ← تفعيل برمز ← دخول برقم الهوية ← رمز جديد لنسيان كلمة المرور ← القفل ← الاستيراد ← النسخ الاحتياطي
# الاستخدام (Edge Functions): API=$SUPABASE_URL/functions/v1 SUPABASE_URL=... SUPABASE_ANON_KEY=... bash tests/smoke/server-flow.sh
#            (خادم Node):     API=http://localhost:3000/api SUPABASE_URL=... SUPABASE_ANON_KEY=... bash tests/smoke/server-flow.sh
set -uo pipefail
B="${API:-${SUPABASE_URL}/functions/v1}"
pass=0; fail=0
post() { curl -s -X POST -H 'content-type: application/json' -H "apikey: $SUPABASE_ANON_KEY" -H "authorization: Bearer ${3:-$SUPABASE_ANON_KEY}" -d "$2" "$B/$1"; }
field() { node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{try{const v=$1;process.stdout.write(String(v??''))}catch{}})"; }
check() { if echo "$2" | grep -q -- "$3"; then echo "✓ $1"; pass=$((pass+1)); else echo "✗ $1 — $2"; fail=$((fail+1)); fi; }

check "حالة الإعداد قبل التسجيل" "$(curl -s -H "apikey: $SUPABASE_ANON_KEY" -H "authorization: Bearer $SUPABASE_ANON_KEY" $B/bootstrap-admin)" '"completed":false'
R=$(post bootstrap-admin '{"full_name":"هند المديرة","national_id":"1023456780","job_title":"مديرة المدرسة","school_name":"المدرسة الابتدائية الثانية","password":"Pass1234"}')
check "تسجيل مسؤولة المنصة يعطي جلسة" "$R" '"access_token"'
OWNER=$(echo "$R" | field 'JSON.parse(d).session.access_token')
check "الإعداد يُغلق بعد أول حساب" "$(post bootstrap-admin '{"full_name":"أخرى","national_id":"1023456781","job_title":"مديرة المدرسة","school_name":"abc","password":"Pass1234"}')" 'setup_closed'
check "دخول المديرة برقم الهوية" "$(post password-login '{"national_id":"1023456780","password":"Pass1234"}')" '"access_token"'

R=$(post manage-users '{"action":"create","user":{"full_name":"نورة المعلمة","national_id":"1099999991","role":"teacher","job_title":"معلمة"}}' "$OWNER")
check "إضافة معلمة يعطي رمز تفعيل" "$R" '"code":"[A-Z2-9]\{4\}-[A-Z2-9]\{4\}"'
CODE=$(echo "$R" | field 'JSON.parse(d).code'); TID=$(echo "$R" | field 'JSON.parse(d).id')
check "رقم هوية مكرر مرفوض" "$(post manage-users '{"action":"create","user":{"full_name":"مكررة","national_id":"1099999991","role":"teacher"}}' "$OWNER")" 'مسجل مسبقًا'
check "لا دخول قبل التفعيل" "$(post password-login '{"national_id":"1099999991","password":"Noura2026"}')" 'invalid_credentials'
check "رمز خاطئ مرفوض" "$(post activate '{"national_id":"1099999991","code":"ZZZZ-ZZZZ","password":"Noura2026"}')" 'invalid_code'
check "التفعيل بالرمز يعطي جلسة" "$(post activate "{\"national_id\":\"1099999991\",\"code\":\"$CODE\",\"password\":\"Noura2026\"}")" '"access_token"'
check "الرمز لا يُستخدم مرتين" "$(post activate "{\"national_id\":\"1099999991\",\"code\":\"$CODE\",\"password\":\"Noura2027\"}")" 'invalid_code'
R=$(post password-login '{"national_id":"١٠٩٩٩٩٩٩٩١","password":"Noura2026"}')
check "دخول المعلمة برقم الهوية (أرقام عربية)" "$R" '"access_token"'
TEACHER=$(echo "$R" | field 'JSON.parse(d).session.access_token')
check "المعلمة لا تضيف مستخدمات" "$(post manage-users '{"action":"create","user":{"full_name":"س ص ع","national_id":"1099999992","role":"teacher"}}' "$TEACHER")" 'forbidden'
check "المعلمة ترى رقم هويتها فقط" "$(curl -s -H "apikey: $SUPABASE_ANON_KEY" -H "authorization: Bearer $TEACHER" "$SUPABASE_URL/rest/v1/user_identities?select=national_id")" '^\[{"national_id":"1099999991"}\]$'
R=$(post access-codes "{\"action\":\"issue\",\"profile_id\":\"$TID\"}" "$OWNER")
check "رمز جديد عند نسيان كلمة المرور" "$R" '"code"'
C2=$(echo "$R" | field 'JSON.parse(d).code')
check "إعادة التعيين بالرمز الجديد" "$(post activate "{\"national_id\":\"1099999991\",\"code\":\"$C2\",\"password\":\"Noura9999\"}")" '"access_token"'
check "الجلسة القديمة تُلغى بعد تغيير كلمة المرور" "$(post manage-users '{}' "$TEACHER")" 'unauthenticated'
R=$(post password-login '{"national_id":"1099999991","password":"Noura9999"}')
check "الدخول بكلمة المرور الجديدة" "$R" '"access_token"'
TEACHER=$(echo "$R" | field 'JSON.parse(d).session.access_token')
check "المعلمة لا تصدر رموزًا" "$(post access-codes "{\"action\":\"issue\",\"profile_id\":\"$TID\"}" "$TEACHER")" 'forbidden'
for i in 1 2 3 4 5; do post password-login '{"national_id":"1099999991","password":"bad11111"}' >/dev/null; done
check "القفل بعد 5 محاولات خاطئة" "$(post password-login '{"national_id":"1099999991","password":"Noura9999"}')" 'locked'
R=$(post manage-users '{"action":"import","users":[{"full_name":"سارة رائدة","national_id":"2099999993","role":"coordinator"},{"full_name":"منى","national_id":"1099999991","role":"teacher"}]}' "$OWNER")
check "الاستيراد ينشئ رموزًا ويرفض المكرر" "$R" '"ok":true,"code".*"ok":false'
check "تعطيل حساب" "$(post manage-users "{\"action\":\"update\",\"id\":\"$TID\",\"patch\":{\"is_active\":false}}" "$OWNER")" '"ok":true'
check "المعطلة لا تدخل" "$(post password-login '{"national_id":"2099999993","password":"x1234567"}')" 'invalid_credentials'
check "النسخة الاحتياطية للمديرة" "$(post backup-export '{}' "$OWNER")" '"format":"school-activity-platform/v1"'
check "النسخة الاحتياطية لا تحتوي تجزئة الرموز" "$(post backup-export '{}' "$OWNER" | grep -c code_hash)" '^0$'
check "الاعتماد يتطلب رفع التوقيع أولًا" "$(post approve-report '{"report_id":"00000000-0000-4000-8000-000000000000"}' "$OWNER")" 'توقيعك'
check "طلب بدون جلسة مستخدمة مرفوض" "$(post manage-users '{}')" 'unauthenticated\|انتهت الجلسة'
echo "—— النتيجة: $pass ناجح، $fail فاشل"
[ "$fail" -eq 0 ]
