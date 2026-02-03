# Life Point Medical Centre EMR - Project Overview

**Last Updated:** December 2024  
**Project Type:** Electronic Medical Records (EMR) System  
**Tech Stack:** Next.js 15, React 19, TypeScript, MongoDB, NextAuth

---

## 📋 Executive Summary

Life Point Medical Centre EMR is a comprehensive healthcare management system designed for multi-branch medical facilities. The application manages the complete patient journey from registration through consultation, lab tests, pharmacy, billing, and checkout. It includes robust staff management, attendance tracking, and role-based access control.

---

## 🏗️ Architecture Overview

### Technology Stack

**Frontend:**
- **Framework:** Next.js 15.5.9 (App Router)
- **UI Library:** React 19.2.1
- **Styling:** Bootstrap 5.3.7, SCSS, Ant Design 5.27.0
- **State Management:** Redux Toolkit 2.8.2
- **Icons:** Tabler Icons, Font Awesome, Ant Design Icons
- **Charts:** ApexCharts 5.3.5
- **Calendar:** FullCalendar 6.1.19
- **Forms:** React Select, React IMask, React Quill
- **Internationalization:** i18next, react-i18next

**Backend:**
- **Runtime:** Node.js (Next.js API Routes)
- **Database:** MongoDB 8.18.3 (Mongoose ODM)
- **Authentication:** NextAuth 4.24.11 (JWT strategy)
- **Password Hashing:** bcryptjs 3.0.2
- **File Storage:** Cloudinary 2.7.0
- **Payment Processing:** Paystack integration

**Development:**
- **Language:** TypeScript 5
- **Build Tool:** Next.js (Turbopack for dev, Webpack for production)
- **Testing:** Playwright 1.55.1
- **Linting:** ESLint 9

---

## 🗂️ Project Structure

```
mob-main/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── (authentication)/   # Auth pages (login, signup, etc.)
│   │   ├── (pages)/            # Main application pages
│   │   │   ├── (application)/  # General app pages
│   │   │   ├── (healthcare)/   # Healthcare-specific pages
│   │   │   ├── (layouts)/     # Layout demo pages
│   │   │   ├── (main-module)/  # Main module pages
│   │   │   └── (manage-module)/ # Management pages
│   │   └── api/                # API routes (32+ endpoints)
│   ├── components/             # React components
│   │   ├── admissions/        # Admission management
│   │   ├── appointments/       # Appointment scheduling
│   │   ├── attendance/         # Staff attendance
│   │   ├── authentication/    # Auth components
│   │   ├── common/            # Shared components
│   │   ├── dashboard/         # Dashboard widgets
│   │   ├── doctors/           # Doctor management
│   │   ├── laboratory/        # Lab test components
│   │   ├── manage/            # Management components
│   │   ├── patients/          # Patient management
│   │   ├── pharmacy/          # Pharmacy management
│   │   ├── visits/            # Patient visit workflow
│   │   └── ui-intrerface/     # UI components
│   ├── core/
│   │   ├── common-components/ # Core reusable components
│   │   ├── data/              # Static data
│   │   ├── redux/             # Redux store & slices
│   │   └── json/              # JSON utilities
│   ├── hooks/                 # Custom React hooks
│   ├── lib/
│   │   ├── services/          # Business logic services
│   │   ├── middleware/        # RBAC & auth middleware
│   │   ├── migrations/        # Database migrations
│   │   ├── utils/             # Utility functions
│   │   ├── permissions.ts     # Permission system
│   │   ├── auth.ts            # NextAuth configuration
│   │   └── dbConnect.ts       # MongoDB connection
│   ├── models/                # Mongoose models (24 models)
│   ├── router/                # Route definitions
│   ├── types/                 # TypeScript type definitions
│   └── style/                 # Global styles
├── public/                    # Static assets
├── tests/                     # Playwright tests
└── Documentation files        # Various MD guides
```

---

## 🗄️ Database Models

The application uses MongoDB with Mongoose ODM. Key models include:

### Core Models
1. **User** - User accounts with roles and permissions
2. **Branch** - Hospital branch information
3. **Patient** - Patient records with demographics and medical history
4. **PatientCounter** - Auto-incrementing patient IDs

