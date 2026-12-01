# تقرير العزل الصارم بين الفروع — نظام ERP

**الفرع:** `feature/erp-complete-audit-and-repair`
**التاريخ:** 1 ديسمبر 2026
**الحالة:** مكتمل — لم يُنشر إلى الإنتاج، لم يُدمج إلى `main`

---

## 1. القرار المعتمد

تم اعتماد قرار عمل ينص على تطبيق عزل صارم بين الفروع لشركة واحدة تعمل بعدة فروع في مصر. الملخص التنفيذي:

- شركة واحدة، فروع متعددة.
- كل موظف ينتمي إلى فرع افتراضي واحد.
- كل مستند أو معاملة تشغيلية مرتبطة بفرع.
- موظف الفرع لا يستطيع الاطلاع على بيانات فرع آخر أو تعديلها أو حذفها.
- الإدارة المركزية يمكنها الاطلاع على جميع الفروع وفق صلاحياتها.
- الدعم للتقارير على مستوى الفرع والتقارير المجمعة على مستوى الشركة.
- دليل الحسابات موحد على مستوى الشركة (لا يُكرر لكل فرع).
- المخازن تابعة للفروع (قد يحتوي الفرع أكثر من مخزن، والمخزن لا يساوي بالضرورة الفرع).

---

## 2. تصنيف الكيانات

تم توثيق تصنيف كل جدول في الملف `docs/BRANCH-ISOLATION-CLASSIFICATION.md`. التقسيم إلى أربع فئات:

| الفئة | 의미 | أمثلة | قرار branchId |
|-------|------|--------|---------------|
| **أ** — بيانات رئيسية مشتركة | بيانات على مستوى الشركة، لا تخص فرعًا | Account (دليل الحسابات), Product, Category, Unit, Customer, Supplier, Currency | لا يُضاف branchId |
| **ب** — بيانات تشغيلية تابعة للفرع | كل مستند يحمل معرف فرعه | SalesInvoice, PurchaseInvoice, Voucher, StockMovement, StockTransfer, ApprovalRequest, AuditLog | يُضاف branchId مباشر مع FK وفهرس |
| **ج** — مركزية مع تعيين فرع | مستخدم، مخزن، خزينة، موظف، فترة رواتب | User, Warehouse, FinancialAccount, Employee, PayrollRun | branchId موجود بالفعل |
| **د** — بيانات مالية مجمعة | على مستوى المنظمة فقط | FiscalPeriod, Budget, Setting | لا يُضاف branchId |

---

## 3. التغييرات على مخطط قاعدة البيانات (schema.prisma)

### الكيانات التي أُضيف لها `branchId` جديدًا (الفئة ب):

1. **SalesInvoice** — فواتير المبيعات والمرتجعات
2. **PurchaseInvoice** — فواتير الشراء والمرتجعات
3. **Voucher** — سندات الصرف والقيد والتحويل
4. **StockMovement** — حركات المخزون (دفتر قيود المخزون)
5. **StockTransfer** — تحويلات المخزون بين المخازن/الفروع
6. **ApprovalRequest** — طلبات الموافقات (maker-checker)
7. **AuditLog** — سجلات التدقيق (لتصفية حسب الفرع)

### الكيانات التي تحتفظ بـ `branchId` موجود (الفئة ج) — بلا تغيير:
- `User`, `Warehouse`, `FinancialAccount`, `Employee`, `PayrollRun`

### العلاقات العكسية في نموذج `Branch`:
أُضيفت روابط عكسية (`salesInvoices`, `purchaseInvoices`, `vouchers`, `stockMovements`, `stockTransfers`, `approvalRequests`, `auditLogs`) لتسهيل الاستعلام عن سجلات الفرع.

### مثال على التعديل في المخطط:

```prisma
model SalesInvoice {
  // ... الحقول الحالية ...
  organizationId String? @default(dbgenerated("default_org_id()"))
  branchId       String?
  branch         Branch? @relation(fields: [branchId], references: [id])
  @@index([organizationId])
  @@index([branchId])
}
```

---

## 4. ملف الهجرة (Migration)

**المسار:** `apps/api/prisma/migrations/0041_strict_branch_isolation/migration.sql`

الهجرة إضافية (additive فقط)، لا تعدل أي بيانات موجودة، ولا تُعيّن أي سجل لفرع عشوائي.

### ما تفعله الهجرة:

1. تضيف عمود `branchId TEXT`nullable إلى كل من:
   - `SalesInvoice`
   - `PurchaseInvoice`
   - `Voucher`
   - `StockMovement`
   - `StockTransfer`
   - `ApprovalRequest`
   - `AuditLog`
