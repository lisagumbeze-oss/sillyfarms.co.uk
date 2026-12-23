# Form Audit — Silly Farms UK (`sillyfarms.co.uk`)

| Form | Page | Handler / Route | Validation | Persistence | Emails Sent | Status |
|---|---|---|---|---|---|---|
| Checkout & Order Placement | `/checkout` | `POST /api/checkout/orders` | Client required + Zod (`createOrderSchema`), phone compulsory (`min(6)`), age 18+ | `orders` table (idempotent by `Idempotency-Key`) | Customer `order_confirmation` + separate Admin `admin_new_order` | Fixed & Verified |
| Payment Proof Submission | `/checkout` | `POST /api/checkout/orders/:orderNumber/payment-proof` | Zod (`paymentProofSchema`), email match | `orders.paymentReference` + `PAYMENT_SUBMITTED` | None (awaiting admin verification -> `PAID`) | Works |
| Wholesale Invoice Download | `/wholesale` | `POST /api/wholesale/invoices/download` | Zod (`quoteBodySchema`), server-computed prices | `wholesale_invoices` snapshot | None (PDF download) | Works |
| Wholesale Invoice Email | `/wholesale` | `POST /api/wholesale/invoices/email` | Zod (`emailInvoiceBodySchema`), honeypot, 3/hr email + 5/hr IP rate limit | `wholesale_invoices` snapshot | Customer Proforma PDF + optional Admin lead copy | Works |
| Wholesale Large-Order Inquiry | `/wholesale` | `POST /api/wholesale/inquiry` | Zod (`inquirySchema`), honeypot, 5/15m rate limit | `contact_submissions` | Admin `[Wholesale Inquiry]` via Resend | Works |
| Storefront Contact | `/contact`, `/pages/contact` | `POST /api/contact` | Plain-text sanitization + field checks, 5/15m rate limit | `contact_submissions` | Customer `contact_acknowledgement` + Admin `contact_admin_notification` | Works |
| Admin Login | `/admin/login` | `POST /api/admin/auth/login` | Zod (`loginSchema`), scrypt + persistent rate limit | `admin_sessions` (HttpOnly cookie + CSRF) | `admin_login_security` alert | Works |