### Clinical Models
5. **Appointment** - Appointment scheduling
6. **PatientVisit** - Complete visit workflow tracking
7. **Encounter** - Clinical encounter records
8. **LabTest** - Laboratory test requests and results
9. **Prescription** - Medication prescriptions
10. **TreatmentChart** - Treatment plans and charts
11. **NursingReport** - Nursing documentation

### Administrative Models
12. **StaffProfile** - Staff member profiles
13. **StaffWorkContext** - Staff work assignments
14. **Attendance** - Staff attendance tracking
15. **Admission** - Patient admissions
16. **Document** - Document management

### Financial Models
17. **Billing** - Billing records
18. **Invoice** - Invoice generation
19. **Payment** - Payment processing
20. **ServiceCharge** - Service pricing
21. **Insurance** - Insurance provider management

### Communication Models
22. **Message** - Internal messaging
23. **Notification** - System notifications

### Pharmacy Models
24. **Pharmacy** - Pharmacy inventory

---

## 🔐 Authentication & Authorization

### Authentication System
- **Provider:** NextAuth.js with Credentials Provider
- **Strategy:** JWT (JSON Web Tokens)
- **Session Duration:** 30 days
- **Password Security:** bcryptjs with salt rounds (10)
- **Auto-refresh:** Token refresh every 5 minutes

### User Roles
1. **ADMIN** - Full system access
2. **MANAGER** - Management access (no branch management)
3. **FRONT_DESK** - Patient registration, appointments, billing
4. **NURSE** - Vital signs, nursing reports, queue management
5. **DOCTOR** - Clinical documentation, prescriptions, lab orders
6. **LAB** - Lab test processing and results
7. **PHARMACY** - Medication dispensing
8. **BILLING** - Billing and invoice management
9. **ACCOUNTING** - Financial reports and accounting

### Permission System
- **Module-Based Permissions:** 28 distinct modules
- **Role Defaults:** Each role has default module access
- **Additional Modules:** Users can be granted extra modules
- **RBAC Middleware:** Resource-action based access control
- **Branch-Level Security:** Users restricted to assigned branches

### Module Permissions
- DASHBOARD, PATIENTS, DOCTORS, APPOINTMENTS
- ADMISSIONS, NURSING_REPORTS, VISITS
- QUEUE_FRONT_DESK, QUEUE_NURSE, QUEUE_DOCTOR
- QUEUE_LAB, QUEUE_PHARMACY, QUEUE_BILLING
- LAB_RESULTS, PHARMACY, STAFF_MANAGEMENT
- STAFF_DIRECTORY, ATTENDANCE, ACCOUNTING
- BILLING_DEPARTMENT, INVOICES, BRANCH_MANAGEMENT
- INSURANCE_MANAGEMENT, SERVICE_CHARGES
- QUEUE_MONITORING, NOTIFICATIONS, SETTINGS

---

## 🔄 Patient Visit Workflow

The application implements a comprehensive patient visit workflow:

### Visit Stages
1. **Front Desk** - Patient check-in and registration
2. **Nurse** - Vital signs collection
3. **Doctor** - Consultation and diagnosis
4. **Lab** - Laboratory tests (if ordered)
5. **Pharmacy** - Medication dispensing (if prescribed)
6. **Billing** - Payment processing
7. **Returned to Front Desk** - Return visits
8. **Completed** - Visit completion

### Clocking System
- **Clock-In:** Staff members clock patients into each stage
- **Clock-Out:** Staff members clock patients out of stages
- **Handoff:** Transfer patients between stages
- **Queue Management:** Real-time queue tracking per stage
- **Status Tracking:** Current stage and visit status

### Visit Data Structure
Each visit tracks:
- Patient information
- Appointment association (if applicable)
- Assigned staff per stage
- Stage-specific data (vitals, diagnosis, prescriptions, lab orders)
- Timestamps for each stage transition
- Final checkout information

---

## 📡 API Endpoints

### Complete API Coverage (32+ endpoints)

#### Patient Management
- `GET /api/patients` - List patients with filtering
- `POST /api/patients` - Create new patient
- `GET /api/patients/[id]` - Get patient details
- `PUT /api/patients/[id]` - Update patient
- `DELETE /api/patients/[id]` - Deactivate patient
- `GET /api/patients/next-id` - Get next patient ID