2. تضيف فهرس على `branchId` لكل جدول.
3. تضيف قيد مفتاح خارجي (FK) يشير إلى `Branch(id)` مع `ON DELETE SET NULL`.
4. السجلات الموجودة تحتفظ بـ `branchId = NULL` (مرئية للمستخدمين ذوي الصلاحية على مستوى المنظمة فقط).

### قواعد الهجرة المهمة:

- لا تُمسح أي بيانات.
- لا تُعاد تعيين أي سجل موجود لفرع عشوائي.
- لا تُعدل أي قائمة موجودة.
- الهجرة قابلة للعكس (يمكن حذف الأعمدة المضافة).
- تعتمد على وجود جدول `Branch` (من الهجرة 0013).

---

## 5. التنفيذ في الخادم (Backend Enforcement)

### 5.1 وسطware Prisma (القواعد تُطبق تلقائيًا)

الوسيط الموجود في `apps/api/src/database/prisma.service.ts` يطبق العزل تلقائيًا على كل عملية قراءة وكتابة:

- **القراءة (findMany, findFirst, count, إلخ):** يضيف `organizationId` و `branchId` إلى `where` تلقائيًا.
- **الإنشاء (create):** يطبع `branchId` من سياق الطلب على السجل الجديد.
- **التحديث والحذف (update/delete):** يتحقق من الملكية قبل التنفيذ؛ يرفض إذا كان السجل خارج نطاق الفرع.
- **الكتابة الجماعية (updateMany/deleteMany):** يضيف نطاق الفرع إلى `where`.

الدالة `branchWhere()` تبني عامل التصفية:
- للنماذج التي لديها `branchId` مباشر: `{ branchId: 'b1' }`
- للنماذج التي ترتبط بمستودع: `{ warehouse: { branchId: 'b1' } }`
- للنماذج التي ترث عبر علاقة أب: `{ parent: { branchId: 'b1' } }` (مجمّع بـ OR)

الدالة `assertBranchWrites()` ترفض أي عملية كتابة تشير إلى مستودع أو حساب مالي خارج نطاق فرع الممثل.

### 5.2 حارس نطاق المورد (ResourceScopeGuard)

تم توسيع `ScopeResourceModel` ليشمل النماذج الجديدة، وتم إضافة الحالات المقابلة في `findVisible()`:

- `SalesInvoice`, `PurchaseInvoice`, `Voucher`, `StockMovement`, `StockTransfer`, `ApprovalRequest`

هذا يضمن أن المسارات التفصيلية (`GET /:id`) تجيب 404 (وليس 403) للسجلات خارج نطاق الفرع، مما يمنع تسريب وجود السجل (IDOR).

### 5.3 قاعدة مهمة: لا تُوثق في `branchId` المرسل من العميل

يُستخرج `branchId` من سياق المصادقة الموثوق (JWT عبر `AuthUser`). لا يُستخدم `branchId` المرسل من جسم الطلب كدليل على الصلاحية. أي محاولة لتعيين `branchId` لفرع مختلف تُرفَض بـ `ForbiddenException`.

---

## 6. الوحدات المتأثرة (Modules)

| الوحدة | الكيانات المتأثرة | نوع التأثير |
|--------|------------------|-------------|
| `sales` | `SalesInvoice`, `SalesInvoiceLine` | الفواتير مقيدة بفرع، السطور ترث عبر الفاتورة الأم |
| `purchases` | `PurchaseInvoice`, `PurchaseInvoiceLine` | فواتير الشراء مقيدة بفرع، السطور ترث عبر الفاتورة الأم |
| `treasury` | `Voucher`, `FinancialAccount`, `CashboxClosing` | سندات الصرف مقيدة بفرع، الحسابات المالية لديها branchId موجود |
| `inventory` | `StockMovement`, `StockTransfer`, `StockBalance`, `GoodsReceipt`, `GoodsIssue` | حركات المخزون والتحويلات مقيدة بفرع، الأرصدة ترث عبر المستودع |
| `branches` | `Branch` | إدارة الفروع نفسها |
| `hr` | `Employee`, `PayrollRun`, `PayrollLine`, `Attendance`, `LeaveRequest` | الموظفين وفترات الرواتب لديهم branchId موجود |
| `accounting` | `JournalEntry`, `JournalLine` | قيد اليومية لديه branchId موجود، السطور ترث عبر القيد الأم |
| `audit` | `AuditLog` | سجلات التدقيق مقيدة بفرع |
| `common/guards` | `ResourceScopeGuard` | تم توسيعه ليشمل النماذج الجديدة |

---

## 7. اختبارات الأمان (Security Tests)

تمت إضافة الاختبارات التالية في `apps/api/src/database/prisma.service.spec.ts`:

| الاختبار | الغرض | النتيجة |
|---------|--------|--------|
| `confines documents to their own branch (direct branchId)` | التحقق من أن `branchWhere` يُعيد `{ branchId: 'b1' }` للنماذج ذات branchId مباشر | ✅ ناجح |
| `stamps the actor branch on newly branch-owned operational documents` | التحقق من أن `stampBranchCreate` يطبع `branchId='b1'` على جميع المستندات الجديدة | ✅ ناجح |
| `rejects a write that assigns a record to another branch` | التحقق من أن `assertBranchWrites` يرفض `branchId='b2'` عندما يكون فرع الممثل `'b1'` | ✅ ناجح |
| `allows a write that keeps the record in the actor branch` | التحقق من السماح بالكتابة ضمن نفس الفرع | ✅ ناجح |
| `allows a write with no explicit branchId` | التحقق من أن السجل يُطبع بفرع الممثل عند عدم تحديد branchId صريح | ✅ ناجح |

### مجموع الاختبارات بعد التنفيذ:

| المقياس | قبل | بعد |
|---------|------|-----|
| مجموعات الاختبار | 47 | 47 |
| الاختبارات الناجحة | 227 | 230 |
| الاختبارات الفاشلة | 0 | 0 |

---

## 8. القيود المتبقية

| البند | التعليق |
|------|--------|
| اختبارات E2E ضد قاعدة بيانات حية | تحتاج PostgreSQL/Redis؛ تُشغل في GitHub Actions CI |
| واجهة المستخدم الأمامية (Next.js) | اختيار الفرع وتصفيته في الواجهة يحتاج عمل منفصل؛ العزل مطبق في الخادم regardless من الواجهة |
| تقارير مالية مجمعة | существуют على مستوى المنظمة؛ التجميع عبر الفروع يحتاج استعلامات تجميعية إضافية |
| مراجعة كود مستقلة (DeepSeek) | غير متوفرة في هذه البيئة؛ أُجريت مراجعة ذاتية وتوثيق |
| تحويلات بين الفروع (Inter-branch) | `StockTransfer` يدعم نقطة بداية ونهاية مختلفة؛ المنطق الحالي يسمح بالتحويل من فرع الممثل إلى أي فرع آخر |

---

## 9. تعليمات الهجرة (Migration Instructions)

### تشغيل الهجرة محليًا:

```bash
# 1. تأكد من تشغيل PostgreSQL و Redis
docker compose up -d postgres redis

# 2. أنشئ ملف .env من .env.example وقم بتعيين DATABASE_URL
cp .env.example .env

# 3. أنشئ migration من المخطط (أو استخدم ملف SQL المعد مسبقًا)
npx prisma migrate dev --name 0041_strict_branch_isolation

# 4. أو طبّق SQL مباشرة على قاعدة البيانات
psql $DATABASE_URL -f apps/api/prisma/migrations/0041_strict_branch_isolation/migration.sql

# 5. إعادة توليد Prisma Client
npx prisma generate

# 6. التحقق من عدم وجود انحراف في المخطط
npx prisma migrate diff --exit-code --from-migrations 0041_strict_branch_isolation --to-schema-datamodel prisma/schema.prisma
```

### ملاحظات قبل النشر:

- لا تُشغل الهجرة على قاعدة إنتاج دون أخذ نسخة احتياطية أولاً.
- تأكد من وجود فروع (Branches) في قاعدة البيانات قبل ربط السجلات بها.
- السجلات الموجودة (branchId = NULL) تبقى مرئية للمستخدمين ذوي الصلاحية على مستوى المنظمة فقط.
- لا تُعين سجلات موجودة إلى فروع عشوائية بدون تعيين مثبت من البيانات الفعلية.

---

## 10. معرفات الالتزام (Commit IDs)

| العنصر | القيمة |
|--------|--------|
| فرع العمل | `feature/erp-complete-audit-and-repair` |
| تصنيف الكيانات | `docs/BRANCH-ISOLATION-CLASSIFICATION.md` |
| تقرير العزل (هذا الملف) | `docs/BRANCH-ISOLATION-REPORT-AR.md` |
| تقرير الإنجاز النهائي (العربي) | `archive/ERP-FINAL-REPORT-AR.md` |

---

## 11. الخطوات التالية

1. مراجعة هذا التقرير والتقارير المرتبطة.
2. (اختياري) إنشاء واجهة أمامية لاختيار الفرع في Next.js.
3. تشغيل اختبارات E2E في CI على قاعدة بيانات حقيقية.
4. عند الجاهزية، دمج الفرع إلى `main` بعد مراجعة手动 (لم يتم الدمج تلقائيًا).
5. لا تُنشر إلى الإنتاج تلقائيًا.