#### Appointment Management
- `GET /api/appointments` - List appointments
- `POST /api/appointments` - Create appointment
- `GET /api/appointments/[id]` - Get appointment details
- `PUT /api/appointments/[id]` - Update appointment
- `DELETE /api/appointments/[id]` - Cancel appointment

#### Visit Management
- `GET /api/visits` - List visits with filtering
- `GET /api/visits/[id]` - Get visit details
- `POST /api/visits/lab-only` - Create lab-only visit
- `PUT /api/visits/[id]/checkout` - Checkout visit

#### Clocking System
- `POST /api/clocking/clock-in` - Start visit
- `POST /api/clocking/clock-out` - Complete stage
- `POST /api/clocking/handoff` - Transfer between stages
- `POST /api/clocking/nurse-clock-in` - Nurse stage entry
- `POST /api/clocking/doctor-clock-in` - Doctor stage entry
- `POST /api/clocking/lab-clock-in` - Lab stage entry
- `POST /api/clocking/pharmacy-clock-in` - Pharmacy stage entry
- `POST /api/clocking/billing-clock-in` - Billing stage entry
- `GET /api/clocking/queue` - Get queue for stage
- `GET /api/clocking/staff-status` - Get staff clock status

#### Doctor Management
- `GET /api/doctors` - List doctors
- `POST /api/doctors` - Create doctor
- `GET /api/doctors/[id]` - Get doctor details
- `PUT /api/doctors/[id]` - Update doctor
- `DELETE /api/doctors/[id]` - Deactivate doctor

#### Staff Management
- `GET /api/staff` - List staff
- `POST /api/staff` - Create staff member
- `GET /api/staff/[id]` - Get staff details
- `PUT /api/staff/[id]` - Update staff
- `DELETE /api/staff/[id]` - Deactivate staff
- `POST /api/staff/[id]/reactivate` - Reactivate staff
- `GET /api/staff/context` - Get staff work context
- `POST /api/staff/bulk-import` - Bulk import staff
- `GET /api/staff/bulk-export` - Export staff data

#### Laboratory
- `GET /api/lab-tests` - List lab tests
- `POST /api/lab-tests` - Create lab test request
- `GET /api/lab-tests/[id]` - Get lab test details
- `PUT /api/lab-tests/[id]` - Update lab test / add results
- `DELETE /api/lab-tests/[id]` - Cancel lab test

#### Prescriptions
- `GET /api/prescriptions` - List prescriptions
- `POST /api/prescriptions` - Create prescription
- `GET /api/prescriptions/[id]` - Get prescription details
- `PUT /api/prescriptions/[id]` - Update / dispense prescription
- `DELETE /api/prescriptions/[id]` - Cancel prescription

#### Billing & Payments
- `GET /api/billing/invoices` - List invoices
- `POST /api/billing/invoices` - Create invoice
- `GET /api/billing/invoices/[id]` - Get invoice details
- `PUT /api/billing/invoices/[id]` - Update invoice
- `POST /api/billing/generate-from-visit` - Generate from visit
- `POST /api/billing/pay` - Process payment
- `GET /api/billing/payments` - List payments
- `GET /api/billing/records` - List billing records
- `GET /api/billing/records/[id]` - Get billing record
- `POST /api/billing/verify` - Verify payment

#### Attendance
- `GET /api/attendance` - List attendance records
- `POST /api/attendance` - Clock in
- `PUT /api/attendance` - Clock out
- `GET /api/attendance/staff/[staffId]` - Get staff attendance

#### Other Endpoints
- Authentication: `/api/auth/[...nextauth]`
- Notifications: `/api/notifications`
- Messages: `/api/messages`
- Admissions: `/api/admissions`
- Pharmacy: `/api/pharmacy`
- Insurance: `/api/insurance`
- Service Charges: `/api/service-charges`
- Branches: `/api/branches`
- Documents: `/api/documents`
- Dashboard: `/api/dashboard/stats`

---

## 🎨 Frontend Features

### Key Components
- **Dashboard:** Analytics, statistics, charts
- **Patient Management:** Registration, search, details, history
- **Appointment Scheduling:** Calendar view, scheduling, management
- **Queue Management:** Real-time queues for each stage
- **Clinical Documentation:** Vitals, diagnosis, prescriptions, lab orders
- **Billing:** Invoice generation, payment processing
- **Staff Management:** Staff directory, attendance tracking
- **Reports:** Various healthcare and administrative reports

### UI/UX Features
- **Responsive Design:** Mobile-first, Bootstrap 5 grid system
- **Dark Mode:** Theme switching support
- **Internationalization:** i18next for multi-language support
- **Real-time Updates:** Notification system
- **Data Tables:** Sortable, filterable, paginated tables
- **Form Validation:** Client and server-side validation
- **File Uploads:** Cloudinary integration for images/documents
- **Print Functionality:** Invoice and report printing

---

## 🔒 Security Features

### Authentication Security
- Password hashing with bcryptjs
- JWT token-based sessions
- Session expiry (30 days)
- Auto token refresh mechanism
- Account deactivation support

### Authorization Security
- Role-based access control (RBAC)
- Module-based permissions
- Resource-action permissions
- Branch-level data isolation
- API endpoint protection

### Data Security
- Input validation on all endpoints
- SQL injection prevention (MongoDB)
- XSS protection (React auto-escaping)
- CORS configuration
- Environment variable protection
- Secure file uploads (Cloudinary)

### Security Middleware
- `requireAuth` - Authentication check
- `checkRole` - Role-based authorization
- `checkPermission` - Resource-action authorization
- Branch filtering for data access

---

## 📊 Key Features

### Patient Management
- Patient registration with auto-generated IDs
- Comprehensive patient profiles
- Medical history tracking
- Insurance information management
- Document management
- Visit history

### Appointment System
- Appointment scheduling
- Calendar integration
- Appointment status tracking
- Doctor assignment
- Appointment types (consultation, follow-up, emergency, etc.)

### Clinical Workflow
- Multi-stage patient visit workflow
- Vital signs collection
- Clinical documentation
- Diagnosis and treatment plans
- Prescription management
- Lab test ordering and results

### Queue Management
- Real-time queue tracking
- Stage-specific queues
- Queue monitoring dashboard
- Staff assignment
- Priority handling

### Billing & Payments
- Service charge management
- Invoice generation
- Payment processing (Paystack)
- Payment verification
- Financial reports
- Insurance billing

### Staff Management
- Staff directory
- Role management
- Attendance tracking
- Work context management
- Department assignment
- Schedule management

### Reporting & Analytics
- Dashboard statistics
- Visit reports
- Attendance reports
- Financial reports
- Queue analytics
- Patient statistics

---

## 🚀 Deployment

### Build Configuration
- **Output Mode:** Standalone (for Docker/deployment)
- **Memory Allocation:** 4GB for builds
- **Build Optimization:** Webpack memory optimizations
- **Source Maps:** Disabled in production
- **Code Splitting:** Enabled

### Environment Variables
Required environment variables:
- `MONGODB_URI` - MongoDB connection string
- `NEXTAUTH_SECRET` - Authentication secret
- `NEXTAUTH_URL` - Application URL
- `CLOUDINARY_CLOUD_NAME` - Cloudinary cloud name
- `CLOUDINARY_API_KEY` - Cloudinary API key
- `CLOUDINARY_API_SECRET` - Cloudinary API secret
- `PAYSTACK_SECRET_KEY` - Paystack secret key
- `PAYSTACK_PUBLIC_KEY` - Paystack public key
- `ALLOWED_ORIGINS` - CORS allowed origins (production)
- `NODE_ENV` - Environment mode

### Deployment Options
1. **Replit:** Configured for Replit deployment
2. **Vercel:** Next.js native platform (recommended)
3. **Docker:** Standalone output supports containerization
4. **Custom Server:** Node.js server deployment

### Build Commands
```bash
# Development
npm run dev

# Production Build
npm run build:prod

# Start Production Server
npm start

# Type Checking
npm run type-check
```

---

## 📈 Performance Optimizations

### Frontend Optimizations
- Code splitting by route
- Lazy loading for heavy components
- Image optimization (Next.js Image)
- Bundle size optimization
- Tree shaking enabled

### Backend Optimizations
- Database connection pooling
- Mongoose lean queries
- Indexed database queries
- Pagination on list endpoints
- Caching strategies

### Build Optimizations
- Webpack memory optimizations
- Package import optimization
- Worker thread utilization
- Incremental TypeScript compilation

---

## 🧪 Testing

### Test Framework
- **Framework:** Playwright
- **Test Files:** Located in `/tests` directory
- **Coverage:** API endpoints, UI components, workflows

### Test Scenarios
- Appointment CRUD operations
- Patient dropdown functionality
- Invoice auto-generation
- Queue dashboards
- Visit journey workflow

---

## 📚 Documentation

The project includes comprehensive documentation:

1. **API_AUDIT_SUMMARY.md** - Complete API audit and implementation
2. **DEPLOYMENT_GUIDE.md** - Deployment instructions
3. **PRODUCTION_READINESS_CHECKLIST.md** - Production readiness checklist
4. **VISIT_JOURNEY_TEST_REPORT.md** - Visit workflow testing report
5. **ATTENDANCE_MIGRATION_GUIDE.md** - Attendance system migration
6. **SERVICE_CHARGES_BILLING_GUIDE.md** - Billing system guide
7. **RBAC_VERIFICATION_MATRIX.md** - Role-based access control matrix
8. **NOTIFICATION_REDESIGN_SUMMARY.md** - Notification system documentation
9. **MONGODB_SETUP.md** - Database setup guide

---

## 🔄 Key Workflows

### Patient Registration → Visit → Checkout
1. Patient registration (`/api/patients`)
2. Appointment scheduling (`/api/appointments`)
3. Visit creation (`/api/clocking/clock-in`)
4. Front desk check-in
5. Nurse vital signs (`/api/clocking/nurse-clock-in`)
6. Doctor consultation (`/api/clocking/doctor-clock-in`)
7. Lab tests (if ordered) (`/api/lab-tests`)
8. Pharmacy (if prescribed) (`/api/prescriptions`)
9. Billing (`/api/billing/invoices`)
10. Payment (`/api/billing/pay`)
11. Checkout (`/api/visits/[id]/checkout`)

### Staff Management Workflow
1. Staff creation (`/api/staff`)
2. Role assignment
3. Branch assignment
4. Module permissions
5. Attendance tracking (`/api/attendance`)

### Billing Workflow
1. Service charge definition (`/api/service-charges`)
2. Invoice generation (`/api/billing/invoices`)
3. Payment processing (`/api/billing/pay`)
4. Payment verification (`/api/billing/verify`)

---

## 🎯 Project Status

### Completed Features ✅
- Complete patient management system
- Multi-stage visit workflow
- Appointment scheduling
- Clinical documentation
- Laboratory test management
- Prescription management
- Billing and payment processing
- Staff management
- Attendance tracking
- Queue management
- Notification system
- Role-based access control
- Multi-branch support
- Insurance management
- Document management

### Production Readiness ✅
- TypeScript compilation: ✅ No errors
- Build configuration: ✅ Optimized
- Security: ✅ Implemented
- API coverage: ✅ 100%
- Documentation: ✅ Comprehensive
- Testing: ✅ Test suite available

---

## 🛠️ Development Guidelines

### Code Style
- TypeScript strict mode enabled
- ESLint configuration
- Consistent naming conventions
- Component-based architecture
- Service layer separation

### Best Practices
- Error handling on all API endpoints
- Input validation
- Type safety
- Database indexing
- Security-first approach
- Mobile-responsive design

---

## 📞 Support & Maintenance

### Key Areas
- Database migrations
- API versioning
- Security updates
- Performance monitoring
- Error tracking
- User feedback

---

## 🎓 Learning Resources

### Technologies Used
- Next.js 15 App Router
- React 19 Server Components
- MongoDB with Mongoose
- NextAuth.js
- Redux Toolkit
- TypeScript
- Bootstrap 5

### Key Concepts
- Server-side rendering (SSR)
- API routes
- Middleware
- Authentication & authorization
- Database modeling
- State management

---

**This is a production-ready Electronic Medical Records system with comprehensive features for managing healthcare operations in a multi-branch medical facility.**

